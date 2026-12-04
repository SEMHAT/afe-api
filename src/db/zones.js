import { query } from '../lib/db.js';

// Zones de recherche classées du Sud au Nord.
// Grand Lomé : quartiers des communes Golfe 1 à 7 (liste de la préfecture du Golfe) et principaux quartiers d'Agoè-Nyivé.
// Intérieur : villes principales de chaque région, du littoral (Maritime) aux Savanes.
const GOLFE = {
  'Golfe 1 · Bè-Est': [
    'Hédjé', 'Bè Apéyéyémé', 'Bè Dangbuipé', 'Bè Adzrometsi', 'Bè Agodo', 'Bè Agodogan', 'Bè Allaglo', 'Bè Ahligo',
    'Bè Hounvémé', 'Bè Adanlékponsi', 'Bè Wétékomé', 'Bè Akodésséwa', 'Bè Kotokou Kondji', 'Bè Ablogamé', 'Bè Kanyi Kopé',
    'Bè Adakpamé', 'Bè Kpota', 'Bè Attiégou', 'Bè Souza Nétimé', 'Bè Anthony Nétimé', 'Katanga', 'Kélégougan', 'Klobatèmé',
  ],
  'Golfe 2 · Bè-Centre': [
    'Tokoin Wuiti', 'Tokoin Tamé', 'Tokoin Enyonam', 'Hédzranawoé', 'Tokoin Aviation', 'Kégué', 'Attiégou',
  ],
  'Golfe 3 · Bè-Ouest': [
    'Tokoin Elavanyo', 'Tokoin Gbonvié', 'Doumassessé', 'Tokoin Klémé', 'Kélégouvi', 'Massouhouin', 'Hanoukopé Est',
  ],
  'Golfe 4 · Amoutivé': [
    'Amoutivé', 'Bassadji', 'Nyékonakpoè', 'Kodjoviakopé', 'Hanoukopé', 'Doulassamé', 'Lom-Nava', 'Adawlato', 'Béniglato',
    'Octaviano Nétimé', 'Tokoin Gbadago', 'Tokoin CHU', 'Dogbéavou', 'Abové', 'Adjololo', 'Kodomé', 'Assivito', 'Aguiakomé',
  ],
  'Golfe 5 · Aflao-Gakli': [
    'Gakli Djidjolé', 'Tokoin Casablanca', 'Akossombo', 'Agbalépédogan', 'Agbalépédo', 'Totsi', 'Adidoadin', 'Avénou',
    'Avédji', 'Adidogomé', 'Wossomé', 'Apédokoè', 'Amadahomé',
  ],
  'Golfe 6 · Baguida': ['Gbétsogbé', 'Nukafu', 'Adamavo', 'Logoté', 'Doévi Kopé', 'Avépozo', 'Dévégo', 'Kpogan', 'Agodéké', 'Baguida'],
  'Golfe 7 · Aflao-Sagbado': [
    'Akato', 'Ségbé', 'Klémé', 'Wougomé', 'Agbado', 'Sagbado', 'Lankouvi', 'Yokoè', 'Apédokoè Gbomamé', 'Awatamé', 'Zanvi', 'Ablogomé',
  ],
  'Agoè-Nyivé': [
    'Agoè Centre', 'Agoè Assiyéyé', 'Agoè Zongo', 'Agoè Cacaveli', 'Agoè Logopé', 'Agoè Télessou', 'Agoè Dikamé',
    'Agoè Koffi Panou', 'Agoè Sogbossito', 'Légbassito', 'Vakpossito', 'Atiémé', 'Togblékopé', 'Sanguéra (Zanguéra)', 'Adétikopé',
  ],
};

const INTERIOR = [
  ['Maritime', ['Aného', 'Vogan', 'Tabligbo', 'Tsévié']],
  ['Plateaux', ['Kpalimé', 'Notsé', 'Atakpamé', 'Badou']],
  ['Centrale', ['Sotouboua', 'Tchamba', 'Sokodé']],
  ['Kara', ['Bafilo', 'Kara', 'Niamtougou', 'Pagouda']],
  ['Savanes', ['Mango', 'Dapaong', 'Cinkassé']],
];

export function zoneList() {
  const out = [];
  let order = 0;
  for (const [commune, quartiers] of Object.entries(GOLFE)) {
    for (const q of quartiers) out.push({ region: 'Grand Lomé', city: commune, name: q, sort: (order += 10) });
  }
  for (const [region, cities] of INTERIOR) {
    for (const c of cities) out.push({ region, city: c, name: c, sort: (order += 10) });
  }
  return out;
}

export async function seedZones() {
  for (const z of zoneList()) {
    await query(
      `INSERT INTO zones(region, city, name, sort_order) VALUES ($1,$2,$3,$4)
       ON CONFLICT (city, name) DO UPDATE SET region = EXCLUDED.region, sort_order = EXCLUDED.sort_order`,
      [z.region, z.city, z.name, z.sort]
    );
  }
}
