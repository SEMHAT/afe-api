import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../lib/db.js';
import { parse, notFound, HttpError } from '../lib/http.js';
import { requireAdmin } from '../lib/auth.js';
import { TYPE_IDS, TYPE_LABEL, BUDGETS } from '../lib/constants.js';
import { ownerPublic } from '../lib/format.js';
import { searchProperties, loadDetail } from '../lib/properties.js';
import { getSettings, setSettings } from '../lib/settings.js';
import { msgOut } from './owner.js';

const r = Router();
r.use(requireAdmin);

const PERIODS = { '7': 7, '30': 30, '365': 365 };
function since(period) {
  const d = PERIODS[String(period)];
  return d ? new Date(Date.now() - d * 86400000) : new Date(0);
}

const filters = z.object({
  period: z.enum(['7', '30', '365', 'all']).default('30'),
  objective: z.enum(['rent', 'sale']).optional(),
  type: z.enum(TYPE_IDS).optional(),
  city: z.string().max(80).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
});

// ---------- Tableau de bord ----------
r.get('/dashboard', async (req, res) => {
  const f = parse(filters, req.query);
  const from = since(f.period);
  // Filtres appliqués aux biens
  const pw = ['TRUE'];
  const pp = [];
  const add = (sql, v) => {
    pp.push(v);
    pw.push(sql.replace('?', `$${pp.length}`));
  };
  if (f.objective) add('p.objective = ?', f.objective);
  if (f.type) add('p.type = ?', f.type);
  if (f.city) add('z.city = ?', f.city);
  if (f.minPrice != null) add('p.price >= ?', f.minPrice);
  if (f.maxPrice != null) add('p.price <= ?', f.maxPrice);
  const pWhere = pw.join(' AND ');
  pp.push(from);
  const fromIdx = `$${pp.length}`;

  const props = await one(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE p.created_at >= ${fromIdx})::int AS new_in_period,
            count(*) FILTER (WHERE p.status = 'published')::int AS published,
            count(*) FILTER (WHERE p.status = 'pending')::int AS pending
     FROM properties p LEFT JOIN zones z ON z.id = p.zone_id WHERE ${pWhere} AND p.status <> 'draft'`,
    pp
  );
  const resv = await one(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE rv.status = 'done')::int AS done,
            count(*) FILTER (WHERE rv.status = 'new')::int AS new
     FROM reservations rv JOIN properties p ON p.id = rv.property_id LEFT JOIN zones z ON z.id = p.zone_id
     WHERE ${pWhere} AND rv.created_at >= ${fromIdx}`,
    pp
  );
  const owners = await one(
    `SELECT count(*)::int AS total, count(*) FILTER (WHERE created_at >= $1)::int AS new_in_period FROM owners`,
    [from]
  );
  const visits = await one(
    `SELECT count(*) FILTER (WHERE profile = 'seeker')::int AS seekers,
            count(*) FILTER (WHERE profile = 'owner')::int AS owners,
            count(DISTINCT device_id)::int AS devices
     FROM visits WHERE created_at >= $1`,
    [from]
  );
  const searches = await one(
    `SELECT count(*)::int AS total, count(DISTINCT whatsapp)::int AS numbers FROM searches WHERE created_at >= $1`,
    [from]
  );
  const todo = await one(
    `SELECT (SELECT count(*)::int FROM properties WHERE status = 'pending') AS pending_properties,
            (SELECT count(*)::int FROM reservations WHERE status = 'new') AS new_reservations,
            (SELECT count(*)::int FROM messages WHERE sender = 'owner' AND read_at IS NULL) AS unread_messages,
            (SELECT count(*)::int FROM reports WHERE status = 'open') AS reports,
            (SELECT count(*)::int FROM notifications WHERE status = 'pending') AS whatsapp_queue,
            (SELECT count(*)::int FROM leads WHERE status = 'new' AND kind = 'owner') AS new_leads,
            (SELECT count(*)::int FROM inspections WHERE status = 'planned') AS planned_visits,
            (SELECT count(*)::int FROM inspections WHERE status = 'planned' AND scheduled_at::date = now()::date) AS visits_today,
            (SELECT count(*)::int FROM properties WHERE status = 'published' AND NOT is_demo
               AND COALESCE(availability_confirmed_at, published_at) < now() - interval '14 days') AS stale,
            (SELECT count(*)::int FROM properties WHERE is_demo) AS demo_properties,
            (SELECT coalesce(sum(amount),0)::bigint FROM payments WHERE status = 'approved' AND created_at > date_trunc('month', now())) AS revenue_month`
  );
  const { rows: series } = await query(
    `SELECT to_char(d, 'YYYY-MM-DD') AS day,
            (SELECT count(*)::int FROM reservations WHERE created_at::date = d) AS reservations,
            (SELECT count(*)::int FROM searches WHERE created_at::date = d) AS searches
     FROM generate_series((now() - interval '13 days')::date, now()::date, interval '1 day') AS d`
  );
  res.json({ period: f.period, properties: props, reservations: resv, owners, visits, searches, todo, series });
});

