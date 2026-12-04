// Espace documents de l'équipe : lister, lire, modifier, déposer, télécharger (Word, Markdown, original), historique
import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { marked } from 'marked';
import HTMLtoDOCX from 'html-to-docx';
import { unzipSync, strFromU8 } from 'fflate';
import { query, one, tx } from '../lib/db.js';
import { parse, notFound, HttpError } from '../lib/http.js';

const r = Router();
const MAX = 25 * 1024 * 1024;
const up = multer({ storage: multer.memoryStorage(), limits: { fileSize: 60 * 1024 * 1024, files: 1 } });
const BLOCKED = /\.(exe|bat|cmd|sh|msi|js|html?|svgz?)$/i; // pas de fichiers exécutables ni de pages HTML (risque de script)

const out = (d) => ({
  id: d.id, title: d.title, category: d.category, description: d.description, kind: d.kind,
  filename: d.filename, mime: d.mime, size: d.size_bytes, version: d.version, pinned: d.pinned,
  createdAt: d.created_at, updatedAt: d.updated_at, updatedBy: d.updated_by_name || null, createdBy: d.created_by_name || null,
});
const SELECT = `SELECT d.id, d.title, d.category, d.description, d.kind, d.filename, d.mime, d.size_bytes, d.version, d.pinned,
  d.created_at, d.updated_at, u.name AS updated_by_name, c.name AS created_by_name
  FROM documents d LEFT JOIN admins u ON u.id = d.updated_by LEFT JOIN admins c ON c.id = d.created_by`;

const safeName = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 90) || 'document';
const docHtml = (title, md) => `<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/</g, '&lt;')}</title></head><body>${marked.parse(md || '')}</body></html>`;

async function snapshot(c, d, staffId, note) {
  await c.query(
    `INSERT INTO document_versions(document_id, version, title, content, filename, mime, size_bytes, data, note, created_by)
     SELECT id, version, title, content, filename, mime, size_bytes, data, $2, $3 FROM documents WHERE id = $1`,
    [d.id, note || null, staffId]
  );
}

export async function createDocument({ title, category, description, kind, content, file, staffId = null, pinned = false }) {
  return one(
    `INSERT INTO documents(title, category, description, kind, content, filename, mime, size_bytes, data, created_by, updated_by, pinned)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,$11) RETURNING id`,
    [title, category || 'Divers', description || null, kind, kind === 'text' ? content || '' : null,
      file?.originalname || null, file?.mimetype || (kind === 'text' ? 'text/markdown' : null),
      kind === 'text' ? Buffer.byteLength(content || '') : file.size, file?.buffer || null, staffId, pinned]
  );
}

r.get('/documents', async (req, res) => {
  const q = req.query.q ? `%${req.query.q}%` : null;
  const { rows } = await query(
    `${SELECT} WHERE ($1::text IS NULL OR d.title ILIKE $1 OR d.category ILIKE $1 OR d.description ILIKE $1 OR d.content ILIKE $1)
     ORDER BY d.pinned DESC, d.category, d.title`,
    [q]
  );
  const { rows: cats } = await query('SELECT category, count(*)::int AS n FROM documents GROUP BY category ORDER BY category');
  res.json({ items: rows.map(out), categories: cats });
});

r.get('/documents/:id', async (req, res) => {
  const d = await one(`${SELECT.replace('d.pinned,', 'd.pinned, d.content,')} WHERE d.id = $1`, [Number(req.params.id)]);
  if (!d) throw notFound('Document');
  const { rows: versions } = await query(
    `SELECT v.id, v.version, v.title, v.size_bytes, v.note, v.created_at, a.name AS by FROM document_versions v
     LEFT JOIN admins a ON a.id = v.created_by WHERE v.document_id = $1 ORDER BY v.version DESC`,
    [d.id]
  );
  res.json({ ...out(d), content: d.content, versions });
});

