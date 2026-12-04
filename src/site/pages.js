// Pages du site public afe.eledji.com
import QRCode from 'qrcode';
import { query, one } from '../lib/db.js';
import { searchProperties, loadDetail } from '../lib/properties.js';
import { getSettings } from '../lib/settings.js';
import { parseVoice } from '../lib/voice.js';
import { PROPERTY_TYPES, BUDGETS } from '../lib/constants.js';
import { config } from '../config.js';
import { layout, card, esc, fm, waLink, ICON } from './layout.js';

const IMG = (n, w = 1920) => `/img/site/${n}-${w}.webp`;
const pic = (n, alt, extra = '') => `<img src="${IMG(n, 960)}" srcset="${IMG(n, 960)} 960w, ${IMG(n, 1920)} 1920w" sizes="(max-width:900px) 100vw, 60vw" alt="${esc(alt)}" loading="lazy" ${extra}>`;
const shot = (n) => `/img/app/${n}.webp`;

async function stats() {
  return one(`SELECT count(*) FILTER (WHERE status = 'published')::int AS published,
                     count(DISTINCT zone_id) FILTER (WHERE status = 'published')::int AS zones,
                     (SELECT count(*)::int FROM zones WHERE active) AS all_zones,
                     (SELECT count(DISTINCT city)::int FROM zones WHERE active) AS cities
              FROM properties`);
}

const FAQ = [
  ['Afé, c’est payant pour chercher un logement ?', 'Non. Chercher, filtrer, enregistrer une alerte et demander une visite sont gratuits. Si tu veux passer en priorité, tu peux régler des frais de réservation par Mixx by Yas ou Moov Money.'],
  ['Comment savez-vous qu’une annonce est vraie ?', 'Avant la mise en ligne, l’équipe contrôle la pièce d’identité du propriétaire et le document du bien (titre foncier, contrat, attestation). Un agent peut ensuite passer sur place, photos géolocalisées à l’appui : le badge « Visité » apparaît alors sur l’annonce.'],
  ['Et si le bien est déjà loué ?', 'Le propriétaire doit confirmer toutes les deux semaines que son bien est libre. Sans confirmation, l’annonce est masquée. Tu peux aussi signaler « déjà loué » en un clic : l’équipe vérifie.'],
  ['Combien de mois de caution peut-on me demander ?', 'Dans le Grand Lomé, la réglementation de 2022 plafonne la caution et l’avance à 3 mois chacune. Afé affiche ces montants sur chaque annonce et signale celles qui dépassent.'],
  ['Je suis propriétaire, combien ça coûte ?', 'Publier est gratuit. Tu peux mettre ton annonce en avant (en tête des résultats) pour 3 000 FCFA les 7 jours ou 10 000 FCFA les 30 jours.'],
  ['Pourquoi télécharger l’app depuis le site et pas sur le Play Store ?', 'Afé est en phase de lancement : l’application Android est disponible ici en téléchargement direct en attendant sa publication sur Google Play. La version iPhone arrive ensuite.'],
];