// ---------- Biens ----------
r.get('/properties', async (req, res) => {
  const status = req.query.status ? String(req.query.status).split(',') : ['pending', 'to_fix', 'published', 'reserved', 'occupied', 'sold'];
  const out = await searchProperties({ q: req.query.q, page: req.query.page, limit: 30, sort: 'recent' }, { statuses: status });
  res.json(out);
});

r.get('/properties/:id', async (req, res) => {
  const out = await loadDetail(Number(req.params.id), { includePrivate: true });
  if (!out) throw notFound('Bien');
  const owner = await one('SELECT * FROM owners WHERE id = $1', [out.row.owner_id]);
  const { rows: reservations } = await query(
    `SELECT id, first_names, last_name, status, created_at FROM reservations WHERE property_id = $1 ORDER BY created_at DESC LIMIT 10`,
    [out.row.id]
  );
  res.json({ ...out.detail, owner: ownerPublic(owner), reservations });
});

async function notifyOwner(adminId, ownerId, propertyId, body) {
  await query(`INSERT INTO messages(owner_id, sender, admin_id, property_id, body) VALUES ($1,'admin',$2,$3,$4)`, [
    ownerId,
    adminId,
    propertyId,
    body,
  ]);
}

r.post('/properties/:id/approve', async (req, res) => {
  const p = await one('SELECT * FROM properties WHERE id = $1', [Number(req.params.id)]);
  if (!p) throw notFound('Bien');
  if (!['pending', 'to_fix'].includes(p.status)) throw new HttpError(409, 'Ce bien n’est pas en attente de validation');
  await query(
    `UPDATE properties SET status = 'published', review_note = NULL, verified_at = now(),
       published_at = COALESCE(published_at, now()), availability_confirmed_at = now(), updated_at = now() WHERE id = $1`,
    [p.id]
  );
  await notifyOwner(req.auth.id, p.owner_id, p.id, `Bonne nouvelle : « ${p.title} » est vérifié et en ligne sur Afé.`);
  res.json({ ok: true, status: 'published' });
});

r.post('/properties/:id/request-fix', async (req, res) => {
  const { note } = parse(z.object({ note: z.string().trim().min(3).max(1000) }), req.body);
  const p = await one('SELECT * FROM properties WHERE id = $1', [Number(req.params.id)]);
  if (!p) throw notFound('Bien');
  await query(`UPDATE properties SET status = 'to_fix', review_note = $2, updated_at = now() WHERE id = $1`, [p.id, note]);
  await notifyOwner(req.auth.id, p.owner_id, p.id, `À corriger sur « ${p.title} » : ${note}`);
  res.json({ ok: true, status: 'to_fix' });
});

r.patch('/properties/:id/status', async (req, res) => {
  const { status } = parse(
    z.object({ status: z.enum(['published', 'reserved', 'occupied', 'sold', 'archived', 'pending']) }),
    req.body
  );
  const p = await one('SELECT * FROM properties WHERE id = $1', [Number(req.params.id)]);
  if (!p) throw notFound('Bien');
  await query(
    `UPDATE properties SET status = $2, updated_at = now(),
       verified_at = CASE WHEN $2 = 'published' THEN COALESCE(verified_at, now()) ELSE verified_at END,
       published_at = CASE WHEN $2 = 'published' THEN COALESCE(published_at, now()) ELSE published_at END
     WHERE id = $1`,
    [p.id, status]
  );
  res.json({ ok: true, status });
});

r.post('/properties/:id/feature', async (req, res) => {
  const { days } = parse(z.object({ days: z.coerce.number().int().min(0).max(90) }), req.body);
  await query(`UPDATE properties SET featured_until = CASE WHEN $2 = 0 THEN NULL ELSE now() + ($2 || ' days')::interval END WHERE id = $1`, [
    Number(req.params.id),
    days,
  ]);
  res.json({ ok: true });
});