// Nouveau document texte
r.post('/documents', async (req, res) => {
  const b = parse(z.object({ title: z.string().trim().min(2).max(160), category: z.string().trim().max(60).optional(), description: z.string().trim().max(500).optional(), content: z.string().max(2_000_000).default('') }), req.body);
  const d = await createDocument({ ...b, kind: 'text', staffId: req.staff.id });
  res.status(201).json(d);
});

// Dépôt d'un fichier (Word, PDF, Excel, image, PowerPoint…)
r.post('/documents/upload', up.single('file'), async (req, res) => {
  const f = req.file;
  if (!f) throw new HttpError(400, 'Aucun fichier reçu');
  if (f.size > MAX) throw new HttpError(413, 'Fichier trop volumineux (25 Mo maximum)');
  if (BLOCKED.test(f.originalname)) throw new HttpError(415, 'Ce type de fichier n’est pas accepté');
  f.originalname = Buffer.from(f.originalname, 'latin1').toString('utf8');
  const title = String(req.body.title || f.originalname.replace(/\.[^.]+$/, '')).slice(0, 160);
  const d = await createDocument({ title, category: req.body.category, description: req.body.description, kind: 'file', file: f, staffId: req.staff.id });
  res.status(201).json(d);
});

// Modifier : titre, catégorie, description, contenu (texte) — l'ancienne version est gardée
r.patch('/documents/:id', async (req, res) => {
  const b = parse(
    z.object({ title: z.string().trim().min(2).max(160).optional(), category: z.string().trim().max(60).optional(), description: z.string().trim().max(500).optional(), content: z.string().max(2_000_000).optional(), pinned: z.boolean().optional(), note: z.string().max(200).optional() }),
    req.body
  );
  const d = await one('SELECT * FROM documents WHERE id = $1', [Number(req.params.id)]);
  if (!d) throw notFound('Document');
  if (b.content !== undefined && d.kind !== 'text') throw new HttpError(400, 'Pour un fichier, dépose une nouvelle version');
  const changesContent = b.content !== undefined && b.content !== d.content;
  await tx(async (c) => {
    if (changesContent) await snapshot(c, d, req.staff.id, b.note);
    await c.query(
      `UPDATE documents SET title = COALESCE($2, title), category = COALESCE($3, category), description = COALESCE($4, description),
         content = COALESCE($5, content), size_bytes = CASE WHEN $5::text IS NULL THEN size_bytes ELSE octet_length($5) END,
         pinned = COALESCE($6, pinned), version = version + $7, updated_by = $8, updated_at = now() WHERE id = $1`,
      [d.id, b.title ?? null, b.category ?? null, b.description ?? null, changesContent ? b.content : null, b.pinned ?? null, changesContent ? 1 : 0, req.staff.id]
    );
  });
  res.json({ ok: true });
});

// Nouvelle version d'un fichier
r.post('/documents/:id/upload', up.single('file'), async (req, res) => {
  const d = await one('SELECT * FROM documents WHERE id = $1', [Number(req.params.id)]);
  if (!d) throw notFound('Document');
  const f = req.file;
  if (!f) throw new HttpError(400, 'Aucun fichier reçu');
  if (f.size > MAX) throw new HttpError(413, 'Fichier trop volumineux (25 Mo maximum)');
  if (BLOCKED.test(f.originalname)) throw new HttpError(415, 'Ce type de fichier n’est pas accepté');
  f.originalname = Buffer.from(f.originalname, 'latin1').toString('utf8');
  await tx(async (c) => {
    await snapshot(c, d, req.staff.id, req.body.note);
    await c.query(
      `UPDATE documents SET kind = 'file', content = NULL, filename = $2, mime = $3, size_bytes = $4, data = $5, version = version + 1, updated_by = $6, updated_at = now() WHERE id = $1`,
      [d.id, f.originalname, f.mimetype, f.size, f.buffer, req.staff.id]
    );
  });
  res.json({ ok: true });
});

