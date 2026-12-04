// Pages web : accueil public, fiche partageable d'un bien (/b/:id) et espace équipe (/equipe)
import { Router } from 'express';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { one } from '../lib/db.js';
import { loadDetail } from '../lib/properties.js';
import { getSettings } from '../lib/settings.js';
import { config } from '../config.js';
import * as site from '../site/pages.js';

const r = Router();
const pub = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fm = (v) => Number(v).toLocaleString('fr-FR').replace(/ /g, ' ');

const page = ({ title, description = '', image = '', body }) => `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<meta name="description" content="${esc(description)}"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">${image ? `<meta property="og:image" content="${esc(image)}">` : ''}
<link rel="icon" href="/favicon.png"><link rel="apple-touch-icon" href="/brand/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Inter:wght@400;500;600;700&display=swap">
<style>
:root{--g:#0E5E4A;--s:#F4B43A;--t:#C8553D;--sand:#F7F2EA;--ink:#15201C;--mut:#5E6B65}
*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,sans-serif;background:var(--sand);color:var(--ink);-webkit-font-smoothing:antialiased}
h1,h2{font-family:'Bricolage Grotesque',Inter,sans-serif;letter-spacing:-.02em;margin:0}
a{color:inherit}.wrap{max-width:1040px;margin:0 auto;padding:0 20px}
.btn{display:inline-flex;align-items:center;gap:8px;padding:14px 20px;border-radius:14px;font-weight:700;text-decoration:none;border:0;cursor:pointer;font-size:15px}
.btn-g{background:var(--g);color:#fff}.btn-s{background:var(--s);color:var(--ink)}.btn-w{background:#fff;color:var(--ink);border:1px solid #E6DCCB}
.chip{display:inline-block;padding:5px 10px;border-radius:999px;background:#E3F0EB;color:var(--g);font-weight:700;font-size:12px}
.card{background:#fff;border-radius:20px;padding:20px;box-shadow:0 1px 0 #EBE2D3}
</style></head><body>${body}</body></html>`;

// Téléchargement de l'app Android (fichier dans public/download)
const APK = { file: 'Afe-1.1.apk', version: '1.1' };
const apkPath = () => path.join(pub, 'download', APK.file);
const apkInfo = () => { try { return { ...APK, size: Math.round(fs.statSync(apkPath()).size / 1048576) }; } catch { return null; } };
const sendApk = (_req, res, next) => {
  if (!fs.existsSync(apkPath())) return next();
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Cache-Control', 'no-cache');
  res.download(apkPath(), `Afe-${APK.version}.apk`);
};
r.get(['/telecharger/afe.apk', '/apk'], sendApk);
r.get('/telecharger', (req, res, next) => site.download(req, res, apkInfo()).catch(next));

// Site public
const wrapA = (fn) => (req, res, next) => fn(req, res, next).catch(next);
r.get('/', wrapA(site.home));
r.get('/biens', wrapA(site.listings));
r.get('/b/:id', wrapA(site.detail));
r.get('/proprietaires', wrapA(site.owners));
r.get('/vision', wrapA(site.vision));
r.get('/confidentialite', wrapA(site.privacy));
r.get('/credits', wrapA(site.credits));

// Espace équipe (application web, fichiers construits dans public/equipe)
const teamDir = path.join(pub, 'equipe');
r.use('/equipe', express.static(teamDir, { index: false, maxAge: '1h' }));
r.get(/^\/equipe(\/.*)?$/, (_req, res) => {
  const f = path.join(teamDir, 'index.html');
  if (!fs.existsSync(f)) return res.status(503).send('Espace équipe en cours de déploiement');
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(f);
});

r.use(express.static(pub, { maxAge: '7d' }));
r.use(wrapA(site.notFound));

export default r;