// ---------- Propriétaires (consultation seule) ----------
r.get('/owners', async (req, res) => {
  const q = req.query.q ? `%${req.query.q}%` : null;
  const { rows } = await query(
    `SELECT o.*, (SELECT count(*)::int FROM properties p WHERE p.owner_id = o.id) AS properties
     FROM owners o WHERE ($1::text IS NULL OR o.code ILIKE $1 OR o.last_name ILIKE $1 OR o.first_names ILIKE $1 OR o.phone ILIKE $1)
     ORDER BY o.created_at DESC LIMIT 100`,
    [q]
  );
  res.json(rows.map((o) => ({ ...ownerPublic(o), properties: o.properties })));
});

r.get('/owners/:id', async (req, res) => {
  const o = await one('SELECT * FROM owners WHERE id = $1', [Number(req.params.id)]);
  if (!o) throw notFound('Propriétaire');
  const props = await searchProperties(
    { limit: 50 },
    { statuses: ['draft', 'pending', 'to_fix', 'published', 'reserved', 'occupied', 'sold', 'archived'], ownerId: o.id }
  );
  res.json({ ...ownerPublic(o), idType: o.id_type, idNumber: o.id_number, properties: props.items });
});

// ---------- Messagerie ----------
r.get('/conversations', async (_req, res) => {
  const { rows } = await query(
    `SELECT o.id, o.code, o.first_names, o.last_name, o.avatar_media_id,
            lm.body AS last_body, lm.sender AS last_sender, lm.created_at AS last_at,
            (SELECT count(*)::int FROM messages m WHERE m.owner_id = o.id AND m.sender = 'owner' AND m.read_at IS NULL) AS unread
     FROM owners o
     JOIN LATERAL (SELECT body, sender, created_at FROM messages m WHERE m.owner_id = o.id ORDER BY created_at DESC, id DESC LIMIT 1) lm ON true
     ORDER BY lm.created_at DESC`
  );
  res.json(
    rows.map((c) => ({
      owner: { id: c.id, code: c.code, name: `${c.first_names} ${c.last_name}`, avatarUrl: c.avatar_media_id ? `/api/media/${c.avatar_media_id}` : null },
      last: { body: c.last_body, sender: c.last_sender, at: c.last_at },
      unread: c.unread,
    }))
  );
});

r.get('/conversations/:ownerId', async (req, res) => {
  const ownerId = Number(req.params.ownerId);
  const { rows } = await query(
    `SELECT m.*, p.title AS property_title, p.status AS property_status, a.mime AS attachment_mime
     FROM messages m LEFT JOIN properties p ON p.id = m.property_id LEFT JOIN media a ON a.id = m.attachment_id
     WHERE m.owner_id = $1 ORDER BY m.created_at, m.id`,
    [ownerId]
  );
  await query(`UPDATE messages SET read_at = now() WHERE owner_id = $1 AND sender = 'owner' AND read_at IS NULL`, [ownerId]);
  res.json(rows.map(msgOut));
});

r.post('/conversations/:ownerId', async (req, res) => {
  const { body, propertyId } = parse(
    z.object({ body: z.string().trim().min(1).max(2000), propertyId: z.coerce.number().int().positive().optional() }),
    req.body
  );
  const o = await one('SELECT id FROM owners WHERE id = $1', [Number(req.params.ownerId)]);
  if (!o) throw notFound('Propriétaire');
  const m = await one(
    `INSERT INTO messages(owner_id, sender, admin_id, body, property_id) VALUES ($1,'admin',$2,$3,$4) RETURNING *`,
    [o.id, req.auth.id, body, propertyId || null]
  );
  res.status(201).json(msgOut(m));
});

