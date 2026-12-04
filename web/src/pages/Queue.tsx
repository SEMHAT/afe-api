import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Head, Loading, Tabs, ago, api, dt, useApp, useFetch } from '../lib';

const KIND: Record<string, string> = { alert_match: 'Alerte chercheur', availability: 'Disponibilité', reservation: 'Réservation', payment: 'Paiement', report: 'Signalement' };

export default function Queue() {
  const [tab, setTab] = useState('pending');
  const { data, reload } = useFetch<any[]>(`/api/admin/notifications?status=${tab}`);
  const { toast, refreshTodo } = useApp();
  const mark = async (id: number, status: string) => { await api(`/api/admin/notifications/${id}`, { method: 'PATCH', body: { status } }); reload(); refreshTodo(); };
  const send = async (n: any) => { window.open(n.waLink, '_blank'); await mark(n.id, 'sent'); toast('Marqué comme envoyé'); };
  return (
    <>
      <Head title="File WhatsApp" sub="Messages préparés automatiquement (alertes, rappels, réservations). Un clic ouvre WhatsApp avec le texte prêt à envoyer." />
      <Tabs value={tab} onChange={setTab} items={[['pending', 'À envoyer'], ['sent', 'Envoyés'], ['dismissed', 'Ignorés']]} />
      <div className="col" style={{ marginTop: 14 }}>
        {!data ? <Loading /> : !data.length ? <div className="card empty">{tab === 'pending' ? 'Rien à envoyer pour le moment.' : 'Aucun message.'}</div> : data.map((n) => (
          <div key={n.id} className="card row wrap" style={{ alignItems: 'flex-start' }}>
            <div style={{ flex: 1, minWidth: 260 }}>
              <div className="row wrap"><span className="badge b-g">{KIND[n.kind] || n.kind}</span><b>{n.toName || n.to}</b><span className="muted">{n.to}</span><span className="muted">· {ago(n.createdAt)}</span>{n.propertyId && <Link className="muted" to={`/annonces/${n.propertyId}`} style={{ textDecoration: 'underline' }}>bien {n.propertyId}</Link>}</div>
              <div style={{ marginTop: 8, background: '#E9F7EF', borderRadius: 12, padding: '10px 12px', whiteSpace: 'pre-line', fontSize: 13.5 }}>{n.body}</div>
              {n.sentAt && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Envoyé {dt(n.sentAt)}{n.sentBy ? ` par ${n.sentBy}` : ''}</div>}
            </div>
            {tab === 'pending' ? (
              <div className="col"><button className="btn w" onClick={() => send(n)}>Envoyer sur WhatsApp</button><button className="btn s sm" onClick={() => mark(n.id, 'dismissed')}>Ignorer</button></div>
            ) : <button className="btn s sm" onClick={() => mark(n.id, 'pending')}>Remettre à envoyer</button>}
          </div>
        ))}
      </div>
    </>
  );
}
