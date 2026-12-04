// Client FedaPay minimal (API REST v1). La clé vient de FEDAPAY_SECRET_KEY : sk_sandbox_… (test) ou sk_live_… (réel)
import { config } from '../config.js';
import { HttpError } from './http.js';

export const fedapayMode = () =>
  !config.fedapaySecret ? null : config.fedapaySecret.startsWith('sk_live') ? 'live' : 'sandbox';

const base = () => (fedapayMode() === 'live' ? 'https://api.fedapay.com/v1' : 'https://sandbox-api.fedapay.com/v1');

async function call(method, path, body) {
  if (!config.fedapaySecret) throw new HttpError(503, 'Le paiement en ligne sera bientôt disponible');
  const res = await fetch(base() + path, {
    method,
    headers: { Authorization: `Bearer ${config.fedapaySecret}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* réponse non JSON */ }
  if (!res.ok) {
    console.error('FedaPay', method, path, res.status, text.slice(0, 500));
    throw new HttpError(502, 'Le service de paiement ne répond pas, réessaie dans un instant');
  }
  return json;
}

const pickTx = (j) => j?.['v1/transaction'] || j?.transaction || j;

export async function createTransaction({ amount, description, callbackUrl, customer }) {
  const body = { description, amount, currency: { iso: 'XOF' }, callback_url: callbackUrl };
  if (customer) body.customer = customer;
  const tx = pickTx(await call('POST', '/transactions', body));
  const tok = await call('POST', `/transactions/${tx.id}/token`);
  return { id: String(tx.id), url: tok.url, token: tok.token };
}

export async function getTransaction(id) {
  const tx = pickTx(await call('GET', `/transactions/${id}`));
  return { id: String(tx.id), status: tx.status, amount: tx.amount };
}

// Statuts FedaPay → statuts Afé
export function mapStatus(s) {
  if (s === 'approved' || s === 'transferred') return 'approved';
  if (s === 'declined') return 'declined';
  if (s === 'canceled' || s === 'expired') return 'canceled';
  if (s === 'refunded') return 'refunded';
  return 'pending';
}