// ---------- Accueil ----------
export async function home(req, res) {
  const [s, st, feat, zones] = await Promise.all([
    getSettings(),
    stats(),
    searchProperties({ limit: 6, hideStale: config.availabilityHideDays }),
    query(`SELECT z.id, z.name, z.city, count(p.id)::int AS n FROM properties p JOIN zones z ON z.id = p.zone_id
           WHERE p.status = 'published' GROUP BY z.id ORDER BY n DESC, z.sort_order LIMIT 3`),
  ]);
  const team = s.teamWhatsapp;
  const examples = ['Chambre-salon à Adidogomé, moins de 40 000', 'Appartement 2 chambres à Bè', 'Villa à Agoè, 150 000 par mois', 'Terrain à Kpalimé, 5 millions', 'Boutique à Hédzranawoé'];
  const quartiers = ['Adidogomé', 'Agoè-Nyivé', 'Bè', 'Tokoin', 'Hédzranawoé', 'Avédji', 'Kégué', 'Baguida', 'Agbalépédo', 'Nyékonakpoè', 'Djidjolé', 'Kpalimé', 'Atakpamé', 'Sokodé', 'Kara', 'Dapaong'];
  const zImgs = ['lome-toits', 'lome-toits-2', 'lome-toits-3', 'lagune-be'];
  const body = `
<section class="hero">
  <div class="bg" data-par="0.18"><img src="${IMG('lome-route-plage')}" alt="Boulevard du bord de mer à Lomé au coucher du soleil" fetchpriority="high"></div>
  <div class="wrap">
    <span class="eyebrow light">Lomé · Togo · Biens vérifiés</span>
    <h1 class="h-xl" data-split>Ton chez-toi,<br><em style="font-style:normal" class="hl">vérifié.</em></h1>
    <p class="sub">Chambres, appartements, villas, boutiques et terrains : chaque annonce est contrôlée par notre équipe. Fini les annonces fantômes et les démarcheurs.</p>
    <form class="ask" action="/biens" method="get" role="search">
      <span class="mic" aria-hidden="true">${ICON.mic}</span>
      <input name="q" aria-label="Décris ce que tu cherches" placeholder="${esc(examples[0])}" data-type='${esc(JSON.stringify(examples))}' autocomplete="off">
      <button class="btn" type="submit" data-mag>Chercher</button>
    </form>
    <div class="quick"><a href="/biens?types=chambre_salon">Chambre-salon</a><a href="/biens?types=appartement">Appartement</a><a href="/biens?types=maison">Villa</a><a href="/biens?objective=sale&types=terrain">Terrain</a><a href="/biens?types=boutique">Boutique</a></div>
    <div class="hero-foot">
      <div class="stats"><div><b data-count="${st.published}">0</b><span>biens vérifiés en ligne</span></div><div><b data-count="${st.all_zones}">0</b><span>quartiers et villes référencés</span></div><div><b>3 mois</b><span>caution maximum affichée</span></div></div>
      <div class="scroll-cue"><i></i>Découvrir</div>
    </div>
  </div>
  <a class="credit" href="/credits">Photo : Philip Nalangan, CC BY 4.0</a>
</section>

<div class="marquee" aria-hidden="true"><div class="track">${[0, 1].map(() => `<span>${quartiers.join('</span><span>')}</span>`).join('')}</div></div>

<section class="sec on-dark">
  <div class="wrap">
    <span class="eyebrow light" data-r>Pourquoi Afé</span>
    <div class="manifest" style="margin-top:24px"><p data-manifest>Chercher un logement au Togo, c’est payer des démarcheurs, visiter des maisons déjà louées et se voir réclamer un an de caution. Nous avons construit Afé pour que chaque annonce soit vraie, à jour et au prix juste.</p></div>
    <div class="pains">
      <div class="pain" data-r><b>0 F</b><span>de « frais de visite » à payer avant même de voir un bien.</span></div>
      <div class="pain" data-r data-d=".1"><b>14 jours</b><span>au plus entre deux confirmations de disponibilité par le propriétaire.</span></div>
      <div class="pain" data-r data-d=".2"><b>≤ 3 mois</b><span>de caution et d’avance, comme le prévoit la réglementation du Grand Lomé.</span></div>
    </div>
  </div>
</section>

<section class="sec" id="comment">
  <div class="wrap">
    <span class="eyebrow" data-r>Comment ça marche</span>
    <h2 class="h-l" style="margin:16px 0 0;max-width:800px" data-r>Trois gestes pour trouver, sans te déplacer pour rien.</h2>
    <div class="steps" style="margin-top:40px">
      <div>
        <div class="step on"><span class="n">1</span><h3>Dis ce que tu cherches.</h3><p>À la voix ou au clavier : « chambre-salon à Adidogomé, moins de 40 000 ». Afé comprend le type, le quartier et le budget, et remplit les filtres pour toi.</p></div>
        <div class="step"><span class="n">2</span><h3>Compare des biens vérifiés.</h3><p>Photos réelles, loyer, caution et avance affichés, badge « Visité » quand un agent est passé sur place. Pas de surprise le jour de la visite.</p></div>
        <div class="step"><span class="n">3</span><h3>Réserve ta visite.</h3><p>Une demande, et l’équipe Afé confirme la disponibilité puis organise la visite sur WhatsApp, sous 24 h.</p></div>
      </div>
      <div class="phone-sticky"><div class="phone"><div class="screen">
        <img class="on" src="${shot('recherche')}" alt="Écran de recherche de l’app Afé"><img src="${shot('fiche')}" alt="Fiche d’un bien vérifié dans l’app"><img src="${shot('reservation')}" alt="Formulaire de réservation de visite">
      </div></div></div>
    </div>
  </div>
</section>

<section class="sec" style="background:var(--sand2)">
  <div class="wrap">
    <div class="split">
      <div>
        <span class="eyebrow" data-r>Le badge Afé</span>
        <h2 class="h-l" style="margin:16px 0 20px" data-r>Vérifié, pour de vrai.</h2>
        <p class="lead" data-r>Un badge ne vaut que par ce qu’il y a derrière. Voici les quatre contrôles qu’une annonce traverse avant et après sa mise en ligne.</p>
      </div>
      <div class="photo-r" data-r="s"><img src="${IMG('maison-kegue', 960)}" alt="Maison à Kégué, Lomé" data-par="0.06" loading="lazy"></div>
    </div>
    <div class="layers">
      ${[
        ['Identité', 'Pièce d’identité du propriétaire contrôlée et rattachée à son compte (ID AF-000123).', '<path d="M4 6h16v12H4z"/><circle cx="9" cy="12" r="2"/><path d="M14 10h4M14 14h3"/>'],
        ['Document du bien', 'Titre foncier, contrat de bail ou attestation : vu par l’équipe, jamais publié.', '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>'],
        ['Visite terrain', 'Un agent Afé passe sur place et prend des photos géolocalisées. Badge « Visité ».', '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'],
        ['Toujours libre', 'Le propriétaire reconfirme toutes les 2 semaines, sinon l’annonce disparaît.', '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>'],
      ].map(([t, d, ic], i) => `<div class="layer" data-r data-d="${i * 0.08}"><span class="k">0${i + 1}</span><div class="ic"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ic}</svg></div><h3>${t}</h3><p>${d}</p></div>`).join('')}
    </div>
    <div class="law" data-r><b>3</b><div><strong>mois maximum de caution, et autant d’avance.</strong><br><span style="opacity:.75">Afé affiche le montant exact sur chaque annonce et signale celles qui dépassent le plafond du Grand Lomé.</span></div></div>
  </div>
</section>

<section class="sec">
  <div class="wrap">
    <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:20px;flex-wrap:wrap;margin-bottom:40px">
      <div><span class="eyebrow" data-r>En ce moment</span><h2 class="h-l" style="margin-top:16px" data-r>Des biens vérifiés, prêts à visiter.</h2></div>
      <a class="btn btn-line" href="/biens" data-r>Voir tous les biens ${ICON.arrow}</a>
    </div>
    <div class="cards">${feat.items.map(card).join('')}</div>
  </div>
</section>

<section class="sec" style="padding-top:0">
  <div class="wrap">
    <span class="eyebrow" data-r>Par quartier</span>
    <h2 class="h-m" style="margin:16px 0 30px" data-r>Du bord de mer aux Savanes.</h2>
    <div class="zones">
      ${zones.rows.map((z, i) => `<a class="zone${i === 0 ? ' big' : ''}" href="/biens?zoneId=${z.id}" data-r data-d="${i * 0.06}"><img src="${IMG(zImgs[i % zImgs.length], 960)}" alt="" loading="lazy"><div><h3>${esc(z.name)}</h3><span>${esc(z.city.replace(/^.*·\s*/, ''))} · ${z.n} bien${z.n > 1 ? 's' : ''}</span></div></a>`).join('')}
      <a class="zone solid" href="/biens" data-r><div><h3>${st.cities} villes</h3><span>Lomé, Kpalimé, Atakpamé, Sokodé, Kara, Dapaong…</span></div></a>
      <a class="zone sun" href="/proprietaires" data-r><div><h3>Ton quartier ?</h3><span>Publie le premier bien de ta zone →</span></div></a>
    </div>
  </div>
</section>

<section class="sec on-dark" style="overflow:hidden">
  <div class="wrap voice">
    <div>
      <span class="eyebrow light" data-r>Recherche vocale</span>
      <h2 class="h-l" style="margin:16px 0 20px" data-r>Parle. <span class="hl">Afé comprend.</span></h2>
      <p class="lead" data-r>Pas besoin de remplir dix filtres. Appuie sur le micro et dis ce que tu cherches, comme à un ami : Afé reconnaît les quartiers du Togo, les types de biens et les budgets en FCFA.</p>
    </div>
    <div data-voice-demo='${esc(JSON.stringify([
      { t: 'Chambre-salon à Adidogomé, moins de 40 000', c: ['Location', 'Chambre-salon', 'Adidogomé', 'Jusqu’à 40 000 FCFA'] },
      { t: 'Je veux acheter un terrain à Kpalimé, 5 millions', c: ['Achat', 'Terrain', 'Kpalimé', 'Jusqu’à 5 000 000 FCFA'] },
      { t: 'Appartement 3 chambres à Bè entre 100 et 150 mille', c: ['Location', 'Appartement', 'Bè (tout)', '3 chambres et +', '100 000 – 150 000 FCFA'] },
    ]))}'>
      <div class="wave" aria-hidden="true">${Array.from({ length: 28 }, (_, i) => `<i style="--h:${30 + Math.round(Math.abs(Math.sin(i * 1.7)) * 65)}%;animation-delay:${(i * 0.06).toFixed(2)}s"></i>`).join('')}</div>
      <div class="bubble">« </div>
      <div class="chips"></div>
    </div>
  </div>
</section>

<section class="sec on-green" style="overflow:hidden">
  <div class="wrap">
    <div class="split">
      <div>
        <span class="eyebrow light" data-r>Propriétaires</span>
        <h2 class="h-l" style="margin:16px 0 20px" data-r>Ton bien mérite de vrais locataires.</h2>
        <p class="lead" data-r>Publie gratuitement, reçois des demandes sérieuses de personnes identifiées, et garde la main sur tes annonces depuis l’application.</p>
        <ul class="checks" data-r><li>Publication gratuite, vérifiée sous 48 h</li><li>Un ID propriétaire et une messagerie avec l’équipe</li><li>Des demandes avec nom, téléphone et WhatsApp</li><li>Statistiques : vues, demandes, biens en ligne</li></ul>
        <div style="display:flex;gap:10px;flex-wrap:wrap" data-r><a class="btn btn-sun" href="/proprietaires#declarer" data-mag>Déclarer mon bien ${ICON.arrow}</a><a class="btn btn-ghost" href="/telecharger">Publier depuis l’app</a></div>
      </div>
      <div class="photo-r" data-r="s" style="aspect-ratio:4/5"><div class="phone" style="position:absolute;inset:auto;left:50%;top:50%;transform:translate(-50%,-50%);width:min(72%,300px)"><div class="screen"><img class="on" src="${shot('proprio')}" alt="Espace propriétaire de l’app Afé"></div></div></div>
    </div>
    <div class="prices">
      <div class="price" data-r><span class="eyebrow light">Publier</span><div class="amt">0 F</div><p>Annonce vérifiée, photos, vidéos, demandes illimitées.</p></div>
      <div class="price best" data-r data-d=".08"><span class="eyebrow" style="color:var(--g)">Mise en avant · 7 jours</span><div class="amt">${fm(s.prices.boost7)} F</div><p>En tête des résultats avec le badge « À la une ».</p></div>
      <div class="price" data-r data-d=".16"><span class="eyebrow light">Mise en avant · 30 jours</span><div class="amt">${fm(s.prices.boost30)} F</div><p>Un mois en tête, idéal pour les biens à vendre.</p></div>
    </div>
  </div>
</section>

<section class="sec on-dark" style="overflow:hidden" id="app">
  <div class="wrap app">
    <div>
      <span class="eyebrow light" data-r>Application Android</span>
      <h2 class="h-l" style="margin:16px 0 20px" data-r>Afé dans ta poche.</h2>
      <p class="lead" data-r>Recherche vocale, alertes WhatsApp quand un bien correspondant arrive, réservation de visite, et pour les propriétaires : publication et suivi des demandes.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:28px" data-r><a class="btn btn-sun" href="/telecharger/afe.apk" data-mag>${ICON.down}Télécharger l’APK</a><a class="btn btn-ghost" href="/telecharger">Comment l’installer</a></div>
      <div class="qr" data-r>${await QRCode.toString(`${config.publicUrl}/telecharger`, { type: 'svg', margin: 0, color: { dark: '#15201C', light: '#ffffff' } })}<div><b>Scanne avec ton téléphone</b><span>Le lien ouvre directement la page de téléchargement.</span></div></div>
      <div data-r style="margin-top:30px"><div style="display:flex;align-items:center;gap:8px;font-weight:700">${ICON.apple.replace('<svg', '<svg width="18" height="18"')}Sur iPhone ? La version iOS arrive.</div>
        <form class="ios" data-api="/api/leads" data-extra='{"kind":"ios"}' data-ok="C’est noté : on te prévient sur WhatsApp dès la sortie sur iPhone.">
          <input name="phone" type="tel" required placeholder="Ton numéro WhatsApp" aria-label="Numéro WhatsApp"><input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
          <button class="btn btn-ghost" type="submit">Me prévenir</button><div class="msg" style="flex-basis:100%"></div></form></div>
    </div>
    <div class="phones" aria-hidden="true">
      <div class="phone p1" data-par="0.08"><div class="screen"><img class="on" src="${shot('resultats')}" alt=""></div></div>
      <div class="phone p2" data-par="-0.06"><div class="screen"><img class="on" src="${shot('accueil')}" alt=""></div></div>
    </div>
  </div>
</section>

<section class="sec" id="faq">
  <div class="wrap">
    <span class="eyebrow" data-r>Questions fréquentes</span>
    <h2 class="h-l" style="margin:16px 0 30px" data-r>Tout ce qu’on nous demande.</h2>
    <div class="faq">${FAQ.map(([q, a]) => `<details data-r><summary>${esc(q)}<i aria-hidden="true">+</i></summary><div class="a">${esc(a)}</div></details>`).join('')}</div>
  </div>
</section>

<section class="sec" style="padding-top:0">
  <div class="wrap"><div class="final" data-r="s">
    <img src="${IMG('lome-plage-soir', 960)}" alt="" loading="lazy">
    <span class="eyebrow light">aƒé · la maison, en éwé</span>
    <h2 class="h-l" style="margin:18px 0 22px;max-width:760px">Ta prochaine maison est peut-être déjà sur Afé.</h2>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-sun" href="/biens" data-mag>Voir les biens ${ICON.arrow}</a><a class="btn btn-wa" href="${waLink(team, 'Bonjour Afé, je cherche un logement.')}">${ICON.whatsapp}Écrire sur WhatsApp</a></div>
  </div></div>
</section>`;
  res.type('html').send(layout({ title: 'Afé · Ton chez-toi, vérifié — Location et vente de biens vérifiés au Togo', description: 'Chambres, appartements, villas, boutiques et terrains vérifiés à Lomé et dans tout le Togo. Recherche vocale, caution plafonnée à 3 mois, application Android.', body, settings: s, path: '/' }));
}

