import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { one, query } from '../lib/db.js';
import { parse, HttpError } from '../lib/http.js';
import { signToken } from '../lib/auth.js';
import { normalizePhone, ownerCode, ownerPublic } from '../lib/format.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

const phone = z
  .string()
  .trim()
  .transform(normalizePhone)
  .refine((v) => /^\+\d{8,15}$/.test(v), 'Numéro invalide');

r.post('/owner/register', limiter, async (req, res) => {
  const b = parse(
    z.object({
      lastName: z.string().trim().min(1).max(80),
      firstNames: z.string().trim().min(1).max(120),
      idType: z.enum(['CNI', 'Passeport', 'Carte consulaire', 'Permis']).default('CNI'),
      idNumber: z.string().trim().min(4).max(40),
      phone,
      whatsapp: phone,
      email: z.string().trim().email('Email invalide').max(160).optional().or(z.literal('')),
      residence: z.string().trim().min(2).max(160),
      password: z.string().min(6, 'Au moins 6 caractères').max(100),
      consent: z.literal(true, { message: 'Le consentement est obligatoire' }),
    }),
    req.body
  );
  const exists = await one('SELECT id FROM owners WHERE phone = $1', [b.phone]);
  if (exists) throw new HttpError(409, 'Un compte existe déjà avec ce numéro');
  const hash = await bcrypt.hash(b.password, 10);
  const o = await one(
    `INSERT INTO owners(last_name, first_names, id_type, id_number, phone, whatsapp, email, residence, password_hash)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [b.lastName, b.firstNames, b.idType, b.idNumber, b.phone, b.whatsapp, b.email || null, b.residence, hash]
  );
  const owner = await one('UPDATE owners SET code = $2 WHERE id = $1 RETURNING *', [o.id, ownerCode(o.id)]);
  await query(
    `INSERT INTO messages(owner_id, sender, body) VALUES ($1, 'admin', $2)`,
    [
      owner.id,
      `Bienvenue sur Afé, ${owner.first_names.split(' ')[0]} ! Ton ID propriétaire est ${owner.code}. Publie ton premier bien : notre équipe le vérifie avant sa mise en ligne. Écris-nous ici pour toute question.`,
    ]
  );
  res.status(201).json({ token: signToken({ role: 'owner', id: owner.id }), owner: ownerPublic(owner) });
});

r.post('/owner/login', limiter, async (req, res) => {
  const b = parse(z.object({ phone, password: z.string().min(1) }), req.body);
  const o = await one('SELECT * FROM owners WHERE phone = $1', [b.phone]);
  if (!o || !(await bcrypt.compare(b.password, o.password_hash))) throw new HttpError(401, 'Numéro ou mot de passe incorrect');
  res.json({ token: signToken({ role: 'owner', id: o.id }), owner: ownerPublic(o) });
});

r.post('/admin/login', limiter, async (req, res) => {
  const b = parse(z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) }), req.body);
  const a = await one('SELECT * FROM admins WHERE lower(email) = $1', [b.email]);
  if (!a || !(await bcrypt.compare(b.password, a.password_hash))) throw new HttpError(401, 'Email ou mot de passe incorrect');
  if (a.active === false) throw new HttpError(403, 'Compte désactivé');
  res.json({ token: signToken({ role: 'admin', id: a.id }), admin: { id: a.id, name: a.name, email: a.email, role: a.role || 'admin' } });
});

export default r;
