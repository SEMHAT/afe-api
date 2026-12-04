// Comprend une phrase dite ou tapée (« chambre salon à Adidogomé moins de 40 000 ») et la transforme en filtres
import { query } from './db.js';

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const TYPE_WORDS = [
  ['chambre_salon', /\bchambres? (et )?salons?\b|\bchambre salon\b|\bun chambre salon\b/],
  ['appartement', /\bappart(ement)?s?\b|\bstudio\b|\bf[2-5]\b|\b\d pieces?\b/],
  ['maison', /\bmaisons?\b|\bvillas?\b|\bduplex\b/],
  ['boutique', /\bboutiques?\b|\bmagasins? de vente\b|\blocal commercial\b/],
  ['bureau', /\bbureaux?\b/],
  ['entrepot', /\bentrepots?\b|\bhangars?\b|\bmagasins? de stockage\b|\bdepots?\b/],
  ['terrain', /\bterrains?\b|\bparcelles?\b|\blots?\b|\bdemi lot\b/],
  ['chambre', /\bchambres?\b|\bentree couchee\b/],
];

const UNITS = { zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, cent: 100, cents: 100 };

// « quarante mille », « 40 000 », « 40k », « 1,5 million », « 25 millions »
function parseAmounts(t) {
  let s = t
    .replace(/(\d)[ .](?=\d{3}\b)/g, '$1')
    .replace(/(\d),(\d)/g, '$1.$2');
  // nombres écrits en lettres simples : « quarante mille » → 40 mille
  s = s.replace(/\b((?:(?:zero|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cents?|et)\s?)+)\b/g, (m) => {
    let total = 0, cur = 0;
    let prev = null;
    for (const w of m.trim().split(/\s+/)) {
      if (w === 'et') continue;
      const v = UNITS[w];
      if (v === 100) cur = (cur || 1) * 100;
      else if (v === 20 && prev && UNITS[prev] < 10) cur = cur - UNITS[prev] + UNITS[prev] * 20; // quatre-vingt
      else cur += v;
      prev = w;
    }
    total += cur;
    return total ? String(total) + ' ' : m;
  });
  const out = [];
  const re = /(\d+(?:\.\d+)?)\s*(millions?|million|m\b|mille|k\b|000)?/g;
  let m;
  while ((m = re.exec(s))) {
    let v = parseFloat(m[1]);
    const u = m[2] || '';
    if (/^m(illions?)?$/.test(u)) v *= 1_000_000;
    else if (u === 'mille' || u === 'k') v *= 1000;
    out.push({ value: Math.round(v), index: m.index, raw: m[0], hasUnit: !!u });
  }
  return { s, out };
}

let zoneCache = null;
async function zones() {
  if (!zoneCache) {
    const { rows } = await query('SELECT id, name, city FROM zones WHERE active ORDER BY sort_order');
    zoneCache = rows.map((z) => ({ ...z, n: norm(z.name), c: norm(z.city.replace(/^.*·\s*/, '')) }));
    // Alias de ville : « agoe » → Agoè-Nyivé, « be » → Bè-Est, Bè-Centre, Bè-Ouest
    const alias = {};
    for (const z of zoneCache) {
      for (const k of new Set([z.c, z.c.split(' ')[0]])) {
        if (k.length < 2) continue;
        (alias[k] ||= new Set()).add(z.city);
      }
    }
    zoneCache.alias = Object.entries(alias).map(([k, v]) => ({ k, cities: [...v] }));
    setTimeout(() => (zoneCache = null), 10 * 60 * 1000).unref?.();
  }
  return zoneCache;
}