// ---------- Liste des biens ----------
export async function listings(req, res) {
  const s = await getSettings();
  const q = String(req.query.q || '').slice(0, 200).trim();
  const f = {
    objective: ['rent', 'sale'].includes(req.query.objective) ? req.query.objective : undefined,
    types: req.query.types ? String(req.query.types).split(',').filter((t) => PROPERTY_TYPES.some((x) => x.id === t)) : undefined,
    zoneId: Number(req.query.zoneId) || undefined,
    minPrice: Number(req.query.min) || undefined,
    maxPrice: Number(req.query.max) || undefined,
    sort: ['recent', 'price_asc', 'price_desc'].includes(req.query.sort) ? req.query.sort : 'recent',
    page: Math.max(1, Number(req.query.page) || 1),
    limit: 12,
    hideStale: config.availabilityHideDays,
  };
  let understood = null;
  if (q) {
    const v = await parseVoice(q);
    if (v.understood.length) {
      understood = v.understood;
      f.objective = v.objective || f.objective;
      if (v.types.length) f.types = v.types;
      if (v.zoneId) f.zoneId = v.zoneId; else if (v.cities?.length) f.cities = v.cities;
      if (v.budgetMin) f.minPrice = v.budgetMin;
      if (v.budgetMax) f.maxPrice = v.budgetMax;
      if (v.minBedrooms) f.minBedrooms = v.minBedrooms;
    } else f.q = q;
  }
  const [r, zones] = await Promise.all([searchProperties(f), query('SELECT id, name, city, region FROM zones WHERE active ORDER BY sort_order, name')]);
  const link = (o) => { const u = new URLSearchParams(); const m = { q, objective: f.objective, types: f.types?.join(','), zoneId: f.zoneId, min: req.query.min, max: req.query.max, sort: f.sort, ...o }; for (const [k, v] of Object.entries(m)) if (v) u.set(k, v); return `/biens?${u}`; };
  const pages = Math.ceil(r.total / r.limit);
  const budgets = BUDGETS[f.objective || 'rent'];
  const body = `
<section class="page-hero"><div class="wrap">
  <span class="eyebrow">Biens vérifiés</span>
  <h1 class="h-l" style="margin-top:14px">${f.objective === 'sale' ? 'À vendre' : f.objective === 'rent' ? 'À louer' : 'Tous les biens'}${f.zoneId ? ` · ${esc(zones.rows.find((z) => z.id === f.zoneId)?.name || '')}` : ''}</h1>
  <form class="filters" action="/biens" method="get">
    <div class="seg"><a href="${link({ objective: 'rent', page: null, types: null })}" class="${f.objective !== 'sale' ? 'on' : ''}">Louer</a><a href="${link({ objective: 'sale', page: null, types: null })}" class="${f.objective === 'sale' ? 'on' : ''}">Acheter</a></div>
    <input type="hidden" name="objective" value="${esc(f.objective || '')}">
    <input class="grow" name="q" value="${esc(q)}" placeholder="Décris ce que tu cherches : « villa à Agoè, 150 000 »">
    <select name="types" aria-label="Type de bien"><option value="">Tous les types</option>${PROPERTY_TYPES.map((t) => `<option value="${t.id}"${f.types?.length === 1 && f.types[0] === t.id ? ' selected' : ''}>${t.label}</option>`).join('')}</select>
    <select name="zoneId" aria-label="Quartier"><option value="">Tout le Togo</option>${zones.rows.map((z) => `<option value="${z.id}"${z.id === f.zoneId ? ' selected' : ''}>${esc(z.name)} · ${esc(z.city.replace(/^.*·\s*/, ''))}</option>`).join('')}</select>
    <select name="max" aria-label="Budget maximum"><option value="">Budget</option>${budgets.filter((b) => b.max).map((b) => `<option value="${b.max}"${Number(req.query.max) === b.max ? ' selected' : ''}>Jusqu’à ${fm(b.max)} F</option>`).join('')}</select>
    <button class="btn" type="submit">Chercher</button>
  </form>
  ${understood ? `<div class="understood">Afé a compris : ${understood.map((u) => `<span>${esc(u)}</span>`).join('')}</div>` : ''}
</div></section>
<section class="sec" style="padding-top:20px"><div class="wrap">
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:22px;flex-wrap:wrap;gap:12px">
    <b style="font:800 22px var(--fd)">${r.total} bien${r.total > 1 ? 's' : ''} vérifié${r.total > 1 ? 's' : ''}</b>
    <div class="seg">${[['recent', 'Récents'], ['price_asc', 'Prix ↑'], ['price_desc', 'Prix ↓']].map(([k, l]) => `<a href="${link({ sort: k, page: null })}" class="${f.sort === k ? 'on' : ''}">${l}</a>`).join('')}</div>
  </div>
  ${r.items.length ? `<div class="cards">${r.items.map(card).join('')}</div>` : `<div class="empty"><h3 class="h-s" style="margin-bottom:10px">Aucun bien pour ces critères… pour l’instant.</h3><p style="color:var(--mut);max-width:520px;margin:0 auto 20px">Enregistre une alerte dans l’app : on te prévient sur WhatsApp dès qu’un bien vérifié correspond.</p><a class="btn" href="/telecharger">Créer une alerte dans l’app</a> <a class="btn btn-line" href="/biens">Tout voir</a></div>`}
  ${pages > 1 ? `<nav class="pager">${Array.from({ length: pages }, (_, i) => `<a href="${link({ page: i + 1 })}" class="${i + 1 === r.page ? 'on' : ''}">${i + 1}</a>`).join('')}</nav>` : ''}
</div></section>`;
  res.type('html').send(layout({ title: `${r.total} biens vérifiés ${f.objective === 'sale' ? 'à vendre' : 'à louer'} au Togo · Afé`, description: 'Location et vente de biens vérifiés à Lomé et dans tout le Togo : chambres, chambres-salons, appartements, villas, boutiques, terrains.', body, settings: s, path: '/biens', light: true }));
}