// Restaurer une ancienne version (la version actuelle est elle-même gardée)
r.post('/documents/:id/versions/:vid/restore', async (req, res) => {
  const d = await one('SELECT * FROM documents WHERE id = $1', [Number(req.params.id)]);
  const v = await one('SELECT * FROM document_versions WHERE id = $1 AND document_id = $2', [Number(req.params.vid), Number(req.params.id)]);
  if (!d || !v) throw notFound('Version');
  await tx(async (c) => {
    await snapshot(c, d, req.staff.id, `Avant restauration de la v${v.version}`);
    await c.query(
      `UPDATE documents SET title = $2, content = $3, filename = $4, mime = $5, size_bytes = $6, data = $7, kind = CASE WHEN $3::text IS NULL THEN 'file' ELSE 'text' END,
         version = version + 1, updated_by = $8, updated_at = now() WHERE id = $1`,
      [d.id, v.title, v.content, v.filename, v.mime, v.size_bytes, v.data, req.staff.id]
    );
  });
  res.json({ ok: true });
});

r.delete('/documents/:id', async (req, res) => {
  if (req.staff.role !== 'admin') throw new HttpError(403, 'Seul un administrateur peut supprimer un document');
  await query('DELETE FROM documents WHERE id = $1', [Number(req.params.id)]);
  res.json({ ok: true });
});

// Téléchargement : ?format=docx|md pour un texte, fichier original sinon ; ?version=ID pour une ancienne version
r.get('/documents/:id/download', async (req, res) => {
  const vid = req.query.version ? Number(req.query.version) : null;
  const d = vid
    ? await one('SELECT * FROM document_versions WHERE id = $1 AND document_id = $2', [vid, Number(req.params.id)])
    : await one('SELECT * FROM documents WHERE id = $1', [Number(req.params.id)]);
  if (!d) throw notFound('Document');
  const isText = d.content != null;
  const fmt = String(req.query.format || (isText ? 'docx' : 'original'));
  res.setHeader('Cache-Control', 'private, no-store');
  if (isText && fmt === 'md') {
    res.attachment(`${safeName(d.title)}.md`);
    return res.type('text/markdown; charset=utf-8').send(d.content);
  }
  if (isText) {
    const buf = await HTMLtoDOCX(docHtml(d.title, d.content), null, { title: d.title, creator: 'Afé', font: 'Calibri', fontSize: 22, table: { row: { cantSplit: true } }, footer: true, pageNumber: true });
    res.attachment(`${safeName(d.title)}.docx`);
    return res.type('application/vnd.openxmlformats-officedocument.wordprocessingml.document').send(Buffer.from(buf));
  }
  res.attachment(d.filename || safeName(d.title));
  res.type(d.mime || 'application/octet-stream').send(d.data);
});

// Importer un pack .zip préparé (manifest.json + fichiers) : textes modifiables et fichiers
r.post('/documents/import', up.single('file'), async (req, res) => {
  if (req.staff.role !== 'admin') throw new HttpError(403, 'Réservé aux administrateurs');
  if (!req.file) throw new HttpError(400, 'Aucun fichier reçu');
  let files;
  try { files = unzipSync(new Uint8Array(req.file.buffer)); } catch { throw new HttpError(400, 'Archive .zip illisible'); }
  const manifest = files['manifest.json'] ? JSON.parse(strFromU8(files['manifest.json'])) : null;
  if (!manifest?.documents) throw new HttpError(400, 'manifest.json manquant dans l’archive');
  let created = 0, skipped = 0;
  for (const m of manifest.documents) {
    const raw = files[m.file];
    if (!raw) continue;
    const exists = await one('SELECT id FROM documents WHERE title = $1 AND category = $2', [m.title, m.category]);
    if (exists) { skipped++; continue; }
    if (m.kind === 'text') await createDocument({ title: m.title, category: m.category, description: m.description, kind: 'text', content: strFromU8(raw), staffId: req.staff.id, pinned: !!m.pinned });
    else await createDocument({ title: m.title, category: m.category, description: m.description, kind: 'file', file: { originalname: m.filename || m.file.split('/').pop(), mimetype: m.mime || 'application/octet-stream', size: raw.length, buffer: Buffer.from(raw) }, staffId: req.staff.id, pinned: !!m.pinned });
    created++;
  }
  res.json({ created, skipped });
});

export default r;
