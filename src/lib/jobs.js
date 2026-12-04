// Tâches automatiques (toutes les heures) : rappels de disponibilité et alertes des chercheurs
import { query, one } from './db.js';
import { config } from '../config.js';
import { queueWhatsapp } from './notify.js';
import { TYPE_LABEL } from './constants.js';

const fm = (v) => Number(v).toLocaleString('fr-FR').replace(/ /g, ' ');

export async function remindAvailability() {
  const { rows } = await query(
    `SELECT p.id, p.title, p.owner_id, o.first_names, o.whatsapp FROM properties p JOIN owners o ON o.id = p.owner_id
     WHERE p.status = 'published' AND NOT p.is_demo
       AND COALESCE(p.availability_confirmed_at, p.published_at) < now() - interval '${config.availabilityRemindDays} days'
       AND (p.availability_reminded_at IS NULL OR p.availability_reminded_at < now() - interval '7 days')
     LIMIT 200`
  );
  for (const p of rows) {
    const body = `Bonjour ${p.first_names.split(' ')[0]}, ton bien « ${p.title} » est-il toujours libre ? Confirme-le dans l'app Afé (Mes biens → Toujours disponible). Sans réponse sous 7 jours, l'annonce sera masquée.`;
    await query(`INSERT INTO messages(owner_id, sender, property_id, body) VALUES ($1,'admin',$2,$3)`, [p.owner_id, p.id, body]);
    await queueWhatsapp({ kind: 'availability', to: p.whatsapp, name: p.first_names, body, propertyId: p.id, refId: p.owner_id });
    await query('UPDATE properties SET availability_reminded_at = now() WHERE id = $1', [p.id]);
  }
  return rows.length;
}

export async function matchAlerts() {
  const { rows: alerts } = await query(`SELECT * FROM alerts WHERE active`);
  let sent = 0;
  for (const a of alerts) {
    const { rows: props } = await query(
      `SELECT p.id, p.title, p.price, p.type, p.objective, z.name AS zone FROM properties p LEFT JOIN zones z ON z.id = p.zone_id
       WHERE p.status = 'published' AND NOT p.is_demo AND p.published_at > $1
         AND ($2::text IS NULL OR p.objective = $2) AND (cardinality($3::text[]) = 0 OR p.type = ANY($3))
         AND ($4::int IS NULL OR p.zone_id = $4) AND ($5::bigint IS NULL OR p.price >= $5) AND ($6::bigint IS NULL OR p.price <= $6)
       ORDER BY p.published_at LIMIT 5`,
      [a.last_checked_at, a.objective, a.types, a.zone_id, a.budget_min, a.budget_max]
    );
    await query('UPDATE alerts SET last_checked_at = now(), matches = matches + $2 WHERE id = $1', [a.id, props.length]);
    if (!props.length) continue;
    const lines = props.map((p) => `• ${TYPE_LABEL[p.type]} · ${p.zone || ''} · ${fm(p.price)} FCFA${p.objective === 'rent' ? '/mois' : ''}\n  ${config.publicUrl}/b/${p.id}`);
    const body = `Afé : ${props.length === 1 ? 'un nouveau bien vérifié correspond' : `${props.length} nouveaux biens vérifiés correspondent`} à ton alerte.\n${lines.join('\n')}`;
    await queueWhatsapp({ kind: 'alert_match', to: a.whatsapp, body, propertyId: props[0].id, refId: a.id });
    sent++;
  }
  return sent;
}

export async function runJobs() {
  const reminded = await remindAvailability();
  const alerts = await matchAlerts();
  return { reminded, alerts, at: new Date().toISOString() };
}

export function startJobs() {
  const tick = () => runJobs().then((r) => (r.reminded || r.alerts) && console.log('jobs', r)).catch((e) => console.error('jobs', e.message));
  setTimeout(tick, 30_000);
  setInterval(tick, 60 * 60 * 1000);
}
