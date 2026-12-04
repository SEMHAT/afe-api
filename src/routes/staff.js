// Espace équipe v2 : visites terrain, file WhatsApp, paiements, qualité des annonces, alertes, équipe
import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { query, one } from '../lib/db.js';
import { parse, notFound, HttpError } from '../lib/http.js';
import { requireAdmin } from '../lib/auth.js';
import { upload, checkFile } from '../lib/upload.js';
import { notificationOut } from '../lib/notify.js';
import { paymentOut, refreshPayment, PAYMENT_LABEL } from '../lib/payments.js';
import { fedapayMode } from '../lib/fedapay.js';
import { config } from '../config.js';
import { runJobs } from '../lib/jobs.js';
import documentRoutes from './documents.js';

const r = Router();
r.use(requireAdmin);
// Rôle lu en base à chaque requête : un compte désactivé perd l'accès tout de suite
r.use(async (req, _res, next) => {
  try {
    const a = await one('SELECT id, name, role, active FROM admins WHERE id = $1', [req.auth.id]);
    if (!a || a.active === false) return next(new HttpError(403, 'Compte désactivé'));
    req.staff = a;
    next();
  } catch (e) {
    next(e);
  }
});
r.use(documentRoutes);
const onlyAdmin = (req, _res, next) => (req.staff.role === 'admin' ? next() : next(new HttpError(403, 'Réservé aux administrateurs')));

r.get('/me', (req, res) => res.json(req.staff));

// ---------- Visites de vérification ----------
const inspectionSelect = `
  SELECT i.*, p.title, p.ref, p.status AS property_status, z.name AS zone_name, z.city AS zone_city,
         o.first_names || ' ' || o.last_name AS owner_name, o.phone AS owner_phone, o.whatsapp AS owner_whatsapp,
         ag.name AS agent_name,
         (SELECT count(*)::int FROM media m WHERE m.inspection_id = i.id) AS photos
  FROM inspections i JOIN properties p ON p.id = i.property_id
  JOIN owners o ON o.id = p.owner_id
  LEFT JOIN zones z ON z.id = p.zone_id
  LEFT JOIN admins ag ON ag.id = i.agent_id`;

const inspectionOut = (i) => ({
  id: i.id, propertyId: i.property_id, title: i.title, ref: i.ref, propertyStatus: i.property_status,
  zone: i.zone_name ? `${i.zone_name} · ${i.zone_city.replace(/^.*·\s*/, '')}` : null,
  owner: { name: i.owner_name, phone: i.owner_phone, whatsapp: i.owner_whatsapp },
  agent: i.agent_id ? { id: i.agent_id, name: i.agent_name } : null,
  scheduledAt: i.scheduled_at, status: i.status, result: i.result, notes: i.notes, doneAt: i.done_at, photos: i.photos,
});

r.get('/inspections', async (req, res) => {
  const status = req.query.status ? String(req.query.status).split(',') : ['planned', 'done', 'cancelled'];
  const mine = req.query.mine === '1';
  const { rows } = await query(
    `${inspectionSelect} WHERE i.status = ANY($1) AND ($2::int IS NULL OR i.agent_id = $2)
     ORDER BY CASE WHEN i.status = 'planned' THEN 0 ELSE 1 END, CASE WHEN i.status = 'planned' THEN i.scheduled_at END ASC, i.done_at DESC NULLS LAST LIMIT 200`,
    [status, mine ? req.staff.id : null]
  );
  res.json(rows.map(inspectionOut));
});

r.get('/inspections/:id', async (req, res) => {
  const i = await one(`${inspectionSelect} WHERE i.id = $1`, [Number(req.params.id)]);
  if (!i) throw notFound('Visite');
  const { rows: photos } = await query('SELECT id, url, lat, lng, created_at FROM media WHERE inspection_id = $1 ORDER BY id', [i.id]);
  res.json({ ...inspectionOut(i), photoList: photos.map((m) => ({ id: m.id, url: m.url || `/api/media/${m.id}`, lat: m.lat, lng: m.lng, at: m.created_at })) });
});

