import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../lib/db.js';
import { parse, notFound, HttpError } from '../lib/http.js';
import { optionalAuth } from '../lib/auth.js';
import { PROPERTY_TYPES, TYPE_IDS, BUDGETS } from '../lib/constants.js';
import { searchProperties, loadDetail } from '../lib/properties.js';
import { normalizePhone } from '../lib/format.js';
import { getSettings } from '../lib/settings.js';
import { sendMail } from '../lib/mailer.js';

const r = Router();

const phone = z
  .string()
  .trim()
  .transform(normalizePhone)
  .refine((v) => /^\+\d{8,15}$/.test(v), 'Numéro invalide');

r.get('/health', async (_req, res) => {
  await query('SELECT 1');
  res.json({ ok: true, time: new Date().toISOString() });
});

// Données de référence pour l'app : types, budgets, zones, réglages publics
r.get('/meta', async (_req, res) => {
  const [{ rows: zones }, settings, counts] = await Promise.all([
    query('SELECT id, region, city, name, sort_order FROM zones WHERE active ORDER BY sort_order, name'),
    getSettings(),
    one(`SELECT count(*) FILTER (WHERE status = 'published')::int AS published FROM properties`),
  ]);
  const minRent = Number(settings.minRentBudget) || 10000;
  res.json({
    types: PROPERTY_TYPES,
    budgets: {
      rent: BUDGETS.rent.map((b, i) => (i === 0 ? { ...b, min: minRent, label: `${Math.round(minRent / 1000)} – 30 000` } : b)),
      sale: BUDGETS.sale,
    },
    zones,
    teamWhatsapp: settings.teamWhatsapp,
    teamEmail: settings.teamEmail,
    publishedCount: counts.published,
  });
});

// Choix de profil sur l'écran d'accueil
r.post('/visits', async (req, res) => {
  const b = parse(z.object({ deviceId: z.string().min(4).max(80), profile: z.enum(['owner', 'seeker']) }), req.body);
  await query('INSERT INTO visits(device_id, profile) VALUES ($1, $2)', [b.deviceId, b.profile]);
  res.status(201).json({ ok: true });
});