// ---------- Réservations ----------
r.get('/reservations', async (req, res) => {
  const where = ['TRUE'];
  const params = [];
  const add = (sql, v) => {
    params.push(v);
    where.push(sql.replaceAll('?', `$${params.length}`));
  };
  if (req.query.status) add('rv.status = ANY(?)', String(req.query.status).split(','));
  if (req.query.q)
    add(
      `(rv.last_name ILIKE ? OR rv.first_names ILIKE ? OR rv.phone ILIKE ? OR rv.whatsapp ILIKE ? OR rv.email ILIKE ?)`,
      `%${req.query.q}%`
    );
  if (req.query.from) add('rv.created_at >= ?', new Date(String(req.query.from)));
  if (req.query.to) add('rv.created_at < ?', new Date(String(req.query.to)));
  const { rows } = await query(
    `SELECT rv.*, p.title, p.ref, p.status AS property_status, p.owner_id, o.code AS owner_code, z.name AS zone_name,
            (SELECT id FROM media m WHERE m.property_id = p.id AND m.kind = 'image' ORDER BY position, id LIMIT 1) AS cover_id,
            (SELECT url FROM media m WHERE m.property_id = p.id AND m.kind = 'image' ORDER BY position, id LIMIT 1) AS cover_url
     FROM reservations rv JOIN properties p ON p.id = rv.property_id JOIN owners o ON o.id = p.owner_id
     LEFT JOIN zones z ON z.id = p.zone_id
     WHERE ${where.join(' AND ')} ORDER BY rv.created_at DESC LIMIT 200`,
    params
  );
  const counts = await one(
    `SELECT count(*) FILTER (WHERE status='new')::int AS new, count(*) FILTER (WHERE status='in_progress')::int AS in_progress,
            count(*) FILTER (WHERE status='done')::int AS done, count(*) FILTER (WHERE status='cancelled')::int AS cancelled
     FROM reservations`
  );
  res.json({
    counts,
    items: rows.map((x) => ({
      id: x.id,
      lastName: x.last_name,
      firstNames: x.first_names,
      phone: x.phone,
      whatsapp: x.whatsapp,
      email: x.email,
      residence: x.residence,
      message: x.message,
      status: x.status,
      adminNote: x.admin_note,
      createdAt: x.created_at,
      property: {
        id: x.property_id,
        title: x.title,
        ref: x.ref,
        status: x.property_status,
        zone: x.zone_name,
        cover: x.cover_id ? x.cover_url || `/api/media/${x.cover_id}` : null,
        owner: { id: x.owner_id, code: x.owner_code },
      },
    })),
  });
});

r.patch('/reservations/:id', async (req, res) => {
  const b = parse(
    z.object({
      status: z.enum(['new', 'in_progress', 'done', 'cancelled']).optional(),
      adminNote: z.string().max(1000).optional(),
      propertyStatus: z.enum(['published', 'reserved', 'occupied', 'sold']).optional(),
    }),
    req.body
  );
  const rv = await one(
    `UPDATE reservations SET status = COALESCE($2, status), admin_note = COALESCE($3, admin_note), updated_at = now()
     WHERE id = $1 RETURNING *`,
    [Number(req.params.id), b.status ?? null, b.adminNote ?? null]
  );
  if (!rv) throw notFound('Réservation');
  if (b.propertyStatus) await query('UPDATE properties SET status = $2, updated_at = now() WHERE id = $1', [rv.property_id, b.propertyStatus]);
  res.json({ ok: true });
});

// ---------- Recherches des visiteurs ----------
r.get('/searches', async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const { rows } = await query(
    `SELECT s.*, z.name AS zone_name, z.city AS zone_city FROM searches s LEFT JOIN zones z ON z.id = s.zone_id
     ORDER BY s.created_at DESC LIMIT 50 OFFSET $1`,
    [(page - 1) * 50]
  );
  res.json(
    rows.map((s) => ({
      id: s.id,
      whatsapp: s.whatsapp,
      objective: s.objective,
      types: s.types.map((t) => TYPE_LABEL[t] || t),
      zone: s.zone_name ? `${s.zone_name} (${s.zone_city})` : null,
      budgetMin: s.budget_min,
      budgetMax: s.budget_max,
      results: s.results,
      createdAt: s.created_at,
    }))
  );
});

function bucketOf(objective, min) {
  const list = BUDGETS[objective || 'rent'];
  if (min == null) return 'Sans budget';
  const b = list.find((x) => min >= x.min && (x.max == null || min < x.max)) || list.at(-1);
  return b.label;
}

