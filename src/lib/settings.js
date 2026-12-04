import { query } from './db.js';
import { config } from '../config.js';

export const DEFAULT_SETTINGS = {
  teamWhatsapp: config.teamWhatsapp,
  teamEmail: config.teamEmail,
  minRentBudget: 10000,
  social: { facebook: '', instagram: '', tiktok: '', linkedin: '', x: '', youtube: '' },
  prices: { reservationRent: 2000, reservationSale: 5000, boost7: 3000, boost30: 10000 },
  reservationAutoMessage:
    "Bonjour {prenom}, Afé a bien reçu ta demande pour « {bien} ». Notre équipe vérifie la disponibilité et te recontacte sous 24 h. Merci de ta patience !",
};

export async function getSettings() {
  const { rows } = await query('SELECT key, value FROM settings');
  const out = { ...DEFAULT_SETTINGS };
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export async function setSettings(patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in DEFAULT_SETTINGS)) continue;
    await query(
      'INSERT INTO settings(key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
      [k, JSON.stringify(v)]
    );
  }
  return getSettings();
}