// ---------- Fiche d'un bien ----------
export async function detail(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return next();
  const [s, out] = await Promise.all([getSettings(), loadDetail(id, { includePrivate: false })]);
  if (!out || out.row.status !== 'published') {
    return res.status(404).type('html').send(layout({ title: 'Annonce indisponible · Afé', description: '', settings: s, light: true, body: `<section class="page-hero" style="min-height:70vh"><div class="wrap"><span class="eyebrow">Annonce</span><h1 class="h-l" style="margin:14px 0">Ce bien n’est plus disponible.</h1><p class="lead">Il a sans doute déjà trouvé preneur. D’autres biens vérifiés t’attendent.</p><a class="btn" style="margin-top:24px" href="/biens">Voir les biens ${ICON.arrow}</a></div></section>` }));
  }
  const p = out.detail;
  const photos = p.media.filter((m) => m.kind === 'image');
  const abs = (u) => (u.startsWith('http') ? u : `${config.publicUrl}${u}`);
  const price = `${fm(p.price)} FCFA${p.objective === 'rent' ? ' / mois' : ''}`;
  const similar = await searchProperties({ objective: p.objective, types: [p.type], limit: 4, hideStale: config.availabilityHideDays });
  const sim = similar.items.filter((x) => x.id !== p.id).slice(0, 3);
  const facts = [[p.bedrooms, 'chambre' + (p.bedrooms > 1 ? 's' : '')], [p.livingRooms, 'salon' + (p.livingRooms > 1 ? 's' : '')], [p.bathrooms, 'douche' + (p.bathrooms > 1 ? 's' : '')], [p.surfaceM2 ? `${p.surfaceM2}` : null, 'm²']].filter(([v]) => v);
  const body = `
<section class="page-hero" style="padding-bottom:20px"><div class="wrap">
  <a href="/biens" style="color:var(--mut);font-weight:600">← Tous les biens</a>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin:18px 0 12px"><span class="tag" style="background:var(--gs)">✓ Vérifié par Afé</span>${p.fieldVerified ? '<span class="tag" style="background:var(--gs)">Visité sur place</span>' : ''}<span class="tag" style="background:#fff">${esc(p.ref)}</span>${p.isDemo ? '<span class="tag demo">Annonce exemple</span>' : ''}</div>
  <h1 class="h-m" style="max-width:900px">${esc(p.title)}</h1>
  <p style="color:var(--mut);margin-top:10px;font-size:17px">${esc(p.typeLabel)} · ${esc(p.zone?.name)} · ${esc(p.zone?.city?.replace(/^.*·\s*/, ''))} · ${p.objective === 'rent' ? 'À louer' : 'À vendre'}</p>
</div></section>
<section style="padding-bottom:100px"><div class="wrap">
  <div class="gal">${photos.slice(0, 5).map((m, i) => `<a href="${esc(m.url)}" target="_blank" rel="noopener"><img src="${esc(m.url)}" alt="${esc(p.title)} — photo ${i + 1}" ${i ? 'loading="lazy"' : ''}>${i === 4 && photos.length > 5 ? `<span class="more">+${photos.length - 5} photos</span>` : ''}</a>`).join('')}</div>
  ${p.isDemo ? '<p style="color:var(--mut);font-size:13px;margin-top:8px">Annonce d’exemple pour la démonstration · photos libres de droits (Pexels).</p>' : ''}
  <div class="detail">
    <div>
      <div class="facts">${facts.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>
      <div class="verified"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg><div><b>Vérifié par Afé.</b> Propriétaire identifié, document du bien contrôlé, photos conformes.${p.fieldVerified ? ` Visité sur place le ${new Date(p.fieldVerifiedAt).toLocaleDateString('fr-FR')}.` : ''}${p.availabilityConfirmedAt ? ` Disponibilité confirmée le ${new Date(p.availabilityConfirmedAt).toLocaleDateString('fr-FR')}.` : ''}</div></div>
      <h2 class="h-s" style="margin:34px 0 12px">Description</h2>
      <p style="white-space:pre-line;color:#33403A;font-size:17px;line-height:1.7">${esc(p.description)}</p>
      <h2 class="h-s" style="margin:34px 0 12px">Conditions</h2>
      <div class="box rows">
        <div><span>${p.objective === 'rent' ? 'Loyer mensuel' : 'Prix de vente'}</span><b>${price}</b></div>
        ${p.objective === 'rent' && p.depositMonths != null ? `<div><span>Caution · ${p.depositMonths} mois</span><b>${fm(p.depositAmount)} FCFA</b></div>` : ''}
        ${p.objective === 'rent' && p.advanceMonths != null ? `<div><span>Avance · ${p.advanceMonths} mois</span><b>${fm(p.advanceAmount)} FCFA</b></div>` : ''}
        ${p.objective === 'rent' ? `<div><span>Plafond légal (Grand Lomé)</span><b style="color:${p.depositCompliant ? 'var(--g)' : 'var(--t)'}">${p.depositCompliant ? 'Respecté' : 'Dépassé'}</b></div>` : ''}
        ${p.hasYard ? '<div><span>Cour</span><b>Oui</b></div>' : ''}${p.garages ? `<div><span>Garage</span><b>${p.garages}</b></div>` : ''}
      </div>
    </div>
    <aside class="sticky">
      <div class="box">
        <div style="font:800 32px var(--fd);color:var(--g);letter-spacing:-.02em">${fm(p.price)} F${p.objective === 'rent' ? '<small style="font:500 15px var(--f);color:var(--mut)"> / mois</small>' : ''}</div>
        <p style="color:var(--mut);margin:4px 0 18px">Réserve une visite : l’équipe confirme la disponibilité et te rappelle sous 24 h.</p>
        <form data-api="/api/reservations" data-extra='{"propertyId":${p.id}}' data-ok="Demande envoyée ! L’équipe Afé te contacte sur WhatsApp sous 24 h.">
          <div class="grid2"><div class="field"><label for="ln">Nom</label><input id="ln" name="lastName" required autocomplete="family-name"></div><div class="field"><label for="fn">Prénoms</label><input id="fn" name="firstNames" required autocomplete="given-name"></div></div>
          <div class="grid2"><div class="field"><label for="ph">Téléphone</label><input id="ph" name="phone" type="tel" required placeholder="90 12 34 56" autocomplete="tel"></div><div class="field"><label for="wa">WhatsApp</label><input id="wa" name="whatsapp" type="tel" required placeholder="90 12 34 56"></div></div>
          <div class="field"><label for="rs">Où habites-tu ?</label><input id="rs" name="residence" required placeholder="Lomé · Bè Kpota"></div>
          <div class="field"><label for="ms">Message (facultatif)</label><textarea id="ms" name="message" rows="2" placeholder="Je souhaite visiter samedi matin."></textarea></div>
          <button class="btn" type="submit" style="width:100%">Réserver une visite</button>
          <div class="msg"></div>
        </form>
        <a class="btn btn-wa btn-sm" style="width:100%;margin-top:10px" href="${waLink(s.teamWhatsapp, `Bonjour Afé, je suis intéressé(e) par ${p.ref} « ${p.title} ».`)}">${ICON.whatsapp}Poser une question</a>
        <a class="btn btn-line btn-sm" style="width:100%;margin-top:10px" href="afe://property/${p.id}">Ouvrir dans l’app</a>
      </div>
    </aside>
  </div>
  ${sim.length ? `<h2 class="h-m" style="margin:80px 0 26px">Biens similaires</h2><div class="cards">${sim.map(card).join('')}</div>` : ''}
</div></section>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Residence', name: p.title, description: p.description, image: photos.map((m) => abs(m.url)), address: { '@type': 'PostalAddress', addressLocality: p.zone?.name, addressRegion: p.zone?.region, addressCountry: 'TG' } }).replace(/</g, '\\u003c')}</script>`;
  res.type('html').send(layout({ title: `${p.title} · ${price} · ${p.zone?.name || ''} · Afé`, description: `${p.typeLabel} ${p.objective === 'rent' ? 'à louer' : 'à vendre'} à ${p.zone?.name}, vérifié par Afé. ${p.description.slice(0, 120)}`, image: photos[0] ? abs(photos[0].url) : undefined, body, settings: s, path: `/b/${p.id}`, light: true }));
}

