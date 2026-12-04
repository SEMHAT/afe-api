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
import { config } from '../config.js';
import { parseVoice } from '../lib/voice.js';
import { queueWhatsapp } from '../lib/notify.js';
import { startPayment, refreshPayment, paymentOut } from '../lib/payments.js';
import { fedapayMode } from '../lib/fedapay.js';
import rateLimit from 'express-rate-limit';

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
  cities: z.array(z.string().max(80)).max(6).optional(),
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
    cities: q.cities ? String(q.cities).split('|').filter(Boolean) : undefined,
  });
}

r.get('/properties', async (req, res) => {
  res.json(await searchProperties({ ...filtersFromQuery(req.query), hideStale: config.availabilityHideDays }));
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
      cities: z.array(z.string().max(80)).max(6).nullish(),
      minPrice: z.coerce.number().int().min(0).nullish(),
      maxPrice: z.coerce.number().int().min(0).nullish(),
      minBedrooms: z.coerce.number().int().min(0).nullish(),
      voice: z.string().max(300).nullish(),
    }),
    req.body
  );
  const result = await searchProperties({
    objective: b.objective,
    types: b.types,
    zoneId: b.zoneId ?? undefined,
    city: b.city ?? undefined,
    cities: b.cities ?? undefined,
    minPrice: b.minPrice ?? undefined,
    maxPrice: b.maxPrice ?? undefined,
    minBedrooms: b.minBedrooms ?? undefined,
    hideStale: config.availabilityHideDays,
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
  const prop = await one(`SELECT p.id, p.title, p.ref, p.status, p.objective FROM properties p WHERE p.id = $1`, [b.propertyId]);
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
  await queueWhatsapp({ kind: 'reservation', to: b.whatsapp, name: `${b.firstNames} ${b.lastName}`, body: autoMessage, propertyId: prop.id, refId: row.id });
  const fee = prop.objective === 'sale' ? settings.prices.reservationSale : settings.prices.reservationRent;
  res.status(201).json({
    id: row.id,
    createdAt: row.created_at,
    reservationFee: fee,
    paymentsEnabled: !!fedapayMode(),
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
  // Plusieurs personnes disent « déjà loué » : l'équipe est prévenue pour vérifier
  const n = await one(
    `SELECT count(DISTINCT coalesce(device_id, id::text))::int AS n FROM reports WHERE property_id = $1 AND status = 'open' AND reason ILIKE 'Déjà loué%' AND created_at > now() - interval '14 days'`,
    [p.id]
  );
  if (n.n >= 2) {
    const s = await getSettings();
    await queueWhatsapp({ kind: 'report', to: s.teamWhatsapp, name: 'Équipe Afé', body: `${n.n} personnes signalent le bien ${p.id} comme déjà loué. À vérifier avec le propriétaire.`, propertyId: p.id });
  }
  res.status(201).json({ ok: true });
});

// ===== Demandes venues du site (propriétaire, liste d'attente iPhone, contact) =====
const leadLimit = rateLimit({ windowMs: 15 * 60_000, limit: 8, standardHeaders: true, legacyHeaders: false });
r.post('/leads', leadLimit, async (req, res) => {
  const b = parse(
    z.object({
      kind: z.enum(['owner', 'ios', 'contact']),
      name: z.string().trim().max(120).optional(),
      phone,
      zone: z.string().trim().max(120).optional(),
      type: z.enum(TYPE_IDS).optional(),
      objective: z.enum(['rent', 'sale']).optional(),
      price: z.coerce.number().int().min(0).max(10_000_000_000).optional(),
      message: z.string().trim().max(1000).optional(),
      website: z.string().max(0).optional(), // piège à robots : doit rester vide
    }),
    req.body
  );
  if (b.kind === 'owner' && !b.name) throw new HttpError(400, 'Indique ton nom');
  const lead = await one(
    `INSERT INTO leads(kind, name, phone, zone, type, objective, price, message) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [b.kind, b.name || null, b.phone, b.zone || null, b.type || null, b.objective || null, b.price ?? null, b.message || null]
  );
  if (b.kind !== 'ios') {
    const s = await getSettings();
    const what = b.kind === 'owner'
      ? `Nouveau propriétaire sur le site : ${b.name} (${b.phone}) veut ${b.objective === 'sale' ? 'vendre' : 'louer'} ${b.type ? b.type.replace('_', '-') : 'un bien'}${b.zone ? ` à ${b.zone}` : ''}${b.price ? `, ${Number(b.price).toLocaleString('fr-FR')} FCFA` : ''}.`
      : `Message du site de ${b.name || b.phone} : ${b.message || ''}`;
    await queueWhatsapp({ kind: 'lead', to: s.teamWhatsapp, name: 'Équipe Afé', body: what, refId: lead.id });
  }
  res.status(201).json({ ok: true, id: lead.id });
});

// ===== Recherche vocale : phrase → filtres =====
const voiceLimit = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false });
r.post('/voice/parse', voiceLimit, async (req, res) => {
  const b = parse(z.object({ text: z.string().trim().min(2, 'Phrase trop courte').max(300) }), req.body);
  res.json(await parseVoice(b.text));
});

// ===== Alertes : prévenir sur WhatsApp quand un bien correspondant arrive =====
r.post('/alerts', async (req, res) => {
  const b = parse(
    z.object({
      whatsapp: phone,
      deviceId: z.string().max(80).optional(),
      objective: z.enum(['rent', 'sale']).optional(),
      types: z.array(z.enum(TYPE_IDS)).max(8).default([]),
      zoneId: z.coerce.number().int().positive().nullish(),
      minPrice: z.coerce.number().int().min(0).nullish(),
      maxPrice: z.coerce.number().int().min(0).nullish(),
    }),
    req.body
  );
  const count = await one('SELECT count(*)::int AS n FROM alerts WHERE whatsapp = $1 AND active', [b.whatsapp]);
  if (count.n >= 5) throw new HttpError(409, 'Tu as déjà 5 alertes actives. Supprime-en une pour en créer une autre.');
  const a = await one(
    `INSERT INTO alerts(whatsapp, device_id, objective, types, zone_id, budget_min, budget_max) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, created_at`,
    [b.whatsapp, b.deviceId || null, b.objective || null, b.types, b.zoneId || null, b.minPrice ?? null, b.maxPrice ?? null]
  );
  res.status(201).json(a);
});

r.get('/alerts', async (req, res) => {
  const deviceId = String(req.query.deviceId || '');
  if (deviceId.length < 4) return res.json([]);
  const { rows } = await query(
    `SELECT a.*, z.name AS zone_name FROM alerts a LEFT JOIN zones z ON z.id = a.zone_id WHERE a.device_id = $1 AND a.active ORDER BY a.id DESC`,
    [deviceId]
  );
  res.json(rows.map((a) => ({ id: a.id, objective: a.objective, types: a.types, zone: a.zone_name, minPrice: a.budget_min, maxPrice: a.budget_max, matches: a.matches, createdAt: a.created_at })));
});

r.delete('/alerts/:id', async (req, res) => {
  const deviceId = String(req.query.deviceId || '');
  await query('UPDATE alerts SET active = false WHERE id = $1 AND device_id = $2', [Number(req.params.id), deviceId]);
  res.json({ ok: true });
});

// ===== Paiements Mobile Money (FedaPay) =====
r.get('/payments/config', async (_req, res) => {
  const s = await getSettings();
  res.json({ enabled: !!fedapayMode(), mode: fedapayMode(), prices: s.prices, methods: ['Mixx by Yas', 'Moov Money'] });
});

r.post('/payments/reservation', async (req, res) => {
  const b = parse(z.object({ reservationId: z.coerce.number().int().positive(), deviceId: z.string().max(80).optional() }), req.body);
  const rv = await one(
    `SELECT rv.*, p.objective FROM reservations rv JOIN properties p ON p.id = rv.property_id WHERE rv.id = $1`,
    [b.reservationId]
  );
  if (!rv) throw notFound('Réservation');
  if (rv.device_id && b.deviceId && rv.device_id !== b.deviceId) throw new HttpError(403, 'Réservation introuvable sur cet appareil');
  const done = await one(`SELECT id FROM payments WHERE reservation_id = $1 AND status = 'approved'`, [rv.id]);
  if (done) throw new HttpError(409, 'Les frais de cette réservation sont déjà payés');
  const s = await getSettings();
  const amount = rv.objective === 'sale' ? s.prices.reservationSale : s.prices.reservationRent;
  const out = await startPayment({
    kind: 'reservation_fee', amount, propertyId: rv.property_id, reservationId: rv.id,
    payer: { name: `${rv.first_names} ${rv.last_name}`, phone: rv.phone },
  });
  res.status(201).json(out);
});

r.get('/payments/:id', async (req, res) => {
  res.json(paymentOut(await refreshPayment(Number(req.params.id))));
});

// Page de retour après paiement (ouverte dans le navigateur du téléphone)
r.get('/payments/:id/retour', async (req, res) => {
  let p = null;
  try { p = await refreshPayment(Number(req.params.id)); } catch { /* affichage neutre */ }
  const ok = p?.status === 'approved';
  const title = ok ? 'Paiement reçu' : p?.status === 'pending' ? 'Paiement en cours' : 'Paiement non abouti';
  const text = ok
    ? `Merci ! ${Number(p.amount).toLocaleString('fr-FR')} FCFA bien reçus. Tu peux revenir dans l'app Afé.`
    : p?.status === 'pending'
      ? "Valide l'opération sur ton téléphone (code Mobile Money), puis reviens dans l'app."
      : "Le paiement n'a pas été validé. Tu peux réessayer depuis l'app.";
  res.type('html').send(`<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Afé</title>
<body style="margin:0;font-family:system-ui,sans-serif;background:#F7F2EA;color:#15201C;display:grid;place-items:center;min-height:100vh">
<main style="max-width:360px;padding:28px;text-align:center"><div style="width:64px;height:64px;border-radius:32px;margin:0 auto 16px;background:${ok ? '#0E5E4A' : '#F4B43A'};color:#fff;font-size:34px;line-height:64px">${ok ? '✓' : '…'}</div>
<h1 style="font-size:24px;margin:0 0 8px">${title}</h1><p style="color:#5b6b64;line-height:1.5">${text}</p>
<a href="afe://payment/${p?.id || ''}" style="display:inline-block;margin-top:14px;background:#0E5E4A;color:#fff;padding:14px 22px;border-radius:14px;text-decoration:none;font-weight:700">Revenir dans Afé</a></main></body></html>`);
});

// Notification FedaPay : on relit toujours le statut chez FedaPay, on ne fait pas confiance au corps reçu
r.post('/payments/webhook', async (req, res) => {
  const txId = String(req.body?.entity?.id || req.body?.id || '');
  if (txId) {
    const p = await one('SELECT id FROM payments WHERE provider_tx_id = $1', [txId]);
    if (p) await refreshPayment(p.id).catch((e) => console.error('webhook', e.message));
  }
  res.json({ received: true });
});

export default r;