export async function parseVoice(text) {
  const t = norm(text);
  const out = { text, objective: null, types: [], zoneId: null, zoneLabel: null, city: null, cities: null, budgetMin: null, budgetMax: null, minBedrooms: null, understood: [] };

  if (/\b(acheter|achat|achete|a vendre|en vente|acquerir)\b/.test(t)) out.objective = 'sale';
  else if (/\b(louer|location|loyer|a louer|par mois|mensuel)\b/.test(t)) out.objective = 'rent';

  // « 3 chambres » décrit la taille, pas le type « chambre »
  let rest = t.replace(/\b(\d|deux|trois|quatre|cinq|six)\s+chambres\b/g, ' ');
  for (const [id, re] of TYPE_WORDS) {
    if (re.test(rest)) {
      out.types.push(id);
      rest = rest.replace(re, ' ');
    }
  }
  if (out.types.includes('terrain') && !out.objective) out.objective = 'sale';

  // Quartier ou ville : le nom le plus long trouvé dans la phrase gagne
  const zs = await zones();
  let best = null;
  for (const z of zs) {
    if (z.n.length >= 2 && new RegExp(`\\b${z.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(t) && (!best || z.n.length > best.len)) best = { z, len: z.n.length, kind: 'zone' };
  }
  // Une ville entière l'emporte sur un quartier homonyme plus court (« Kara », « Bè »)
  let city = null;
  for (const a of zs.alias) {
    if (new RegExp(`\\b${a.k}\\b`).test(t) && (!city || a.k.length > city.k.length)) city = a;
  }
  if (best && (!city || best.len > city.k.length)) {
    out.zoneId = best.z.id;
    out.zoneLabel = best.z.name;
  } else if (city) {
    out.cities = city.cities;
    out.city = city.cities.length === 1 ? city.cities[0] : null;
    out.zoneLabel = city.cities.length === 1 ? city.cities[0].replace(/^.*·\s*/, '') : city.cities[0].replace(/^.*·\s*/, '').split(/[- ]/)[0] + ' (tout)';
  }

  // Nombre de chambres : « 3 chambres », « trois chambres »
  const { s, out: nums } = parseAmounts(t);
  const bed = s.match(/\b(\d)\s*chambres?\b/);
  if (bed && Number(bed[1]) > 1) out.minBedrooms = Number(bed[1]);

  const money = nums.filter((n) => n.value >= 1000 || n.hasUnit).map((n) => n.value).filter((v) => v >= 1000);
  const between = s.match(/entre\s+[\d.]+\s*\S*\s+et\s+/);
  if (between && money.length >= 2) {
    out.budgetMin = Math.min(money[0], money[1]);
    out.budgetMax = Math.max(money[0], money[1]);
  } else if (money.length) {
    const v = money[0];
    if (/\b(plus de|au moins|minimum|a partir de)\b/.test(s.replace(/pas plus de/g, ''))) out.budgetMin = v;
    else out.budgetMax = v; // « moins de », « max », « pas plus de », ou un budget simple
  }
  if (!out.objective && out.budgetMax && out.budgetMax <= 1_000_000) out.objective = 'rent';
  if (!out.objective && out.budgetMax && out.budgetMax >= 5_000_000) out.objective = 'sale';

  const fm = (v) => v.toLocaleString('fr-FR').replace(/ /g, ' ');
  if (out.objective) out.understood.push(out.objective === 'rent' ? 'Location' : 'Achat');
  if (out.types.length) out.understood.push(...out.types.map((x) => ({ chambre: 'Chambre', chambre_salon: 'Chambre-salon', appartement: 'Appartement', maison: 'Maison / villa', boutique: 'Boutique', bureau: 'Bureau', entrepot: 'Entrepôt', terrain: 'Terrain' })[x]));
  if (out.zoneLabel) out.understood.push(out.zoneLabel);
  if (out.minBedrooms) out.understood.push(`${out.minBedrooms} chambres et +`);
  if (out.budgetMin && out.budgetMax) out.understood.push(`${fm(out.budgetMin)} – ${fm(out.budgetMax)} FCFA`);
  else if (out.budgetMax) out.understood.push(`Jusqu'à ${fm(out.budgetMax)} FCFA`);
  else if (out.budgetMin) out.understood.push(`À partir de ${fm(out.budgetMin)} FCFA`);
  return out;
}