// ---------- Propriétaires ----------
export async function owners(req, res) {
  const s = await getSettings();
  const body = `
<section class="hero" style="min-height:88svh">
  <div class="bg" data-par="0.15"><img src="${IMG('lome-toits-2')}" alt="Toits et palmiers de Lomé vus d’en haut"></div>
  <div class="wrap"><span class="eyebrow light">Propriétaires & agences</span>
    <h1 class="h-xl" data-split>Louez vite.<br><em style="font-style:normal" class="hl">Louez bien.</em></h1>
    <p class="sub">Publiez gratuitement, recevez des demandes de personnes identifiées et laissez Afé filtrer les curieux. Vous gardez la main sur tout.</p>
    <div class="quick" style="margin-top:28px"><a href="#declarer" style="background:var(--s);color:var(--ink);border-color:var(--s)">Déclarer mon bien</a><a href="/telecharger">Publier depuis l’app</a></div>
  </div><a class="credit" href="/credits">Photo : Hermannkass, CC BY-SA 4.0</a>
</section>
<section class="sec"><div class="wrap">
  <span class="eyebrow" data-r>En 4 étapes</span><h2 class="h-l" style="margin:16px 0 40px" data-r>De la photo à la remise des clés.</h2>
  <div class="layers">${[
    ['Créez votre compte', 'Dans l’app : nom, numéro, pièce d’identité. Vous recevez votre ID propriétaire AF-000123.'],
    ['Publiez le bien', 'Photos, vidéo, loyer, caution, avance. Ajoutez le document du bien : il reste privé.'],
    ['Afé vérifie', 'L’équipe contrôle sous 48 h et peut passer sur place. L’annonce part en ligne avec le badge.'],
    ['Recevez des demandes', 'Nom, téléphone et WhatsApp de chaque personne intéressée. L’équipe organise les visites.'],
  ].map(([t, d], i) => `<div class="layer" data-r data-d="${i * 0.08}"><span class="k">0${i + 1}</span><h3 style="margin-top:30px">${t}</h3><p>${d}</p></div>`).join('')}</div>
</div></section>
<section class="sec on-dark"><div class="wrap">
  <span class="eyebrow light" data-r>Tarifs</span><h2 class="h-l" style="margin:16px 0 0" data-r>Gratuit pour publier.</h2>
  <div class="prices">
    <div class="price" data-r><span class="eyebrow light">Publier</span><div class="amt">0 F</div><p>Vérification, photos et vidéos, messagerie avec l’équipe, demandes illimitées.</p></div>
    <div class="price best" data-r data-d=".08"><span class="eyebrow" style="color:var(--g)">À la une · 7 jours</span><div class="amt">${fm(s.prices.boost7)} F</div><p>En tête des résultats, badge « À la une ». Paiement Mixx by Yas ou Moov Money.</p></div>
    <div class="price" data-r data-d=".16"><span class="eyebrow light">À la une · 30 jours</span><div class="amt">${fm(s.prices.boost30)} F</div><p>Un mois de visibilité maximale.</p></div>
  </div>
</div></section>
<section class="sec" id="declarer"><div class="wrap split">
  <div><span class="eyebrow" data-r>Déclarer un bien</span><h2 class="h-l" style="margin:16px 0 20px" data-r>On vous rappelle.</h2>
    <p class="lead" data-r>Pas encore l’app, ou plusieurs biens à confier ? Laissez vos coordonnées : un membre de l’équipe vous appelle pour mettre vos annonces en ligne avec vous.</p>
    <ul class="checks" data-r><li>Gratuit et sans engagement</li><li>Aide à la prise de photos</li><li>Agences : un interlocuteur dédié</li></ul></div>
  <form class="box" data-api="/api/leads" data-extra='{"kind":"owner"}' data-ok="Merci ! L’équipe Afé vous appelle très vite." data-r="s" style="padding:30px">
    <div class="grid2"><div class="field"><label for="n">Nom complet</label><input id="n" name="name" required autocomplete="name"></div><div class="field"><label for="t">Téléphone / WhatsApp</label><input id="t" name="phone" type="tel" required placeholder="90 12 34 56"></div></div>
    <div class="grid2"><div class="field"><label for="o">Objectif</label><select id="o" name="objective"><option value="rent">Mettre en location</option><option value="sale">Vendre</option></select></div><div class="field"><label for="ty">Type de bien</label><select id="ty" name="type">${PROPERTY_TYPES.map((t) => `<option value="${t.id}">${t.label}</option>`).join('')}</select></div></div>
    <div class="grid2"><div class="field"><label for="z">Quartier / ville</label><input id="z" name="zone" placeholder="Agoè, Kégué, Kpalimé…"></div><div class="field"><label for="pr">Prix souhaité (FCFA)</label><input id="pr" name="price" type="number" min="0" step="1000" placeholder="75000"></div></div>
    <div class="field"><label for="m">Précisions (facultatif)</label><textarea id="m" name="message" rows="3" placeholder="Nombre de chambres, disponibilité, plusieurs biens…"></textarea></div>
    <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    <button class="btn" type="submit" style="width:100%">Être rappelé par Afé</button><div class="msg"></div>
  </form>
</div></section>`;
  res.type('html').send(layout({ title: 'Propriétaires : publiez gratuitement votre bien · Afé', description: 'Mettez votre bien en location ou en vente sur Afé : publication gratuite, vérification, demandes de personnes identifiées.', body, settings: s, path: '/proprietaires' }));
}