r.post('/inspections', async (req, res) => {
  const b = parse(
    z.object({ propertyId: z.coerce.number().int().positive(), scheduledAt: z.coerce.date(), agentId: z.coerce.number().int().positive().nullish(), notes: z.string().max(1000).optional() }),
    req.body
  );
  const p = await one('SELECT id FROM properties WHERE id = $1', [b.propertyId]);
  if (!p) throw notFound('Bien');
  const i = await one(
    `INSERT INTO inspections(property_id, agent_id, scheduled_at, notes, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [b.propertyId, b.agentId ?? req.staff.id, b.scheduledAt, b.notes || null, req.staff.id]
  );
  res.status(201).json(i);
});

r.patch('/inspections/:id', async (req, res) => {
  const b = parse(
    z.object({
      status: z.enum(['planned', 'done', 'cancelled']).optional(),
      result: z.enum(['ok', 'issues']).optional(),
      notes: z.string().max(2000).optional(),
      scheduledAt: z.coerce.date().optional(),
      agentId: z.coerce.number().int().positive().optional(),
    }),
    req.body
  );
  const i = await one('SELECT * FROM inspections WHERE id = $1', [Number(req.params.id)]);
  if (!i) throw notFound('Visite');
  if (b.status === 'done') {
    if (!b.result) throw new HttpError(400, 'Indique le résultat de la visite');
    const n = await one('SELECT count(*)::int AS n FROM media WHERE inspection_id = $1', [i.id]);
    if (n.n < 1) throw new HttpError(400, 'Ajoute au moins une photo prise sur place');
  }
  await query(
    `UPDATE inspections SET status = COALESCE($2, status), result = COALESCE($3, result), notes = COALESCE($4, notes),
       scheduled_at = COALESCE($5, scheduled_at), agent_id = COALESCE($6, agent_id),
       done_at = CASE WHEN $2 = 'done' THEN now() ELSE done_at END WHERE id = $1`,
    [i.id, b.status ?? null, b.result ?? null, b.notes ?? null, b.scheduledAt ?? null, b.agentId ?? null]
  );
  if (b.status === 'done' && b.result === 'ok') {
    await query('UPDATE properties SET field_verified_at = now(), field_verified_by = $2, availability_confirmed_at = now() WHERE id = $1', [i.property_id, req.staff.id]);
  }
  res.json({ ok: true });
});

r.post('/inspections/:id/photos', upload.single('file'), async (req, res) => {
  const i = await one('SELECT i.*, p.owner_id FROM inspections i JOIN properties p ON p.id = i.property_id WHERE i.id = $1', [Number(req.params.id)]);
  if (!i) throw notFound('Visite');
  checkFile(req.file, 'image');
  const lat = req.body.lat ? Number(req.body.lat) : null;
  const lng = req.body.lng ? Number(req.body.lng) : null;
  const m = await one(
    `INSERT INTO media(property_id, owner_id, kind, label, mime, size_bytes, data, is_private, inspection_id, lat, lng)
     VALUES ($1,$2,'inspection','Photo de visite',$3,$4,$5,true,$6,$7,$8) RETURNING id, lat, lng, created_at`,
    [i.property_id, i.owner_id, req.file.mimetype, req.file.size, req.file.buffer, i.id, Number.isFinite(lat) ? lat : null, Number.isFinite(lng) ? lng : null]
  );
  res.status(201).json({ id: m.id, url: `/api/media/${m.id}`, lat: m.lat, lng: m.lng, at: m.created_at });
});

// ---------- File WhatsApp ----------
r.get('/notifications', async (req, res) => {
  const status = String(req.query.status || 'pending');
  const { rows } = await query(
    `SELECT n.*, a.name AS sent_by_name FROM notifications n LEFT JOIN admins a ON a.id = n.sent_by
     WHERE n.status = $1 ORDER BY n.created_at ${status === 'pending' ? 'ASC' : 'DESC'} LIMIT 200`,
    [status]
  );
  res.json(rows.map(notificationOut));
});

r.patch('/notifications/:id', async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(['sent', 'dismissed', 'pending']) }), req.body);
  await query(
    `UPDATE notifications SET status = $2, sent_by = CASE WHEN $2 = 'sent' THEN $3::int ELSE sent_by END,
       sent_at = CASE WHEN $2 = 'sent' THEN now() ELSE sent_at END WHERE id = $1`,
    [Number(req.params.id), status, req.staff.id]
  );
  res.json({ ok: true });
});

// ---------- Paiements ----------
r.get('/payments', async (req, res) => {
  const { rows } = await query(
    `SELECT pay.*, p.title AS property_title FROM payments pay LEFT JOIN properties p ON p.id = pay.property_id ORDER BY pay.id DESC LIMIT 200`
  );
  const totals = await one(
    `SELECT coalesce(sum(amount) FILTER (WHERE status = 'approved'), 0)::bigint AS approved,
            coalesce(sum(amount) FILTER (WHERE status = 'approved' AND created_at > date_trunc('month', now())), 0)::bigint AS month,
            count(*) FILTER (WHERE status = 'pending')::int AS pending
     FROM payments`
  );
  const { rows: byKind } = await query(
    `SELECT kind, count(*)::int AS n, coalesce(sum(amount),0)::bigint AS amount FROM payments WHERE status = 'approved' GROUP BY kind`
  );
  res.json({
    enabled: !!fedapayMode(),
    mode: fedapayMode(),
    totals,
    byKind: byKind.map((k) => ({ ...k, label: PAYMENT_LABEL[k.kind] })),
    items: rows.map((p) => ({ ...paymentOut(p), propertyTitle: p.property_title })),
  });
});

r.post('/payments/:id/refresh', async (req, res) => {
  res.json(paymentOut(await refreshPayment(Number(req.params.id))));
});

// ---------- Qualité des annonces ----------
r.get('/quality', async (_req, res) => {
  const hide = config.availabilityHideDays;
  const remind = config.availabilityRemindDays;
  const base = `SELECT p.id, p.ref, p.title, p.price, p.type, p.objective, p.status, z.name AS zone, o.first_names || ' ' || o.last_name AS owner,
      COALESCE(p.availability_confirmed_at, p.published_at) AS confirmed_at
    FROM properties p JOIN owners o ON o.id = p.owner_id LEFT JOIN zones z ON z.id = p.zone_id`;
  const [stale, duplicates, outliers, reports, unverified] = await Promise.all([
    query(`${base} WHERE p.status = 'published' AND NOT p.is_demo AND COALESCE(p.availability_confirmed_at, p.published_at) < now() - interval '${remind} days' ORDER BY confirmed_at`),
    query(
      `SELECT a.id AS a_id, a.ref AS a_ref, a.title AS a_title, b.id AS b_id, b.ref AS b_ref, b.title AS b_title, a.price, z.name AS zone
       FROM properties a JOIN properties b ON b.id > a.id AND b.zone_id = a.zone_id AND b.type = a.type AND b.objective = a.objective
         AND abs(b.price - a.price) <= greatest(a.price, 1) * 0.05 AND (b.owner_id <> a.owner_id OR lower(b.title) = lower(a.title))
       LEFT JOIN zones z ON z.id = a.zone_id
       WHERE a.status IN ('pending','published') AND b.status IN ('pending','published') LIMIT 50`
    ),
    query(
      `WITH med AS (SELECT type, objective, percentile_cont(0.5) WITHIN GROUP (ORDER BY price) AS m, count(*) AS n
                    FROM properties WHERE status IN ('published','reserved','occupied','sold') AND price > 0 GROUP BY type, objective)
       ${base} JOIN med ON med.type = p.type AND med.objective = p.objective
       WHERE p.status IN ('pending','published') AND med.n >= 3 AND (p.price > med.m * 3 OR p.price < med.m / 3)`
    ),
    query(
      `SELECT r.id, r.reason, r.created_at, p.id AS property_id, p.ref, p.title FROM reports r JOIN properties p ON p.id = r.property_id
       WHERE r.status = 'open' ORDER BY r.created_at DESC LIMIT 100`
    ),
    query(`${base} WHERE p.status = 'published' AND NOT p.is_demo AND p.field_verified_at IS NULL AND NOT EXISTS (SELECT 1 FROM inspections i WHERE i.property_id = p.id AND i.status = 'planned') ORDER BY p.published_at`),
  ]);
  res.json({
    rules: { remindDays: remind, hideDays: hide },
    stale: stale.rows.map((x) => ({ ...x, hidden: new Date(x.confirmed_at) < new Date(Date.now() - hide * 864e5) })),
    duplicates: duplicates.rows,
    priceOutliers: outliers.rows,
    reports: reports.rows,
    notVisited: unverified.rows,
  });
});

r.patch('/reports/:id', async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(['handled', 'dismissed', 'open']) }), req.body);
  await query('UPDATE reports SET status = $2, handled_at = now() WHERE id = $1', [Number(req.params.id), status]);
  res.json({ ok: true });
});

// ---------- Alertes des chercheurs ----------
r.get('/alerts', async (_req, res) => {
  const { rows } = await query(
    `SELECT a.*, z.name AS zone FROM alerts a LEFT JOIN zones z ON z.id = a.zone_id WHERE a.active ORDER BY a.created_at DESC LIMIT 300`
  );
  res.json(rows.map((a) => ({ id: a.id, whatsapp: a.whatsapp, objective: a.objective, types: a.types, zone: a.zone, minPrice: a.budget_min, maxPrice: a.budget_max, matches: a.matches, createdAt: a.created_at })));
});

// Lance tout de suite les tâches automatiques (rappels, alertes)
r.post('/jobs/run', onlyAdmin, async (_req, res) => res.json(await runJobs()));

// ---------- Demandes du site ----------
r.get('/leads', async (req, res) => {
  const kind = req.query.kind ? String(req.query.kind) : null;
  const { rows } = await query(`SELECT * FROM leads WHERE ($1::text IS NULL OR kind = $1) ORDER BY created_at DESC LIMIT 300`, [kind]);
  res.json(rows);
});
r.patch('/leads/:id', async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(['new', 'contacted', 'converted', 'dismissed']) }), req.body);
  await query('UPDATE leads SET status = $2 WHERE id = $1', [Number(req.params.id), status]);
  res.json({ ok: true });
});

// ---------- Équipe ----------
r.get('/team', async (_req, res) => {
  const { rows } = await query(
    `SELECT a.id, a.name, a.email, a.role, a.phone, a.active, a.created_at,
       (SELECT count(*)::int FROM inspections i WHERE i.agent_id = a.id AND i.status = 'done') AS visits_done,
       (SELECT count(*)::int FROM inspections i WHERE i.agent_id = a.id AND i.status = 'planned') AS visits_planned
     FROM admins a ORDER BY a.active DESC, a.role, a.name`
  );
  res.json(rows);
});

r.post('/team', onlyAdmin, async (req, res) => {
  const b = parse(
    z.object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().toLowerCase().email('Email invalide'),
      phone: z.string().trim().max(20).optional(),
      role: z.enum(['admin', 'agent']).default('agent'),
      password: z.string().min(8, 'Mot de passe : 8 caractères minimum').max(100),
    }),
    req.body
  );
  const exists = await one('SELECT id FROM admins WHERE email = $1', [b.email]);
  if (exists) throw new HttpError(409, 'Cet email est déjà utilisé');
  const a = await one(
    `INSERT INTO admins(name, email, phone, role, password_hash) VALUES ($1,$2,$3,$4,$5) RETURNING id, name, email, role, phone, active`,
    [b.name, b.email, b.phone || null, b.role, await bcrypt.hash(b.password, 10)]
  );
  res.status(201).json(a);
});

r.patch('/team/:id', onlyAdmin, async (req, res) => {
  const b = parse(
    z.object({ role: z.enum(['admin', 'agent']).optional(), active: z.boolean().optional(), password: z.string().min(8).max(100).optional(), phone: z.string().max(20).optional() }),
    req.body
  );
  const id = Number(req.params.id);
  if (id === req.staff.id && (b.active === false || b.role === 'agent')) throw new HttpError(409, 'Tu ne peux pas retirer tes propres droits');
  await query(
    `UPDATE admins SET role = COALESCE($2, role), active = COALESCE($3, active), phone = COALESCE($4, phone),
       password_hash = COALESCE($5, password_hash) WHERE id = $1`,
    [id, b.role ?? null, b.active ?? null, b.phone ?? null, b.password ? await bcrypt.hash(b.password, 10) : null]
  );
  res.json({ ok: true });
});

export default r;