const filterSchema = z.object({
  objective: z.enum(['rent', 'sale']).optional(),
  types: z.array(z.enum(TYPE_IDS)).max(8).optional(),
  zoneId: z.coerce.number().int().positive().optional(),
  city: z.string().max(80).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  minBedrooms: z.coerce.number().int().min(0).optional(),
  q: z.string().max(80).optional(),
  sort: z.enum(['recent', 'price_asc', 'price_desc']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

function filtersFromQuery(q) {
  const types = q.types || q.type;
  return parse(filterSchema, {
    ...q,
    types: types ? String(types).split(',').filter(Boolean) : undefined,
  });
}

r.get('/properties', async (req, res) => {
  res.json(await searchProperties(filtersFromQuery(req.query)));
});

// Enregistre un filtre (numéro WhatsApp obligatoire) et renvoie les résultats
r.post('/searches', async (req, res) => {
  const b = parse(
    z.object({
      whatsapp: phone,
      deviceId: z.string().max(80).optional(),
      objective: z.enum(['rent', 'sale']).optional(),
      types: z.array(z.enum(TYPE_IDS)).max(8).default([]),
      zoneId: z.coerce.number().int().positive().nullish(),
      city: z.string().max(80).nullish(),
      minPrice: z.coerce.number().int().min(0).nullish(),
      maxPrice: z.coerce.number().int().min(0).nullish(),
    }),
    req.body
  );
  const result = await searchProperties({
    objective: b.objective,
    types: b.types,
    zoneId: b.zoneId ?? undefined,
    city: b.city ?? undefined,
    minPrice: b.minPrice ?? undefined,
    maxPrice: b.maxPrice ?? undefined,
    limit: 20,
  });
  const saved = await one(
    `INSERT INTO searches(whatsapp, device_id, objective, types, zone_id, budget_min, budget_max, results)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [b.whatsapp, b.deviceId || null, b.objective || null, b.types, b.zoneId || null, b.minPrice ?? null, b.maxPrice ?? null, result.total]
  );
  res.status(201).json({ searchId: saved.id, ...result });
});

r.get('/properties/:id', optionalAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw notFound('Bien');
  const out = await loadDetail(id, { includePrivate: req.auth?.role === 'admin' });
  if (!out) throw notFound('Bien');
  const { row, detail } = out;
  const canSeeHidden = req.auth?.role === 'admin' || (req.auth?.role === 'owner' && req.auth.id === row.owner_id);
  if (row.status !== 'published' && !canSeeHidden) throw notFound('Bien');
  res.json(detail);
});

// Fichiers : photos et vidéos publiques ; preuves et pièces réservées aux admins (et à leur propriétaire)
r.get('/media/:id', optionalAuth, async (req, res) => {
  const m = await one('SELECT id, owner_id, property_id, kind, mime, url, is_private, size_bytes FROM media WHERE id = $1', [
    Number(req.params.id),
  ]);
  if (!m) throw notFound('Fichier');
  if (m.is_private) {
    const a = req.auth;
    const ok = a?.role === 'admin' || (a?.role === 'owner' && a.id === m.owner_id);
    if (!ok) throw new HttpError(403, 'Fichier privé');
  }
  if (m.url) return res.redirect(302, m.url);
  const size = m.size_bytes;
  const range = req.headers.range;
  res.setHeader('Content-Type', m.mime);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', m.is_private ? 'private, no-store' : 'public, max-age=604800, immutable');
  if (range && /^bytes=\d*-\d*$/.test(range)) {
    let [start, end] = range.replace('bytes=', '').split('-').map((v) => (v === '' ? null : Number(v)));
    if (start == null) {
      start = Math.max(size - end, 0);
      end = size - 1;
    }
    end = end == null || end >= size ? size - 1 : end;
    if (start > end) return res.status(416).end();
    const part = await one('SELECT substring(data FROM $2 FOR $3) AS chunk FROM media WHERE id = $1', [m.id, start + 1, end - start + 1]);
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
    res.setHeader('Content-Length', end - start + 1);
    return res.end(part.chunk);
  }
  const full = await one('SELECT data FROM media WHERE id = $1', [m.id]);
  res.setHeader('Content-Length', full.data.length);
  res.end(full.data);
});

// Réservation d'un bien par un chercheur
r.post('/reservations', async (req, res) => {
  const b = parse(
    z.object({
      propertyId: z.coerce.number().int().positive(),
      lastName: z.string().trim().min(1).max(80),
      firstNames: z.string().trim().min(1).max(120),
      phone,
      whatsapp: phone,
      email: z.string().trim().email('Email invalide').max(160).optional().or(z.literal('')),
      residence: z.string().trim().min(2).max(160),
      message: z.string().trim().max(1000).optional(),
      deviceId: z.string().max(80).optional(),
    }),
    req.body
  );
  const prop = await one(`SELECT p.id, p.title, p.ref, p.status FROM properties p WHERE p.id = $1`, [b.propertyId]);
  if (!prop || prop.status !== 'published') throw new HttpError(409, "Ce bien n'est plus disponible");
  const row = await one(
    `INSERT INTO reservations(property_id, last_name, first_names, phone, whatsapp, email, residence, message, device_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id, created_at`,
    [prop.id, b.lastName, b.firstNames, b.phone, b.whatsapp, b.email || null, b.residence, b.message || null, b.deviceId || null]
  );
  const settings = await getSettings();
  const autoMessage = String(settings.reservationAutoMessage)
    .replace('{prenom}', b.firstNames.split(' ')[0])
    .replace('{bien}', prop.title);
  const team = String(settings.teamWhatsapp).replace(/\D/g, '');
  const client = b.whatsapp.replace(/\D/g, '');
  const mails = await Promise.all([
    sendMail({ to: b.email, subject: 'Afé · Demande de réservation reçue', text: autoMessage }),
    sendMail({
      to: settings.teamEmail,
      subject: `Nouvelle réservation · ${prop.ref} · ${b.firstNames} ${b.lastName}`,
      text: `Bien : ${prop.title} (${prop.ref})\nClient : ${b.firstNames} ${b.lastName}\nTéléphone : ${b.phone}\nWhatsApp : ${b.whatsapp}\nEmail : ${b.email || '-'}\nRésidence : ${b.residence}\nMessage : ${b.message || '-'}`,
    }),
  ]);
  res.status(201).json({
    id: row.id,
    createdAt: row.created_at,
    autoMessage,
    emailSent: mails[0].sent,
    // Lien que l'équipe utilise pour envoyer le message automatique au client
    clientWhatsappLink: `https://wa.me/${client}?text=${encodeURIComponent(autoMessage)}`,
    teamWhatsappLink: `https://wa.me/${team}?text=${encodeURIComponent(
      `Bonjour Afé, je viens de réserver « ${prop.title} » (${prop.ref}). Je suis ${b.firstNames} ${b.lastName}.`
    )}`,
  });
});

r.post('/properties/:id/report', async (req, res) => {
  const b = parse(z.object({ reason: z.string().trim().min(3).max(500), deviceId: z.string().max(80).optional() }), req.body);
  const p = await one('SELECT id FROM properties WHERE id = $1', [Number(req.params.id)]);
  if (!p) throw notFound('Bien');
  await query('INSERT INTO reports(property_id, reason, device_id) VALUES ($1,$2,$3)', [p.id, b.reason, b.deviceId || null]);
  res.status(201).json({ ok: true });
});

export default r;
