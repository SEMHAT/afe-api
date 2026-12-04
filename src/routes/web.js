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
const apkSize = () => { try { return Math.round(fs.statSync(apkPath()).size / 1048576); } catch { return null; } };
r.get(['/telecharger', '/telecharger/afe.apk'], (_req, res, next) => {
  if (!fs.existsSync(apkPath())) return next();
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Cache-Control', 'no-cache');
  res.download(apkPath(), `Afe-${APK.version}.apk`);
});

// Accueil public
r.get('/', async (_req, res) => {
  const [c, s] = await Promise.all([
    one(`SELECT count(*) FILTER (WHERE status='published')::int AS published, count(DISTINCT zone_id) FILTER (WHERE status='published')::int AS zones FROM properties`),
    getSettings(),
  ]);
  const wa = String(s.teamWhatsapp).replace(/\D/g, '');
  res.type('html').send(
    page({
      title: 'Afé · Ton chez-toi, vérifié',
      description: 'Location et vente de biens vérifiés au Togo : chambres, appartements, villas, boutiques, terrains.',
      body: `<header style="background:var(--g);color:#fff"><div class="wrap" style="display:flex;justify-content:space-between;align-items:center;padding:18px 20px">
<img src="/brand/afe-logo-horizontal-white.svg" alt="Afé" height="34"><a href="/equipe" style="color:#fff;opacity:.8;font-size:14px;text-decoration:none">Espace équipe</a></div>
<div class="wrap" style="padding:56px 20px 72px;display:grid;gap:28px;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));align-items:center">
<div><span class="chip" style="background:rgba(255,255,255,.14);color:#fff">Lomé et tout le Togo</span>
<h1 style="font-size:clamp(36px,6vw,58px);line-height:1.02;margin:16px 0">Ton chez-toi,<br><span style="color:var(--s)">vérifié.</span></h1>
<p style="font-size:18px;line-height:1.55;opacity:.9;max-width:460px">Chaque annonce est contrôlée par notre équipe : pièces du propriétaire, titre du bien, visite sur place. Caution et avance affichées, plafonnées à 3 mois comme le veut la loi.</p>
<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:22px">${apkSize() ? `<a class="btn btn-s" href="/telecharger" download>⬇ Télécharger l'app Android</a>` : config.apkUrl ? `<a class="btn btn-s" href="${esc(config.apkUrl)}">Télécharger l'app Android</a>` : `<span class="btn btn-s" style="cursor:default">App Android : bientôt sur Google Play</span>`}
<a class="btn" style="background:rgba(255,255,255,.12);color:#fff" href="https://wa.me/${wa}?text=${encodeURIComponent('Bonjour Afé, je cherche un logement.')}">Écrire sur WhatsApp</a></div>
${apkSize() ? `<p style="font-size:13px;opacity:.75;margin-top:12px;max-width:440px;line-height:1.5">Version ${APK.version} · ${apkSize()} Mo. À l'installation, autorise « sources inconnues » quand le téléphone le demande.</p>` : ''}</div>
<div class="card" style="color:var(--ink)"><div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
<div><div style="font:800 34px 'Bricolage Grotesque'">${c.published}</div><div style="color:var(--mut)">biens vérifiés en ligne</div></div>
<div><div style="font:800 34px 'Bricolage Grotesque'">${c.zones}</div><div style="color:var(--mut)">quartiers couverts</div></div>
<div><div style="font:800 34px 'Bricolage Grotesque'">3 mois</div><div style="color:var(--mut)">caution maximum</div></div>
<div><div style="font:800 34px 'Bricolage Grotesque'">0 F</div><div style="color:var(--mut)">pour chercher</div></div></div></div></div></header>
<main class="wrap" style="padding:48px 20px;display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">
${[
  ['Cherche à la voix', 'Dis « chambre-salon à Adidogomé, moins de 40 000 » : Afé remplit les filtres pour toi.'],
  ['Annonces à jour', 'Le propriétaire reconfirme son bien toutes les 2 semaines, sinon l’annonce disparaît.'],
  ['Visite de vérification', 'Un agent Afé passe sur place et photographie le bien avant le badge « Visité ».'],
  ['Alertes WhatsApp', 'Enregistre ta recherche : on te prévient dès qu’un bien correspondant arrive.'],
]
  .map(([t, d]) => `<div class="card"><h2 style="font-size:20px;margin-bottom:6px">${t}</h2><p style="color:var(--mut);line-height:1.5;margin:0">${d}</p></div>`)
  .join('')}
</main><footer class="wrap" style="padding:24px 20px 40px;color:var(--mut);font-size:13px">© ${new Date().getFullYear()} Afé · aƒé veut dire « maison » en éwé.</footer>`,
    })
  );
});

// Fiche partageable d'un bien (lien envoyé dans les alertes WhatsApp)
r.get('/b/:id', async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return next();
  const out = await loadDetail(id, { includePrivate: false });
  if (!out || out.row.status !== 'published') {
    return res.status(404).type('html').send(page({ title: 'Annonce indisponible · Afé', body: `<main class="wrap" style="padding:80px 20px;text-align:center"><h1>Ce bien n'est plus disponible</h1><p style="color:var(--mut)">Il a peut-être déjà été loué ou vendu.</p><a class="btn btn-g" href="/">Voir Afé</a></main>` }));
  }
  const p = out.detail;
  const s = await getSettings();
  const img = (m) => (m.url.startsWith('http') ? m.url : `${config.publicUrl}${m.url}`);
  const photos = p.media.filter((m) => m.kind === 'image');
  const feats = [p.bedrooms && `${p.bedrooms} chambre${p.bedrooms > 1 ? 's' : ''}`, p.livingRooms && `${p.livingRooms} salon`, p.bathrooms && `${p.bathrooms} douche${p.bathrooms > 1 ? 's' : ''}`, p.garages && `${p.garages} garage`, p.hasYard && 'cour', p.surfaceM2 && `${p.surfaceM2} m²`].filter(Boolean);
  const price = `${fm(p.price)} FCFA${p.objective === 'rent' ? ' / mois' : ''}`;
  const wa = String(s.teamWhatsapp).replace(/\D/g, '');
  res.type('html').send(
    page({
      title: `${p.title} · ${price} · Afé`,
      description: `${p.typeLabel} · ${p.zone?.name || ''} · ${feats.join(', ')}`,
      image: photos[0] ? img(photos[0]) : '',
      body: `<header style="background:var(--g)"><div class="wrap" style="padding:14px 20px"><a href="/"><img src="/brand/afe-logo-horizontal-white.svg" alt="Afé" height="28"></a></div></header>
<main class="wrap" style="padding:20px 20px 60px;max-width:760px">
<div style="display:grid;grid-auto-flow:column;grid-auto-columns:88%;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;border-radius:20px">
${photos.map((m) => `<img src="${esc(img(m))}" alt="" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:20px;scroll-snap-align:start">`).join('')}</div>
${p.isDemo ? '<p class="chip" style="background:#FCEFD3;color:#8A5A00;margin-top:14px">Annonce exemple</p>' : ''}
<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:14px"><span class="chip">✓ Vérifié par Afé</span>${p.fieldVerified ? '<span class="chip">Visité sur place</span>' : ''}<span class="chip" style="background:#fff;color:var(--ink)">${esc(p.ref)}</span></div>
<h1 style="font-size:30px;margin:12px 0 4px">${esc(p.title)}</h1><p style="color:var(--mut);margin:0">${esc(p.typeLabel)} · ${esc(p.zone?.name)} · ${esc(p.zone?.city?.replace(/^.*·\s*/, ''))}</p>
<p style="font:800 28px 'Bricolage Grotesque';color:var(--g);margin:14px 0">${price}</p>
${p.objective === 'rent' && p.depositMonths != null ? `<div class="card" style="margin-bottom:14px">Caution ${p.depositMonths} mois (${fm(p.depositAmount)} F) · Avance ${p.advanceMonths ?? 0} mois${p.depositCompliant ? ' · <b style="color:var(--g)">conforme à la loi</b>' : ''}</div>` : ''}
<div class="card"><b>${esc(feats.join(' · '))}</b><p style="line-height:1.6;color:#33403A;white-space:pre-line">${esc(p.description)}</p></div>
<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px"><a class="btn btn-g" href="afe://property/${p.id}">Ouvrir dans l'app Afé</a>
<a class="btn btn-w" href="https://wa.me/${wa}?text=${encodeURIComponent(`Bonjour Afé, je suis intéressé(e) par ${p.ref} « ${p.title} ».`)}">Demander sur WhatsApp</a></div>
</main>`,
    })
  );
});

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
r.use((_req, res) => res.status(404).type('html').send(page({ title: 'Page introuvable · Afé', body: '<main class="wrap" style="padding:80px 20px;text-align:center"><h1>Page introuvable</h1><a class="btn btn-g" href="/" style="margin-top:16px">Accueil Afé</a></main>' })));

export default r;
