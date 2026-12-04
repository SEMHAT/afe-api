import { one, query, tx } from './db.js';
import { config } from '../config.js';
import { HttpError } from './http.js';
import { getSettings } from './settings.js';
import { createTransaction, getTransaction, mapStatus, fedapayMode } from './fedapay.js';
import { queueWhatsapp } from './notify.js';

export const PAYMENT_LABEL = {
  reservation_fee: 'Frais de réservation',
  boost_7: 'Mise en avant 7 jours',
  boost_30: 'Mise en avant 30 jours',
};

export async function prices() {
  const s = await getSettings();
  return s.prices;
}

export async function startPayment({ kind, amount, propertyId = null, reservationId = null, ownerId = null, payer }) {
  const p = await one(
    `INSERT INTO payments(kind, amount, property_id, reservation_id, owner_id, payer_name, payer_phone, provider_mode)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [kind, amount, propertyId, reservationId, ownerId, payer?.name || null, payer?.phone || null, fedapayMode()]
  );
  const [firstname, ...rest] = (payer?.name || 'Client Afé').split(' ');
  const t = await createTransaction({
    amount,
    description: `Afé · ${PAYMENT_LABEL[kind]} · P${p.id}`,
    callbackUrl: `${config.publicUrl}/api/payments/${p.id}/retour`,
    customer: payer?.phone
      ? { firstname, lastname: rest.join(' ') || firstname, phone_number: { number: payer.phone, country: 'tg' } }
      : undefined,
  });
  await query('UPDATE payments SET provider_tx_id = $2, payment_url = $3, updated_at = now() WHERE id = $1', [p.id, t.id, t.url]);
  return { id: p.id, url: t.url, status: 'pending', amount, mode: fedapayMode() };
}

// Relit le statut chez FedaPay et applique l'effet une seule fois (mise en avant, réservation payée)
export async function refreshPayment(id) {
  let p = await one('SELECT * FROM payments WHERE id = $1', [id]);
  if (!p) throw new HttpError(404, 'Paiement introuvable');
  if (p.status === 'pending' && p.provider_tx_id && config.fedapaySecret) {
    const t = await getTransaction(p.provider_tx_id);
    const status = mapStatus(t.status);
    if (status !== p.status) p = await one('UPDATE payments SET status = $2, updated_at = now() WHERE id = $1 RETURNING *', [id, status]);
  }
  if (p.status === 'approved' && !p.applied_at) await applyPayment(p);
  return one('SELECT * FROM payments WHERE id = $1', [id]);
}

async function applyPayment(p) {
  await tx(async (c) => {
    const locked = await c.query('SELECT applied_at FROM payments WHERE id = $1 FOR UPDATE', [p.id]);
    if (locked.rows[0].applied_at) return;
    if (p.kind === 'boost_7' || p.kind === 'boost_30') {
      const days = p.kind === 'boost_7' ? 7 : 30;
      await c.query(
        `UPDATE properties SET featured_until = GREATEST(COALESCE(featured_until, now()), now()) + ($2 || ' days')::interval WHERE id = $1`,
        [p.property_id, String(days)]
      );
    }
    if (p.kind === 'reservation_fee' && p.reservation_id) {
      await c.query(`UPDATE reservations SET admin_note = trim(both ' ' from coalesce(admin_note,'') || ' [Frais payés]'), updated_at = now() WHERE id = $1`, [p.reservation_id]);
    }
    await c.query('UPDATE payments SET applied_at = now() WHERE id = $1', [p.id]);
  });
  const s = await getSettings();
  await queueWhatsapp({
    kind: 'payment',
    to: s.teamWhatsapp,
    name: 'Équipe Afé',
    body: `Paiement reçu : ${PAYMENT_LABEL[p.kind]} · ${p.amount} FCFA (P${p.id}${p.property_id ? `, bien ${p.property_id}` : ''}).`,
    propertyId: p.property_id,
    refId: p.id,
  });
}

export function paymentOut(p) {
  return {
    id: p.id,
    kind: p.kind,
    label: PAYMENT_LABEL[p.kind],
    amount: p.amount,
    status: p.status,
    mode: p.provider_mode,
    propertyId: p.property_id,
    reservationId: p.reservation_id,
    ownerId: p.owner_id,
    payerName: p.payer_name,
    payerPhone: p.payer_phone,
    url: p.status === 'pending' ? p.payment_url : null,
    providerTxId: p.provider_tx_id,
    createdAt: p.created_at,
  };
}
