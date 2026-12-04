// File de messages WhatsApp : l'équipe les envoie en un clic depuis l'espace équipe (lien wa.me pré-rempli)
import { one, query } from './db.js';

export const waLink = (phone, text) => `https://wa.me/${String(phone).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

export async function queueWhatsapp({ kind, to, name = null, body, propertyId = null, refId = null }) {
  // Pas de doublon : même destinataire, même type, même bien, encore en attente
  const dup = await one(
    `SELECT id FROM notifications WHERE status = 'pending' AND kind = $1 AND to_phone = $2 AND property_id IS NOT DISTINCT FROM $3`,
    [kind, to, propertyId]
  );
  if (dup) return dup;
  return one(
    `INSERT INTO notifications(kind, to_phone, to_name, body, property_id, ref_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [kind, to, name, body, propertyId, refId]
  );
}

export function notificationOut(n) {
  return {
    id: n.id,
    kind: n.kind,
    to: n.to_phone,
    toName: n.to_name,
    body: n.body,
    propertyId: n.property_id,
    status: n.status,
    createdAt: n.created_at,
    sentAt: n.sent_at,
    sentBy: n.sent_by_name || null,
    waLink: waLink(n.to_phone, n.body),
  };
}

export async function pendingCount() {
  const r = await one(`SELECT count(*)::int AS n FROM notifications WHERE status = 'pending'`);
  return r.n;
}
export { query };
