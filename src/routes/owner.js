import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../lib/db.js';
import { parse, notFound, HttpError } from '../lib/http.js';
import { requireOwner } from '../lib/auth.js';
import { TYPE_IDS } from '../lib/constants.js';
import { ownerPublic, normalizePhone, propertyRef } from '../lib/format.js';
import { searchProperties, loadDetail } from '../lib/properties.js';
import { upload, checkFile, saveFile, LIMITS } from '../lib/upload.js';
import { getSettings } from '../lib/settings.js';
import { startPayment } from '../lib/payments.js';

const r = Router();
r.use(requireOwner);

const phone = z
  .string()
  .trim()
  .transform(normalizePhone)
  .refine((v) => /^\+\d{8,15}$/.test(v), 'Numéro invalide');

async function myProperty(req) {
  const p = await one('SELECT * FROM properties WHERE id = $1 AND owner_id = $2', [Number(req.params.id), req.auth.id]);
  if (!p) throw notFound('Bien');
  return p;
}

// ---------- Profil ----------
r.get('/me', async (req, res) => {
  const o = await one('SELECT * FROM owners WHERE id = $1', [req.auth.id]);
  if (!o) throw notFound('Compte');
  res.json(ownerPublic(o));
});

r.patch('/me', async (req, res) => {
  const b = parse(
    z.object({
      phone: phone.optional(),
      whatsapp: phone.optional(),
      email: z.string().trim().email('Email invalide').max(160).optional().or(z.literal('')),
      residence: z.string().trim().min(2).max(160).optional(),
    }),
    req.body
  );
  const o = await one(
    `UPDATE owners SET phone = COALESCE($2, phone), whatsapp = COALESCE($3, whatsapp),
       email = CASE WHEN $4::text IS NULL THEN email WHEN $4 = '' THEN NULL ELSE $4 END,
       residence = COALESCE($5, residence), updated_at = now()
     WHERE id = $1 RETURNING *`,
    [req.auth.id, b.phone ?? null, b.whatsapp ?? null, b.email ?? null, b.residence ?? null]
  );
  res.json(ownerPublic(o));
});

r.post('/me/avatar', upload.single('file'), async (req, res) => {
  checkFile(req.file, 'avatar');
  const m = await saveFile({ file: req.file, kind: 'avatar', ownerId: req.auth.id });
  const o = await one('UPDATE owners SET avatar_media_id = $2, updated_at = now() WHERE id = $1 RETURNING *', [req.auth.id, m.id]);
  res.json(ownerPublic(o));
});

r.get('/stats', async (req, res) => {
  const s = await one(
    `SELECT
       count(*) FILTER (WHERE p.status = 'published')::int AS online,
       count(*) FILTER (WHERE p.status = 'pending')::int AS pending,
       count(*) FILTER (WHERE p.status = 'to_fix')::int AS to_fix,
       count(*)::int AS total,
       (SELECT count(*)::int FROM reservations rv JOIN properties pp ON pp.id = rv.property_id WHERE pp.owner_id = $1) AS reservations,
       (SELECT count(*)::int FROM messages m WHERE m.owner_id = $1 AND m.sender = 'admin' AND m.read_at IS NULL) AS unread
     FROM properties p WHERE p.owner_id = $1 AND p.status <> 'archived'`,
    [req.auth.id]
  );
  res.json(s);
});

// ---------- Biens ----------
r.get('/properties', async (req, res) => {
  const out = await searchProperties(
    { limit: 50, page: req.query.page },
    { statuses: ['draft', 'pending', 'to_fix', 'published', 'reserved', 'occupied', 'sold'], ownerId: req.auth.id }
  );
  res.json(out);
});

const propertyFields = z.object({
  objective: z.enum(['rent', 'sale']),
  type: z.enum(TYPE_IDS),
  zoneId: z.coerce.number().int().positive().nullish(),
  title: z.string().trim().max(120).optional(),
  price: z.coerce.number().int().min(0).max(100_000_000_000).optional(),
  depositMonths: z.coerce.number().min(0).max(24).nullish(),
  advanceMonths: z.coerce.number().min(0).max(24).nullish(),
  bedrooms: z.coerce.number().int().min(0).max(100).optional(),
  bathrooms: z.coerce.number().int().min(0).max(100).optional(),
  garages: z.coerce.number().int().min(0).max(50).optional(),
  livingRooms: z.coerce.number().int().min(0).max(50).optional(),
  hasYard: z.coerce.boolean().optional(),
  surfaceM2: z.coerce.number().int().min(0).max(10_000_000).nullish(),
  description: z.string().trim().max(3000).optional(),
});

const COLS = {
  objective: 'objective', type: 'type', zoneId: 'zone_id', title: 'title', price: 'price',
  depositMonths: 'deposit_months', advanceMonths: 'advance_months', bedrooms: 'bedrooms', bathrooms: 'bathrooms',
  garages: 'garages', livingRooms: 'living_rooms', hasYard: 'has_yard', surfaceM2: 'surface_m2', description: 'description',
};

