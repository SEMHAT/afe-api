export const PROPERTY_TYPES = [
  { id: 'chambre', label: 'Chambre', cover: 'interieur' },
  { id: 'chambre_salon', label: 'Chambre-salon', cover: 'interieur' },
  { id: 'appartement', label: 'Appartement', cover: 'interieur' },
  { id: 'maison', label: 'Maison / villa', cover: 'facade' },
  { id: 'boutique', label: 'Boutique', cover: 'facade' },
  { id: 'bureau', label: 'Bureau', cover: 'interieur' },
  { id: 'entrepot', label: 'Entrepôt', cover: 'facade' },
  { id: 'terrain', label: 'Terrain', cover: 'terrain' },
];
export const TYPE_IDS = PROPERTY_TYPES.map((t) => t.id);
export const TYPE_LABEL = Object.fromEntries(PROPERTY_TYPES.map((t) => [t.id, t.label]));

export const BUDGETS = {
  rent: [
    { id: 'r1', label: '10 – 30 000', min: 10000, max: 30000 },
    { id: 'r2', label: '30 – 60 000', min: 30000, max: 60000 },
    { id: 'r3', label: '60 – 100 000', min: 60000, max: 100000 },
    { id: 'r4', label: '100 – 200 000', min: 100000, max: 200000 },
    { id: 'r5', label: '200 000 +', min: 200000, max: null },
  ],
  sale: [
    { id: 's1', label: '< 10 M', min: 0, max: 10000000 },
    { id: 's2', label: '10 – 25 M', min: 10000000, max: 25000000 },
    { id: 's3', label: '25 – 50 M', min: 25000000, max: 50000000 },
    { id: 's4', label: '50 – 100 M', min: 50000000, max: 100000000 },
    { id: 's5', label: '100 M +', min: 100000000, max: null },
  ],
};

// Statuts visibles du public
export const PUBLIC_STATUSES = ['published'];
export const LEGAL_MAX_DEPOSIT_MONTHS = 3;
