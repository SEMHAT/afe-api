import { Link } from 'react-router-dom';
import { Head, Loading, api, dt, fcfa, useApp, useFetch } from '../lib';

const ST: Record<string, [string, string]> = { pending: ['En attente', 'b-y'], approved: ['Payé', 'b-g'], declined: ['Refusé', 'b-r'], canceled: ['Annulé', ''], refunded: ['Remboursé', ''] };

export default function Payments() {
  const { data, reload } = useFetch<any>('/api/admin/payments');
  const { toast } = useApp();
  if (!data) return <Loading />;
  return (
    <>
      <Head title="Paiements" sub="Frais de réservation et mises en avant, payés par Mixx by Yas ou Moov Money via FedaPay.">
        {data.enabled ? <span className={`badge ${data.mode === 'live' ? 'b-g' : 'b-y'}`}>FedaPay {data.mode === 'live' ? 'en production' : 'en mode test'}</span> : <span className="badge b-r">FedaPay non connecté</span>}
      </Head>
      {!data.enabled && (
        <div className="card" style={{ background: 'var(--ss)', borderColor: '#F1D9A5', marginBottom: 14 }}>
          <b>Pour activer les paiements :</b>
          <ol style={{ margin: '8px 0 0', paddingLeft: 20, lineHeight: 1.7 }}>
            <li>Crée un compte sur fedapay.com (Togo, compte Entreprise avec la carte CFE).</li>
            <li>Dans FedaPay → Paramètres → Clés API, copie la clé secrète (sk_sandbox_… pour tester, sk_live_… pour les vrais paiements).</li>
            <li>Dans Render → service afe-api → Environment, ajoute <code>FEDAPAY_SECRET_KEY</code> avec cette clé, puis enregistre.</li>
            <li>Dans FedaPay → Webhooks, ajoute l'adresse <code>https://afe.eledji.com/api/payments/webhook</code>.</li>
          </ol>
        </div>
      )}
      <div className="grid g4">
        <div className="card kpi"><div className="v">{fcfa(data.totals.month)} F</div><div className="l">encaissé ce mois</div></div>
        <div className="card kpi"><div className="v">{fcfa(data.totals.approved)} F</div><div className="l">encaissé au total</div></div>
        {data.byKind.map((k: any) => <div key={k.kind} className="card kpi"><div className="v">{k.n}</div><div className="l">{k.label}</div><div className="d">{fcfa(k.amount)} F</div></div>)}
        <div className="card kpi"><div className="v">{data.totals.pending}</div><div className="l">en attente</div></div>
      </div>
      <div className="card" style={{ padding: 0, marginTop: 14, overflow: 'auto' }}>
        {!data.items.length ? <div className="empty">Aucun paiement pour l'instant.</div> : (
          <table><thead><tr><th>Date</th><th>Objet</th><th>Payeur</th><th>Montant</th><th>Statut</th><th></th></tr></thead>
            <tbody>{data.items.map((p: any) => (
              <tr key={p.id}><td className="muted">{dt(p.createdAt)}</td>
                <td><b>{p.label}</b>{p.propertyId && <div><Link to={`/annonces/${p.propertyId}`} className="muted" style={{ fontSize: 12.5 }}>{p.propertyTitle}</Link></div>}</td>
                <td>{p.payerName}<div className="muted" style={{ fontSize: 12.5 }}>{p.payerPhone}</div></td>
                <td><b>{fcfa(p.amount)} F</b>{p.mode === 'sandbox' && <span className="badge" style={{ marginLeft: 6 }}>test</span>}</td>
                <td><span className={`badge ${ST[p.status][1]}`}>{ST[p.status][0]}</span></td>
                <td>{p.status === 'pending' && <button className="btn s sm" onClick={async () => { await api(`/api/admin/payments/${p.id}/refresh`, { method: 'POST' }); toast('Statut relu chez FedaPay'); reload(); }}>Vérifier</button>}</td></tr>))}</tbody></table>
        )}
      </div>
    </>
  );
}