// ---------- Vision ----------
export async function vision(req, res) {
  const s = await getSettings();
  const body = `
<section class="hero" style="min-height:92svh">
  <div class="bg" data-par="0.16"><img src="${IMG('lome-plage-soir')}" alt="Plage de Lomé au coucher du soleil"></div>
  <div class="wrap"><span class="eyebrow light">Notre vision</span>
    <h1 class="h-xl" data-split>Trouver un toit<br><em style="font-style:normal" class="hl">sans se faire avoir.</em></h1>
    <p class="sub">aƒé, c’est « la maison » en éwé. Nous voulons qu’au Togo, chercher un logement soit simple, honnête et sûr, pour les locataires comme pour les propriétaires.</p>
  </div><a class="credit" href="/credits">Photo : Philip Nalangan, CC BY 4.0</a>
</section>
<section class="sec on-dark"><div class="wrap">
  <span class="eyebrow light" data-r>Le constat</span>
  <div class="manifest" style="margin-top:24px"><p data-manifest>Aujourd’hui, on cherche une maison de bouche à oreille, avec des démarcheurs à payer, des annonces déjà louées et des cautions qui dépassent la loi. Le propriétaire honnête, lui, perd du temps avec des curieux. Afé remet de la confiance des deux côtés.</p></div>
</div></section>
<section class="sec"><div class="wrap">
  <span class="eyebrow" data-r>Ce qui nous guide</span><h2 class="h-l" style="margin-top:16px" data-r>Quatre engagements.</h2>
  <div class="values">${[
    ['Vrai', 'Une annonce n’apparaît sur Afé qu’après contrôle de l’identité du propriétaire et du document du bien.'],
    ['À jour', 'Un bien non reconfirmé depuis trois semaines disparaît. On ne fait pas visiter des maisons déjà occupées.'],
    ['Juste', 'Caution et avance affichées et comparées au plafond légal. Les prix anormaux sont repérés par l’équipe.'],
    ['Proche', 'Une équipe à Lomé, joignable sur WhatsApp, qui organise les visites et répond en français et en éwé.'],
  ].map(([t, d], i) => `<div data-r data-d="${i * 0.06}"><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
</div></section>
<section class="sec" style="padding-top:0"><div class="wrap">
  <span class="eyebrow" data-r>La suite</span><h2 class="h-l" style="margin-top:16px" data-r>Où nous allons.</h2>
  <div class="timeline">
    <div class="tl now" data-r><small>Aujourd’hui</small><h3>Lancement</h3><ul><li>Application Android en téléchargement direct</li><li>Biens vérifiés dans le Grand Lomé et les grandes villes</li><li>Recherche vocale en français, alertes WhatsApp</li></ul></div>
    <div class="tl" data-r data-d=".08"><small>Ensuite</small><h3>Partout</h3><ul><li>Publication sur Google Play</li><li>Version iPhone</li><li>Paiement Mixx by Yas et Moov Money activé</li></ul></div>
    <div class="tl" data-r data-d=".16"><small>Demain</small><h3>Plus loin</h3><ul><li>Recherche vocale en éwé</li><li>Agences et promoteurs partenaires</li><li>Un réseau d’agents vérificateurs dans tout le Togo</li></ul></div>
  </div>
</div></section>
<section class="sec" style="padding-top:0"><div class="wrap"><div class="final" data-r="s"><img src="${IMG('lagune-be', 960)}" alt="" loading="lazy">
  <span class="eyebrow light">Rejoindre l’aventure</span><h2 class="h-l" style="margin:18px 0 22px;max-width:760px">Propriétaire, agence, partenaire ? Parlons-en.</h2>
  <div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-wa" href="${waLink(s.teamWhatsapp, 'Bonjour Afé, je souhaite échanger avec vous.')}">${ICON.whatsapp}WhatsApp</a>${s.teamEmail ? `<a class="btn btn-ghost" href="mailto:${esc(s.teamEmail)}">${ICON.mail}Email</a>` : ''}</div>
</div></div></section>`;
  res.type('html').send(layout({ title: 'Notre vision · Afé', description: 'Afé veut rendre la recherche de logement au Togo simple, honnête et sûre : annonces vérifiées, à jour, au prix juste.', body, settings: s, path: '/vision' }));
}

// ---------- Téléchargement ----------
export async function download(req, res, apk) {
  const s = await getSettings();
  const qr = await QRCode.toString(`${config.publicUrl}/telecharger`, { type: 'svg', margin: 0, color: { dark: '#15201C', light: '#ffffff' } });
  const body = `
<section class="sec on-dark" style="padding-top:150px;overflow:hidden"><div class="wrap app">
  <div>
    <span class="eyebrow light">Application Android</span>
    <h1 class="h-l" style="margin:16px 0 20px" data-split>Installe Afé<br><em style="font-style:normal" class="hl">en une minute.</em></h1>
    <p class="lead">En attendant la publication sur Google Play, télécharge directement l’application officielle depuis ce site${apk ? ` (version ${apk.version}, ${apk.size} Mo)` : ''}.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:28px">${apk ? `<a class="btn btn-sun" href="/telecharger/afe.apk" data-mag>${ICON.down}Télécharger Afé ${apk.version}</a>` : '<span class="btn btn-ghost">Bientôt disponible</span>'}<a class="btn btn-wa" href="${waLink(s.teamWhatsapp, 'Bonjour Afé, j’ai besoin d’aide pour installer l’app.')}">${ICON.whatsapp}Besoin d’aide ?</a></div>
    <div class="qr">${qr}<div><b>Sur ordinateur ?</b><span>Scanne ce code avec ton téléphone Android pour télécharger.</span></div></div>
  </div>
  <div class="phones" aria-hidden="true"><div class="phone p1"><div class="screen"><img class="on" src="${shot('accueil')}" alt=""></div></div><div class="phone p2"><div class="screen"><img class="on" src="${shot('fiche')}" alt=""></div></div></div>
</div></section>
<section class="sec"><div class="wrap">
  <span class="eyebrow" data-r>Installation</span><h2 class="h-l" style="margin:16px 0 40px" data-r>Trois étapes.</h2>
  <div class="layers" style="grid-template-columns:repeat(3,1fr)">${[
    ['Télécharge', 'Appuie sur « Télécharger ». Le fichier Afe.apk arrive dans tes téléchargements.'],
    ['Autorise', 'À l’ouverture, Android demande d’autoriser l’installation depuis ton navigateur : accepte pour cette fois.'],
    ['Installe', 'Appuie sur « Installer », puis ouvre Afé. C’est prêt : cherche, enregistre tes alertes, réserve.'],
  ].map(([t, d], i) => `<div class="layer" data-r data-d="${i * 0.08}"><span class="k">0${i + 1}</span><h3 style="margin-top:30px">${t}</h3><p>${d}</p></div>`).join('')}</div>
  <p style="color:var(--mut);margin-top:24px;max-width:760px">Le fichier est l’application officielle d’Afé, servie depuis notre propre site. Ne l’installe pas si tu l’as reçu d’une autre source.</p>
</div></section>
<section class="sec on-green"><div class="wrap split">
  <div><span class="eyebrow light">iPhone</span><h2 class="h-l" style="margin:16px 0 20px">La version iOS arrive.</h2><p class="lead">Laisse ton numéro WhatsApp : on te prévient le jour de la sortie.</p></div>
  <form class="ios" data-api="/api/leads" data-extra='{"kind":"ios"}' data-ok="C’est noté ! On te prévient sur WhatsApp."><input name="phone" type="tel" required placeholder="Ton numéro WhatsApp" aria-label="Numéro WhatsApp"><input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><button class="btn btn-sun" type="submit">Me prévenir</button><div class="msg" style="flex-basis:100%"></div></form>
</div></section>`;
  res.type('html').send(layout({ title: 'Télécharger l’application Afé pour Android', description: 'Télécharge l’application officielle Afé : biens vérifiés au Togo, recherche vocale, alertes WhatsApp.', body, settings: s, path: '/telecharger' }));
}

// ---------- Confidentialité ----------
export async function privacy(req, res) {
  const s = await getSettings();
  const body = `<section class="page-hero"><div class="wrap prose"><span class="eyebrow">Confidentialité</span><h1 class="h-l" style="margin:14px 0 24px">Tes données sur Afé.</h1>
<p>Mise à jour : ${new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}. Cette page explique quelles données Afé collecte dans son application et sur ce site, pourquoi, et comment exercer tes droits.</p>
<h2>Ce que nous collectons</h2>
<ul><li><b>Recherche</b> : ton numéro WhatsApp et les critères de chaque recherche (type, quartier, budget), pour comprendre la demande et te recontacter si un bien correspond.</li>
<li><b>Réservation</b> : nom, prénoms, téléphone, WhatsApp, lieu de résidence, email facultatif et message.</li>
<li><b>Propriétaires</b> : identité, numéro de pièce d’identité, coordonnées, photos et vidéos des biens, documents justificatifs. Les documents justificatifs ne sont jamais publiés : seule l’équipe Afé y a accès.</li>
<li><b>Recherche vocale</b> : le micro n’est utilisé que lorsque tu appuies sur le bouton. La transcription est faite par le service de reconnaissance vocale de ton téléphone ; seule la phrase écrite est envoyée à Afé pour être transformée en filtres.</li>
<li><b>Paiements</b> : gérés par FedaPay. Afé ne voit ni ne conserve ton code Mobile Money.</li></ul>
<h2>Pourquoi</h2><p>Pour vérifier les annonces, mettre en relation chercheurs et propriétaires, organiser les visites, prévenir les fraudes et améliorer le service. Afé ne vend pas tes données.</p>
<h2>Combien de temps</h2><p>Tant que ton compte ou ta demande est actif, puis au plus 3 ans après le dernier échange, sauf obligation légale contraire.</p>
<h2>Tes droits</h2><p>Tu peux demander l’accès, la correction ou la suppression de tes données à tout moment${s.teamEmail ? ` par email (${esc(s.teamEmail)})` : ''} ou sur WhatsApp au ${esc(s.teamWhatsapp)}.</p>
</div></section>`;
  res.type('html').send(layout({ title: 'Politique de confidentialité · Afé', description: 'Données collectées par Afé et tes droits.', body, settings: s, path: '/confidentialite', light: true }));
}

export const CREDITS = [
  ['Boulevard du bord de mer, Lomé', 'Philip Nalangan', 'CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:Lome_Togo_Beach_Road.jpg'],
  ['Plage de Lomé', 'Philip Nalangan', 'CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:Lome_Beach_Togo_1.jpg'],
  ['Photos de Lomé 2, 3 et 4', 'Hermannkass', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Photos_de_Lom%C3%A9_3.jpg'],
  ['Lagune de Bè à Lomé', 'Essowoe', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Lagune_de_B%C3%A8_%C3%A0_Lom%C3%A9_(Togo).jpg'],
  ['Maison à Kégué, Lomé', 'Essowoe', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Photo_de_Maison_%C3%A0_K%C3%A9gu%C3%A9_(Lom%C3%A9).jpg'],
];
export async function credits(req, res) {
  const s = await getSettings();
  const body = `<section class="page-hero"><div class="wrap prose"><span class="eyebrow">Crédits</span><h1 class="h-l" style="margin:14px 0 24px">Crédits photos.</h1>
<p>Les photos de Lomé proviennent de Wikimedia Commons et sont réutilisées selon leur licence (redimensionnées). Les photos d’intérieur des annonces d’exemple proviennent de Pexels (licence Pexels).</p>
<ul>${CREDITS.map(([t, a, l, u]) => `<li><a href="${u}" target="_blank" rel="noopener" style="text-decoration:underline">${esc(t)}</a> — ${esc(a)}, ${l}</li>`).join('')}</ul></div></section>`;
  res.type('html').send(layout({ title: 'Crédits photos · Afé', description: 'Crédits des photos utilisées sur le site Afé.', body, settings: s, path: '/credits', light: true }));
}

export async function notFound(req, res) {
  const s = await getSettings();
  res.status(404).type('html').send(layout({ title: 'Page introuvable · Afé', description: '', settings: s, light: true, body: `<section class="page-hero" style="min-height:70vh"><div class="wrap"><span class="eyebrow">Erreur 404</span><h1 class="h-l" style="margin:14px 0">Cette page n’a pas de toit.</h1><p class="lead">Elle n’existe pas ou plus. Mais des biens vérifiés, oui.</p><div style="display:flex;gap:10px;margin-top:24px;flex-wrap:wrap"><a class="btn" href="/biens">Voir les biens</a><a class="btn btn-line" href="/">Accueil</a></div></div></section>` }));
}
