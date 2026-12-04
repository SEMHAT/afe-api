// Données de démonstration : annonces d'exemple (marquées is_demo) avec de vraies photos libres de droits (Pexels).
// Les prix suivent les niveaux observés à Lomé (voir docs/01-dossier-projet.md).
// Tout ce qui est créé ici peut être supprimé d'un coup : DELETE /api/admin/demo.
import bcrypt from 'bcryptjs';
import { query, one, pool, migrate } from '../lib/db.js';
import { seedZones } from './zones.js';
import { ownerCode, propertyRef } from '../lib/format.js';

const px = (id) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1200`;

const OWNERS = [
  { last: 'Adjovi', first: 'Afi Mawuena', phone: '+22891234567', residence: 'Lomé · Hédzranawoé' },
  { last: 'Kpodar', first: 'Komlan Edem', phone: '+22890112233', residence: 'Lomé · Adidogomé' },
  { last: 'Bawa', first: 'Rachida', phone: '+22899887766', residence: 'Kara' },
];

// [owner, objective, type, zoneName, title, price, deposit, advance, beds, baths, garages, living, yard, surface, photos[], description, status, daysAgo]
const PROPS = [
  [0, 'rent', 'maison', 'Légbassito', 'Villa 3 chambres avec cour', 85000, 3, 3, 3, 2, 1, 1, true, 300,
    [[2102587, 'Façade'], [1643383, 'Salon'], [271624, 'Chambre 1'], [6782469, 'Chambre 2'], [2062426, 'Cuisine'], [7166568, 'Douche']],
    'Villa basse dans une rue calme, à 300 m du goudron. Cuisine interne, carrelage neuf, eau courante et compteur électrique individuel.', 'published', 2],
  [1, 'rent', 'chambre_salon', 'Adidogomé', 'Appartement chambre-salon autonome', 60000, 3, 3, 1, 1, 0, 1, false, 45,
    [[1571468, 'Salon'], [6782479, 'Chambre'], [2724749, 'Cuisine'], [7166568, 'Douche']],
    'Chambre-salon au premier étage, douche et cuisine internes, compteur individuel. Quartier animé, proche du marché d’Adidogomé.', 'published', 4],
  [0, 'rent', 'maison', 'Agoè Logopé', 'Maison 2 chambres salon', 75000, 3, 2, 2, 1, 1, 1, true, 250,
    [[1974596, 'Façade'], [1457842, 'Salon'], [6588581, 'Chambre'], [1080721, 'Cuisine']],
    'Maison indépendante avec portail et parking pour une voiture. Deux chambres, un salon, une douche interne.', 'published', 6],
  [1, 'rent', 'chambre', 'Avédji', 'Chambre autonome avec douche interne', 25000, 3, 2, 1, 1, 0, 0, false, 18,
    [[7587772, 'Chambre'], [7166568, 'Douche']],
    'Chambre propre dans une cour commune calme, douche interne. Idéale pour étudiant ou jeune actif.', 'published', 1],
  [2, 'rent', 'appartement', 'Tokoin Casablanca', 'Appartement 2 chambres meublé', 180000, 3, 3, 2, 2, 1, 1, false, 90,
    [[2119714, 'Immeuble'], [1571459, 'Salon'], [3209045, 'Séjour'], [6782469, 'Chambre 1'], [2724749, 'Cuisine']],
    'Appartement meublé et climatisé au deuxième étage, gardiennage 24 h/24, groupe électrogène.', 'published', 3],
  [1, 'rent', 'boutique', 'Adidogomé', 'Boutique sur le goudron', 50000, 3, 3, 0, 0, 0, 0, false, 30,
    [[2079438, 'Intérieur']],
    'Boutique de 30 m² en bordure du goudron, rideau métallique, toilettes. Fort passage.', 'pending', 0],
  [2, 'rent', 'bureau', 'Tokoin Wuiti', 'Plateau de bureaux 120 m²', 350000, 3, 3, 0, 2, 3, 0, false, 120,
    [[1170412, 'Plateau'], [6585601, 'Accueil']],
    'Bureaux climatisés, fibre optique disponible, trois places de parking. Proche du boulevard.', 'published', 9],
  [2, 'rent', 'entrepot', 'Kpogan', 'Entrepôt de 600 m² accessible aux camions', 900000, 3, 3, 0, 1, 0, 0, true, 600,
    [[236705, 'Intérieur'], [4487447, 'Quai']],
    'Entrepôt avec quai de chargement, accès poids lourds, gardiennage. À 15 minutes du port.', 'published', 12],
  [0, 'sale', 'maison', 'Sanguéra (Zanguéra)', 'Villa R+1 récente sur 1/2 lot', 45000000, null, null, 4, 3, 1, 1, true, 300,
    [[1115804, 'Façade'], [2251247, 'Salon'], [271624, 'Chambre'], [2635038, 'Cuisine']],
    'Villa récente jamais habitée, 4 chambres dont une suite, titre foncier. Quartier en plein développement.', 'published', 5],
  [1, 'sale', 'terrain', 'Agoè Sogbossito', 'Terrain de 600 m² clôturé', 25000000, null, null, 0, 0, 0, 0, false, 600,
    [[20074182, 'Vue du lot'], [12216941, 'Environnement']],
    'Un lot clôturé, sec et plat, à 200 m de la voie pavée. Titre foncier disponible.', 'published', 8],
  [2, 'sale', 'maison', 'Avépozo', 'Villa avec piscine près de la plage', 160000000, null, null, 5, 4, 2, 2, true, 700,
    [[323780, 'Façade'], [2587054, 'Jardin'], [1571468, 'Salon'], [6957089, 'Escalier']],
    'Grande villa moderne à 5 minutes de la plage d’Avépozo, piscine, jardin arboré, logement du gardien.', 'published', 11],
  [0, 'rent', 'maison', 'Bè Kpota', 'Villa 4 chambres avec jardin', 400000, 3, 3, 4, 3, 2, 1, true, 500,
    [[1475938, 'Façade'], [2121121, 'Intérieur'], [6782479, 'Chambre'], [2062426, 'Cuisine']],
    'Villa familiale avec jardin et deux garages, quartier résidentiel calme de Bè Kpota.', 'published', 7],
  [2, 'rent', 'chambre_salon', 'Kara', 'Chambre-salon au centre de Kara', 35000, 2, 2, 1, 1, 0, 1, false, 40,
    [[1643383, 'Salon'], [7587772, 'Chambre']],
    'Chambre-salon propre et sécurisée, au centre-ville, proche du grand marché de Kara.', 'published', 10],
];

const DAY = 86400000;

// Générateur pseudo-aléatoire déterministe (mêmes données à chaque lancement)
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

// Petit document de preuve d'exemple (PNG simple) pour l'écran de validation admin
function sampleProofPng() {
  // PNG 1x1 gris : remplacé dans l'app par une icône de document
  return Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN89+7dfwAJbAPa0VpZ6QAAAABJRU5ErkJggg==', 'base64');
}

export async function seedDemo() {
  const zones = Object.fromEntries((await query('SELECT id, name FROM zones')).rows.map((z) => [z.name, z.id]));
  const hash = await bcrypt.hash('afe2026', 10);
  const ownerIds = [];
  for (const o of OWNERS) {
    const row = await one(
      `INSERT INTO owners(last_name, first_names, id_number, phone, whatsapp, residence, password_hash, is_demo, created_at)
       VALUES ($1,$2,'EXEMPLE',$3,$3,$4,$5,true, now() - interval '20 days')
       ON CONFLICT (phone) DO UPDATE SET is_demo = true RETURNING id`,
      [o.last, o.first, o.phone, o.residence, hash]
    );
    await query('UPDATE owners SET code = $2 WHERE id = $1', [row.id, ownerCode(row.id)]);
    ownerIds.push(row.id);
  }

  const propIds = [];
  for (const p of PROPS) {
    const [oi, objective, type, zone, title, price, dep, adv, beds, baths, gar, liv, yard, surf, photos, desc, status, daysAgo] = p;
    const when = new Date(Date.now() - daysAgo * DAY);
    const row = await one(
      `INSERT INTO properties(owner_id, objective, type, zone_id, title, price, deposit_months, advance_months, bedrooms, bathrooms,
         garages, living_rooms, has_yard, surface_m2, description, status, is_demo, verified_at, published_at, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,true,$17,$17,$18,$18) RETURNING id`,
      [ownerIds[oi], objective, type, zones[zone], title, price, dep, adv, beds, baths, gar, liv, yard, surf, desc, status,
        status === 'published' ? when : null, new Date(when.getTime() - DAY)]
    );
    await query('UPDATE properties SET ref = $2 WHERE id = $1', [row.id, propertyRef(row.id)]);
    let pos = 0;
    for (const [pid, label] of photos) {
      await query(
        `INSERT INTO media(property_id, owner_id, kind, label, mime, url, credit, position) VALUES ($1,$2,'image',$3,'image/jpeg',$4,'Photo Pexels (exemple)',$5)`,
        [row.id, ownerIds[oi], label, px(pid), pos++]
      );
    }
    const png = sampleProofPng();
    await query(
      `INSERT INTO media(property_id, owner_id, kind, label, mime, size_bytes, data, is_private) VALUES ($1,$2,'proof','Titre foncier (exemple)','image/png',$3,$4,true)`,
      [row.id, ownerIds[oi], png.length, png]
    );
    await query(
      `INSERT INTO media(property_id, owner_id, kind, label, mime, size_bytes, data, is_private) VALUES ($1,$2,'proof','Pièce d’identité (exemple)','image/png',$3,$4,true)`,
      [row.id, ownerIds[oi], png.length, png]
    );
    propIds.push({ id: row.id, title, status, type, objective, zone: zones[zone], price, owner: ownerIds[oi] });
  }

  // Messages d'exemple avec l'équipe
  const boutique = propIds.find((p) => p.type === 'boutique');
  const msgs = [
    [0, 'admin', `Bienvenue sur Afé, Afi ! Ton ID propriétaire est ${ownerCode(ownerIds[0])}.`, 3],
    [1, 'admin', 'Merci pour la boutique d’Adidogomé. La photo du document de propriété est floue : peux-tu en envoyer une plus nette ?', 1.2],
    [1, 'owner', 'D’accord, je la reprends ce soir à la lumière du jour.', 1.1],
    [1, 'owner', 'Voilà, le document est ajouté à l’annonce.', 0.1],
  ];
  for (const [oi, sender, body, d] of msgs) {
    await query(`INSERT INTO messages(owner_id, sender, body, property_id, created_at, read_at) VALUES ($1,$2,$3,$4,$5,$6)`, [
      ownerIds[oi],
      sender,
      body,
      oi === 1 ? boutique.id : null,
      new Date(Date.now() - d * DAY),
      sender === 'admin' ? new Date() : null,
    ]);
  }

  // Réservations, recherches et visites d'exemple pour l'analyse (marquées is_demo)
  const rand = rng(42);
  const names = [['Amegah', 'Kossi Elom'], ['Dossou', 'Ama'], ['Agbeko', 'Yao'], ['Tchalla', 'Essowè'], ['Mensah', 'Akossiwa'], ['Lawson', 'Komi']];
  const published = propIds.filter((p) => p.status === 'published');
  for (let i = 0; i < 9; i++) {
    const p = published[i % published.length];
    const [ln, fn] = names[i % names.length];
    const tel = `+2289${String(Math.floor(rand() * 9e6) + 1e6)}`;
    await query(
      `INSERT INTO reservations(property_id, last_name, first_names, phone, whatsapp, residence, message, status, is_demo, created_at)
       VALUES ($1,$2,$3,$4,$4,'Lomé',$5,$6,true,$7)`,
      [p.id, ln, fn, tel, 'Je souhaite visiter ce bien cette semaine.', i < 4 ? 'new' : i < 6 ? 'in_progress' : 'done', new Date(Date.now() - (i * 2.5 + 0.2) * DAY)]
    );
  }

  const zoneRows = (await query(`SELECT id, city FROM zones WHERE region = 'Grand Lomé'`)).rows;
  const typeWeights = [['chambre_salon', 34], ['chambre', 27], ['maison', 19], ['appartement', 12], ['boutique', 5], ['terrain', 3]];
  const pickType = () => {
    let r = rand() * 100;
    for (const [t, w] of typeWeights) if ((r -= w) <= 0) return t;
    return 'chambre';
  };
  const rentBudgets = [[10000, 30000], [30000, 60000], [60000, 100000], [100000, 200000], [200000, null]];
  for (let i = 0; i < 240; i++) {
    const t = pickType();
    const z = zoneRows[Math.floor(Math.pow(rand(), 1.6) * zoneRows.length)];
    const b = rentBudgets[Math.min(4, Math.floor(Math.pow(rand(), 1.3) * 5))];
    const objective = t === 'terrain' ? 'sale' : 'rent';
    await query(
      `INSERT INTO searches(whatsapp, objective, types, zone_id, budget_min, budget_max, results, is_demo, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,true,$8)`,
      [`+2289${String(Math.floor(rand() * 9e6) + 1e6)}`, objective, [t], z.id, objective === 'rent' ? b[0] : 10000000,
        objective === 'rent' ? b[1] : 25000000, Math.floor(rand() * 12), new Date(Date.now() - rand() * 30 * DAY)]
    );
  }
  for (let i = 0; i < 320; i++) {
    await query(`INSERT INTO visits(device_id, profile, is_demo, created_at) VALUES ($1,$2,true,$3)`, [
      `demo-${i}`,
      rand() < 0.87 ? 'seeker' : 'owner',
      new Date(Date.now() - rand() * 30 * DAY),
    ]);
  }
  console.log(`Démo : ${OWNERS.length} propriétaires, ${PROPS.length} annonces d'exemple`);
  await seedDemoV2();
}