r.get('/searches/stats', async (req, res) => {
  const f = parse(filters, req.query);
  const from = since(f.period);
  const where = ['s.created_at >= $1'];
  const params = [from];
  if (f.objective) {
    params.push(f.objective);
    where.push(`s.objective = $${params.length}`);
  }
  if (f.type) {
    params.push(f.type);
    where.push(`$${params.length} = ANY(s.types)`);
  }
  if (f.city) {
    params.push(f.city);
    where.push(`z.city = $${params.length}`);
  }
  const { rows } = await query(
    `SELECT s.objective, s.types, s.budget_min, z.name AS zone, z.city
     FROM searches s LEFT JOIN zones z ON z.id = s.zone_id WHERE ${where.join(' AND ')}`,
    params
  );
  const total = rows.length;
  const byType = {};
  const byZone = {};
  const byCity = {};
  const byBudget = {};
  const heat = {}; // ville × tranche de budget
  const typeZone = {}; // type × ville
  for (const s of rows) {
    const types = s.types.length ? s.types : ['tous'];
    const city = s.city || 'Toutes zones';
    const bucket = bucketOf(s.objective, s.budget_min);
    for (const t of types) {
      byType[t] = (byType[t] || 0) + 1;
      typeZone[`${t}|${city}`] = (typeZone[`${t}|${city}`] || 0) + 1;
    }
    if (s.zone) byZone[`${s.zone} · ${s.city}`] = (byZone[`${s.zone} · ${s.city}`] || 0) + 1;
    byCity[city] = (byCity[city] || 0) + 1;
    byBudget[bucket] = (byBudget[bucket] || 0) + 1;
    heat[`${city}|${bucket}`] = (heat[`${city}|${bucket}`] || 0) + 1;
  }
  const sortObj = (o, label = (k) => k) =>
    Object.entries(o)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => ({ key: k, label: label(k), count: v, share: total ? v / total : 0 }));
  const { rows: series } = await query(
    `SELECT to_char(d, 'YYYY-MM-DD') AS day, (SELECT count(*)::int FROM searches WHERE created_at::date = d) AS count
     FROM generate_series((now() - interval '29 days')::date, now()::date, interval '1 day') AS d`
  );
  const budgetOrder = BUDGETS[f.objective || 'rent'].map((b) => b.label);
  res.json({
    total,
    byType: sortObj(byType, (k) => TYPE_LABEL[k] || 'Tous types'),
    byZone: sortObj(byZone).slice(0, 10),
    byCity: sortObj(byCity).slice(0, 10),
    byBudget: sortObj(byBudget),
    budgetOrder,
    heat: Object.entries(heat).map(([k, v]) => {
      const [city, bucket] = k.split('|');
      return { city, bucket, count: v };
    }),
    typeByCity: Object.entries(typeZone).map(([k, v]) => {
      const [type, city] = k.split('|');
      return { type: TYPE_LABEL[type] || 'Tous types', city, count: v };
    }),
    series,
  });
});

// ---------- Réglages et zones ----------
r.get('/settings', async (_req, res) => {
  const { fedapayMode } = await import('../lib/fedapay.js');
  res.json({ ...(await getSettings()), paymentsMode: fedapayMode() });
});
r.put('/settings', async (req, res) => {
  const b = parse(
    z.object({
      teamWhatsapp: z.string().max(30).optional(),
      teamEmail: z.string().email().optional(),
      minRentBudget: z.coerce.number().int().min(0).max(10_000_000).optional(),
      reservationAutoMessage: z.string().max(1000).optional(),
      social: z
        .object(Object.fromEntries(['facebook', 'instagram', 'tiktok', 'linkedin', 'x', 'youtube'].map((k) => [k, z.string().trim().max(200).refine((v) => !v || /^https:\/\//.test(v), 'Le lien doit commencer par https://')])))
        .optional(),
      prices: z
        .object({
          reservationRent: z.coerce.number().int().min(100).max(1_000_000),
          reservationSale: z.coerce.number().int().min(100).max(1_000_000),
          boost7: z.coerce.number().int().min(100).max(1_000_000),
          boost30: z.coerce.number().int().min(100).max(1_000_000),
        })
        .optional(),
    }),
    req.body
  );
  res.json(await setSettings(b));
});

r.post('/zones', async (req, res) => {
  const b = parse(
    z.object({ region: z.string().min(2), city: z.string().min(2), name: z.string().min(2), sortOrder: z.coerce.number().int() }),
    req.body
  );
  const zrow = await one('INSERT INTO zones(region, city, name, sort_order) VALUES ($1,$2,$3,$4) RETURNING *', [
    b.region,
    b.city,
    b.name,
    b.sortOrder,
  ]);
  res.status(201).json(zrow);
});

r.get('/reports', async (_req, res) => {
  const { rows } = await query(
    `SELECT rp.*, p.title, p.ref FROM reports rp JOIN properties p ON p.id = rp.property_id ORDER BY rp.created_at DESC LIMIT 100`
  );
  res.json(rows);
});

// Supprime toutes les données d'exemple (annonces, propriétaires, recherches, visites, réservations)
r.delete('/demo', async (_req, res) => {
  const { purgeDemo } = await import('../db/seed.js');
  await purgeDemo();
  res.json({ ok: true });
});

export default r;
