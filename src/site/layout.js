// Gabarit commun du site public : <head>, en-tête, menu mobile, pied de page
import { config } from '../config.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fm = (v) => Number(v || 0).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');
export const waLink = (phone, text = '') => `https://wa.me/${String(phone).replace(/\D/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
export const ASSET_V = '6';

export const ICON = {
  whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.2z"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 21v-7.5H16l.4-3h-2.9V8.6c0-.9.2-1.5 1.5-1.5h1.6V4.4a21 21 0 0 0-2.3-.1c-2.3 0-3.8 1.4-3.8 3.9v2.3H8v3h2.5V21z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
  tiktok: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 3a4.6 4.6 0 0 0 4 4v3.2a7.8 7.8 0 0 1-4-1.2v6.2A5.8 5.8 0 1 1 10.8 9.4v3.3a2.6 2.6 0 1 0 2.6 2.5V3z"/></svg>',
  linkedin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4.5 3.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM3 9h3v12H3zm6 0h2.9v1.7c.4-.8 1.4-1.9 3.3-1.9 3.5 0 4.1 2.3 4.1 5.3V21h-3v-6c0-1.4 0-3.2-2-3.2s-2.3 1.5-2.3 3.1V21H9z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.3L5.3 21H2.2l7.3-8.3L2 3h6.3l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z"/></svg>',
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.8 15.1V8.9L15.6 12z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg>',
  mic: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v14M6 12l6 6 6-6"/></svg>',
  android: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.6 9.5 19.4 6.4a.4.4 0 0 0-.7-.4l-1.8 3.1a11 11 0 0 0-9.8 0L5.3 6a.4.4 0 0 0-.7.4l1.8 3.1A10 10 0 0 0 1.5 17h21a10 10 0 0 0-4.9-7.5zM7 14.2a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm10 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/></svg>',
  apple: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9a4.8 4.8 0 0 0-3.8-2c-1.6-.2-3.1.9-3.9.9s-2-.9-3.4-.9a5 5 0 0 0-4.2 2.6c-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6s1.8-.8 3.4-.8 2 .8 3.4.8 2.3-1.3 3.1-2.5a11 11 0 0 0 1.4-2.9 4.5 4.5 0 0 1-2.7-4.1zM13.9 5c.7-.9 1.2-2 1.1-3.2-1 .1-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.1 1.2.1 2.3-.6 3-1.5z"/></svg>',
};

const NAV = [['/biens', 'Les biens'], ['/proprietaires', 'Propriétaires'], ['/vision', 'Notre vision'], ['/telecharger', "L'app"]];

export function layout({ title, description, image, body, settings, path = '/', light = false }) {
  const s = settings || {};
  const social = Object.entries(s.social || {}).filter(([, v]) => v);
  const team = s.teamWhatsapp || config.teamWhatsapp;
  const url = `${config.publicUrl}${path}`;
  const ogImg = image || `${config.publicUrl}/img/site/lome-route-plage-1920.webp`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}"><meta name="theme-color" content="#0E5E4A">
<meta property="og:type" content="website"><meta property="og:site_name" content="Afé"><meta property="og:locale" content="fr_TG">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(ogImg)}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.png"><link rel="apple-touch-icon" href="/brand/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Inter:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="/site/site.css?v=${ASSET_V}">
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Organization', name: 'Afé', url: config.publicUrl, logo: `${config.publicUrl}/brand/apple-touch-icon.png`, areaServed: 'TG', sameAs: social.map(([, v]) => v) }).replace(/</g, '\\u003c')}</script>
</head><body>
<header class="hdr${light ? ' light' : ''}"><div class="wrap">
  <a href="/" class="logo" aria-label="Afé, accueil"><img class="logo-light" src="/brand/afe-logo-horizontal-white.svg" alt="Afé"><img class="logo-dark" src="/brand/afe-logo-horizontal.svg" alt="Afé"></a>
  <nav aria-label="Navigation principale">${NAV.map(([h, l]) => `<a href="${h}"${path.startsWith(h) ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
  <a class="btn btn-sun btn-sm cta-d" href="/telecharger" data-mag>${ICON.android}Télécharger l'app</a>
  <button class="burger" data-menu aria-label="Ouvrir le menu"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 8h16M4 16h16"/></svg></button>
</div></header>
<div class="mnav" aria-label="Menu"><button class="x" data-menu aria-label="Fermer">✕</button>${[['/', 'Accueil'], ...NAV].map(([h, l]) => `<a href="${h}">${l}</a>`).join('')}
  <div style="margin-top:auto;display:flex;flex-direction:column;gap:10px"><a class="btn btn-sun" style="font:700 16px var(--f);opacity:1;transform:none" href="/telecharger">${ICON.android}Télécharger l'app</a>
  <a class="btn btn-wa" style="font:700 16px var(--f);opacity:1;transform:none" href="${waLink(team, 'Bonjour Afé !')}">${ICON.whatsapp}WhatsApp</a></div></div>
<main id="contenu">${body}</main>
<footer class="ftr"><div class="wrap">
  <div class="top">
    <div><img src="/brand/afe-logo-horizontal-white.svg" alt="Afé" style="height:34px;margin-bottom:18px"><p style="max-width:330px">Afé, c'est « la maison » en éwé. La plateforme togolaise de biens vérifiés : location et vente, de Lomé à Dapaong.</p>
      <div class="soc">${[['whatsapp', waLink(team, 'Bonjour Afé !')], ...social].map(([k, v]) => `<a href="${esc(v)}" target="_blank" rel="noopener" aria-label="${k}">${ICON[k] || ''}</a>`).join('')}${s.teamEmail ? `<a href="mailto:${esc(s.teamEmail)}" aria-label="Email">${ICON.mail}</a>` : ''}</div></div>
    <div><h4>Chercher</h4><a href="/biens?objective=rent">Louer</a><a href="/biens?objective=sale">Acheter</a><a href="/biens?types=terrain">Terrains</a><a href="/biens?types=boutique,bureau,entrepot">Locaux pro</a></div>
    <div><h4>Afé</h4><a href="/proprietaires">Publier mon bien</a><a href="/vision">Notre vision</a><a href="/telecharger">Application Android</a><a href="/equipe">Espace équipe</a></div>
    <div><h4>Infos</h4><a href="/#faq">Questions fréquentes</a><a href="/confidentialite">Confidentialité</a><a href="/credits">Crédits photos</a><a href="${waLink(team, 'Bonjour Afé !')}">Nous écrire</a></div>
  </div>
  <div class="big">a<span>ƒ</span>é</div>
  <div class="bot"><span>© ${new Date().getFullYear()} Afé · Lomé, Togo</span><span>Ton chez-toi, vérifié.</span></div>
</div></footer>
<div class="mbar"><a class="btn btn-sun" href="/telecharger">${ICON.android}L'app</a><a class="btn btn-ink" href="/biens">Voir les biens</a></div>
<script src="/site/site.js?v=${ASSET_V}" defer></script>
</body></html>`;
}

export function card(p) {
  const img = p.cover?.url || '';
  const feats = [p.bedrooms ? `${p.bedrooms} ch.` : null, p.bathrooms ? `${p.bathrooms} douche${p.bathrooms > 1 ? 's' : ''}` : null, p.surfaceM2 ? `${p.surfaceM2} m²` : null].filter(Boolean);
  return `<a class="card" href="/b/${p.id}" data-r>
  <div class="ph">${img ? `<img src="${esc(img)}" alt="${esc(p.title)}" loading="lazy">` : ''}
    <div class="tags"><span class="tag">✓ Vérifié</span>${p.fieldVerified ? '<span class="tag">Visité</span>' : ''}${p.featured ? '<span class="tag sun">À la une</span>' : ''}<span class="tag dark">${p.objective === 'rent' ? 'À louer' : 'À vendre'}</span></div>
    ${p.isDemo ? '<div class="tags" style="top:auto;bottom:12px"><span class="tag demo">Annonce exemple</span></div>' : ''}</div>
  <div class="bd"><div class="pr">${fm(p.price)} F${p.objective === 'rent' ? ' <small>/ mois</small>' : ''}</div>
    <h3>${esc(p.title)}</h3><div class="loc">${esc(p.typeLabel)} · ${esc(p.zone?.name || '')}${p.zone?.city ? ` · ${esc(p.zone.city.replace(/^.*·\s*/, ''))}` : ''}</div>
    <div class="ft">${feats.map((f) => `<span>${f}</span>`).join('') || '<span>Voir le détail</span>'}</div></div></a>`;
}