// Exemples pour l'espace équipe : visites terrain, alertes, file WhatsApp, signalement
export async function seedDemoV2() {
  const admin = await one('SELECT id FROM admins ORDER BY id LIMIT 1');
  const { rows: props } = await query(
    `SELECT p.id, p.title, p.owner_id, p.type, p.objective, p.price, p.zone_id, z.name AS zone, o.first_names, o.whatsapp
     FROM properties p JOIN owners o ON o.id = p.owner_id LEFT JOIN zones z ON z.id = p.zone_id
     WHERE p.is_demo AND p.status = 'published' ORDER BY p.id`
  );
  if (!props.length) return;
  // 3 visites faites et conformes, avec photos géolocalisées
  for (const [k, p] of props.slice(0, 3).entries()) {
    const done = new Date(Date.now() - (k + 2) * DAY);
    const i = await one(
      `INSERT INTO inspections(property_id, agent_id, scheduled_at, status, result, notes, done_at, created_by, created_at)
       VALUES ($1,$2,$3,'done','ok',$4,$3,$2,$5) RETURNING id`,
      [p.id, admin?.id || null, done, 'Bien conforme aux photos. Eau et électricité fonctionnelles, accès par voie latérale praticable.', new Date(done.getTime() - 2 * DAY)]
    );
    const m = await one(`SELECT url FROM media WHERE property_id = $1 AND kind = 'image' ORDER BY position LIMIT 2`, [p.id]);
    for (const u of [m?.url].filter(Boolean)) {
      await query(
        `INSERT INTO media(property_id, owner_id, kind, label, mime, size_bytes, url, is_private, inspection_id, lat, lng, created_at)
         VALUES ($1,$2,'inspection','Photo de visite','image/jpeg',0,$3,true,$4,$5,$6,$7)`,
        [p.id, p.owner_id, u, i.id, 6.17 + k * 0.012, 1.18 + k * 0.015, done]
      );
    }
    await query('UPDATE properties SET field_verified_at = $2, field_verified_by = $3 WHERE id = $1', [p.id, done, admin?.id || null]);
  }
  // 3 visites planifiées
  for (const [k, p] of props.slice(3, 6).entries()) {
    const at = new Date();
    at.setDate(at.getDate() + k);
    at.setHours(9 + k * 2, 30, 0, 0);
    await query(`INSERT INTO inspections(property_id, agent_id, scheduled_at, created_by) VALUES ($1,$2,$3,$2)`, [p.id, admin?.id || null, at]);
  }
  // Alertes de chercheurs
  const ALERTS = [
    ['+22890441122', 'rent', ['chambre_salon'], 'Adidogomé', null, 40000],
    ['+22891553300', 'rent', ['appartement'], 'Agbalépédo', 60000, 120000],
    ['+22893218877', 'rent', ['chambre'], null, null, 25000],
    ['+22899004411', 'sale', ['terrain'], null, null, 15000000],
    ['+22870112299', 'rent', ['boutique'], 'Hédzranawoé', null, 80000],
    ['+22892667788', 'rent', ['maison'], 'Avédji', 80000, 200000],
  ];
  const zid = Object.fromEntries((await query('SELECT id, name FROM zones')).rows.map((z) => [z.name, z.id]));
  for (const [wa, obj, types, zone, min, max] of ALERTS) {
    await query(
      `INSERT INTO alerts(whatsapp, objective, types, zone_id, budget_min, budget_max, is_demo, matches, created_at) VALUES ($1,$2,$3,$4,$5,$6,true,$7,$8)`,
      [wa, obj, types, zone ? zid[zone] || null : null, min, max, Math.floor(Math.random() * 3), new Date(Date.now() - Math.random() * 20 * DAY)]
    );
  }
  // File WhatsApp : exemples à envoyer
  const p0 = props[0];
  const pub = (process.env.PUBLIC_URL || 'https://afe.eledji.com').replace(/\/$/, '');
  await query(
    `INSERT INTO notifications(kind, to_phone, to_name, body, property_id, is_demo, created_at) VALUES
     ('alert_match', '+22892667788', NULL, $1, $2, true, now() - interval '35 minutes'),
     ('availability', $3, $4, $5, $6, true, now() - interval '2 hours')`,
    [
      `Afé : un nouveau bien vérifié correspond à ton alerte.\n• ${p0.title} · ${p0.zone} · ${Number(p0.price).toLocaleString('fr-FR')} FCFA/mois\n  ${pub}/b/${p0.id}`,
      p0.id,
      props[1].whatsapp,
      props[1].first_names,
      `Bonjour ${props[1].first_names.split(' ')[0]}, ton bien « ${props[1].title} » est-il toujours libre ? Confirme-le dans l'app Afé (Mes biens → Toujours disponible).`,
      props[1].id,
    ]
  );
  await query(`INSERT INTO reports(property_id, reason, device_id, created_at) VALUES ($1, 'Déjà loué : le propriétaire m''a dit qu''il est occupé', 'demo-report', now() - interval '5 hours')`, [props[2].id]);
  console.log('Démo v2 : visites, alertes, file WhatsApp');
}

export async function purgeDemo() {
  await query('DELETE FROM alerts WHERE is_demo');
  await query('DELETE FROM notifications WHERE is_demo');
  await query(`DELETE FROM reports WHERE device_id LIKE 'demo-%'`);
  await query('DELETE FROM searches WHERE is_demo');
  await query('DELETE FROM visits WHERE is_demo');
  await query('DELETE FROM reservations WHERE is_demo');
  await query('DELETE FROM properties WHERE is_demo');
  await query('DELETE FROM owners WHERE is_demo');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await migrate();
  await seedZones();
  if (process.argv.includes('--reset')) await purgeDemo();
  await seedDemo();
  await pool.end();
}