r.post('/properties', async (req, res) => {
  const b = parse(propertyFields, req.body);
  const keys = Object.keys(b).filter((k) => b[k] !== undefined);
  const cols = ['owner_id', ...keys.map((k) => COLS[k])];
  const vals = [req.auth.id, ...keys.map((k) => b[k])];
  const p = await one(
    `INSERT INTO properties(${cols.join(',')}) VALUES (${vals.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id`,
    vals
  );
  await query('UPDATE properties SET ref = $2 WHERE id = $1', [p.id, propertyRef(p.id)]);
  const { detail } = await loadDetail(p.id, { includePrivate: true });
  res.status(201).json(detail);
});

r.get('/properties/:id', async (req, res) => {
  const p = await myProperty(req);
  const { detail } = await loadDetail(p.id, { includePrivate: true });
  res.json(detail);
});

// Si un bien déjà publié change de prix ou de description, il repasse en vérification
const SENSITIVE = ['price', 'objective', 'type', 'zoneId', 'depositMonths', 'advanceMonths'];

r.patch('/properties/:id', async (req, res) => {
  const p = await myProperty(req);
  const b = parse(propertyFields.partial(), req.body);
  const keys = Object.keys(b).filter((k) => b[k] !== undefined);
  if (!keys.length) throw new HttpError(400, 'Rien à modifier');
  const sets = keys.map((k, i) => `${COLS[k]} = $${i + 2}`);
  let backToReview = false;
  if (['published', 'reserved'].includes(p.status) && keys.some((k) => SENSITIVE.includes(k))) {
    sets.push(`status = 'pending'`);
    backToReview = true;
  }
  await query(`UPDATE properties SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, [p.id, ...keys.map((k) => b[k])]);
  const { detail } = await loadDetail(p.id, { includePrivate: true });
  res.json({ ...detail, backToReview });
});

r.delete('/properties/:id', async (req, res) => {
  const p = await myProperty(req);
  await query('DELETE FROM properties WHERE id = $1', [p.id]);
  res.json({ ok: true });
});

// Envoi pour vérification
r.post('/properties/:id/submit', async (req, res) => {
  const p = await myProperty(req);
  if (!['draft', 'to_fix'].includes(p.status)) throw new HttpError(409, 'Ce bien est déjà envoyé ou publié');
  const c = await one(
    `SELECT count(*) FILTER (WHERE kind = 'image')::int AS images, count(*) FILTER (WHERE kind = 'proof')::int AS proofs
     FROM media WHERE property_id = $1`,
    [p.id]
  );
  const missing = [];
  if (!p.title) missing.push('un titre');
  if (!p.zone_id) missing.push('la zone');
  if (!p.price) missing.push('le prix');
  if (c.images < 1) missing.push('au moins une photo');
  if (c.proofs < 1) missing.push('un document de preuve');
  if (missing.length) throw new HttpError(400, `Il manque ${missing.join(', ')}`);
  await query(`UPDATE properties SET status = 'pending', updated_at = now() WHERE id = $1`, [p.id]);
  res.json({ ok: true, status: 'pending' });
});

// Statut côté propriétaire : occupé, vendu, de nouveau disponible
r.patch('/properties/:id/status', async (req, res) => {
  const p = await myProperty(req);
  const { status } = parse(z.object({ status: z.enum(['published', 'occupied', 'sold', 'archived']) }), req.body);
  if (status === 'published') {
    if (!['occupied', 'sold', 'archived'].includes(p.status) || !p.verified_at)
      throw new HttpError(409, 'Ce bien doit d’abord être vérifié par l’équipe');
  } else if (!['published', 'reserved', 'occupied', 'sold'].includes(p.status) && status !== 'archived') {
    throw new HttpError(409, 'Statut impossible pour ce bien');
  }
  await query('UPDATE properties SET status = $2, updated_at = now() WHERE id = $1', [p.id, status]);
  res.json({ ok: true, status });
});

// Médias d'un bien
r.post('/properties/:id/media', upload.single('file'), async (req, res) => {
  const p = await myProperty(req);
  const kind = String(req.body.kind || 'image');
  if (!['image', 'video', 'proof'].includes(kind)) throw new HttpError(400, 'Type de média invalide');
  checkFile(req.file, kind);
  const n = await one('SELECT count(*)::int AS n, COALESCE(max(position), -1) AS pos FROM media WHERE property_id = $1 AND kind = $2', [
    p.id,
    kind,
  ]);
  if (n.n >= LIMITS[kind]) throw new HttpError(409, `Maximum ${LIMITS[kind]} ${kind === 'image' ? 'photos' : kind === 'video' ? 'vidéos' : 'documents'}`);
  const m = await saveFile({
    file: req.file,
    kind,
    ownerId: req.auth.id,
    propertyId: p.id,
    label: req.body.label ? String(req.body.label).slice(0, 60) : null,
    isPrivate: kind === 'proof',
    position: n.pos + 1,
  });
  // Nouvelle photo ou preuve sur un bien publié : nouvelle vérification
  if (['published', 'reserved'].includes(p.status)) await query(`UPDATE properties SET status = 'pending' WHERE id = $1`, [p.id]);
  res.status(201).json({ ...m, url: `/api/media/${m.id}` });
});

r.delete('/properties/:id/media/:mediaId', async (req, res) => {
  const p = await myProperty(req);
  const del = await one('DELETE FROM media WHERE id = $1 AND property_id = $2 RETURNING id', [Number(req.params.mediaId), p.id]);
  if (!del) throw notFound('Fichier');
  res.json({ ok: true });
});

r.post('/properties/:id/media/:mediaId/cover', async (req, res) => {
  const p = await myProperty(req);
  const m = await one(`SELECT id FROM media WHERE id = $1 AND property_id = $2 AND kind = 'image'`, [Number(req.params.mediaId), p.id]);
  if (!m) throw notFound('Photo');
  await query(`UPDATE media SET position = position + 1 WHERE property_id = $1 AND kind = 'image'`, [p.id]);
  await query('UPDATE media SET position = 0 WHERE id = $1', [m.id]);
  res.json({ ok: true });
});

// ---------- Messagerie avec l'équipe ----------
r.get('/messages', async (req, res) => {
  const { rows } = await query(
    `SELECT m.id, m.sender, m.body, m.created_at, m.read_at, m.property_id, p.title AS property_title, p.status AS property_status,
            m.attachment_id, a.mime AS attachment_mime
     FROM messages m LEFT JOIN properties p ON p.id = m.property_id LEFT JOIN media a ON a.id = m.attachment_id
     WHERE m.owner_id = $1 ORDER BY m.created_at, m.id`,
    [req.auth.id]
  );
  await query(`UPDATE messages SET read_at = now() WHERE owner_id = $1 AND sender = 'admin' AND read_at IS NULL`, [req.auth.id]);
  res.json(rows.map(msgOut));
});

r.post('/messages', upload.single('file'), async (req, res) => {
  const body = String(req.body.body || '').trim().slice(0, 2000);
  let attachmentId = null;
  if (req.file) {
    checkFile(req.file, 'attachment');
    const m = await saveFile({ file: req.file, kind: 'attachment', ownerId: req.auth.id, isPrivate: true });
    attachmentId = m.id;
  }
  if (!body && !attachmentId) throw new HttpError(400, 'Message vide');
  const propertyId = req.body.propertyId ? Number(req.body.propertyId) : null;
  const m = await one(
    `INSERT INTO messages(owner_id, sender, body, attachment_id, property_id) VALUES ($1,'owner',$2,$3,$4) RETURNING *`,
    [req.auth.id, body, attachmentId, propertyId]
  );
  res.status(201).json(msgOut(m));
});

export function msgOut(m) {
  return {
    id: m.id,
    sender: m.sender,
    body: m.body,
    createdAt: m.created_at,
    readAt: m.read_at,
    property: m.property_id ? { id: m.property_id, title: m.property_title, status: m.property_status } : null,
    attachment: m.attachment_id ? { id: m.attachment_id, url: `/api/media/${m.attachment_id}`, mime: m.attachment_mime } : null,
  };
}

// ---------- Disponibilité : le propriétaire confirme que le bien est toujours libre ----------
r.post('/properties/:id/confirm-available', async (req, res) => {
  const p = await myProperty(req);
  if (p.status !== 'published') throw new HttpError(409, 'Seuls les biens en ligne se reconfirment');
  await query('UPDATE properties SET availability_confirmed_at = now(), availability_reminded_at = NULL WHERE id = $1', [p.id]);
  await query(`UPDATE notifications SET status = 'dismissed' WHERE status = 'pending' AND kind = 'availability' AND property_id = $1`, [p.id]);
  res.json({ ok: true, confirmedAt: new Date().toISOString() });
});

// ---------- Mise en avant payante (FedaPay) ----------
r.post('/properties/:id/boost', async (req, res) => {
  const b = parse(z.object({ days: z.union([z.literal(7), z.literal(30)]) }), req.body);
  const p = await myProperty(req);
  if (p.status !== 'published') throw new HttpError(409, 'Le bien doit être en ligne pour être mis en avant');
  const o = await one('SELECT first_names, last_name, phone FROM owners WHERE id = $1', [req.auth.id]);
  const s = await getSettings();
  const out = await startPayment({
    kind: b.days === 7 ? 'boost_7' : 'boost_30',
    amount: b.days === 7 ? s.prices.boost7 : s.prices.boost30,
    propertyId: p.id,
    ownerId: req.auth.id,
    payer: { name: `${o.first_names} ${o.last_name}`, phone: o.phone },
  });
  res.status(201).json(out);
});

r.get('/payments', async (req, res) => {
  const { rows } = await query('SELECT * FROM payments WHERE owner_id = $1 ORDER BY id DESC LIMIT 50', [req.auth.id]);
  const { paymentOut } = await import('../lib/payments.js');
  res.json(rows.map(paymentOut));
});

export default r;
