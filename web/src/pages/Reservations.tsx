import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthImg, Badge, Head, Loading, RESA, Tabs, api, dt, useApp, useFetch, wa } from '../lib';

export default function Reservations() {
  const [tab, setTab] = useState('new');
  const [q, setQ] = useState('');
  const { toast, refreshTodo } = useApp();
  const { data, reload } = useFetch<any>(`/api/admin/reservations?status=${tab}&q=${encodeURIComponent(q)}`);
  const set = async (id: number, body: any, msg: string) => { try { await api(`/api/admin/reservations/${id}`, { method: 'PATCH', body }); toast(msg); reload(); refreshTodo(); } catch (e: any) { toast(e.message); } };
  const c = data?.counts || {};
  return (
    <>
      <Head title="Réservations" sub="Demandes envoyées depuis l'app par les chercheurs.">
        <input placeholder="Nom, téléphone, email…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 240 }} />
      </Head>
      <Tabs value={tab} onChange={setTab} items={[['new', `Nouvelles · ${c.new ?? 0}`], ['in_progress', `En cours · ${c.in_progress ?? 0}`], ['done', `Traitées · ${c.done ?? 0}`], ['cancelled', `Annulées · ${c.cancelled ?? 0}`]]} />
      <div className="col" style={{ marginTop: 14 }}>
        {!data ? <Loading /> : !data.items.length ? <div className="card empty">Aucune réservation ici.</div> : data.items.map((r: any) => (
          <div key={r.id} className="card row wrap" style={{ alignItems: 'flex-start', gap: 16 }}>
            {r.property.cover ? <AuthImg className="thumb" style={{ width: 96, height: 72 }} src={r.property.cover} /> : <div className="thumb" style={{ width: 96, height: 72 }} />}
            <div style={{ flex: 1, minWidth: 220 }}>
              <div className="row wrap"><b style={{ fontSize: 15 }}>{r.firstNames} {r.lastName}</b><Badge s={r.status} map={RESA} />{r.adminNote?.includes('[Frais payés]') && <span className="badge b-g">Frais payés</span>}</div>
              <div className="muted">{r.phone} · {r.residence}{r.email ? ` · ${r.email}` : ''} · {dt(r.createdAt)}</div>
              <div style={{ marginTop: 6 }}>pour <Link to={`/annonces/${r.property.id}`}><b>{r.property.title}</b></Link> <span className="muted">({r.property.ref} · {r.property.zone})</span> <Badge s={r.property.status} /></div>
              {r.message && <div style={{ marginTop: 6, background: '#FAF6EF', padding: '8px 10px', borderRadius: 10 }}>« {r.message} »</div>}
            </div>
            <div className="col" style={{ minWidth: 200 }}>
              <a className="btn w sm" target="_blank" href={wa(r.whatsapp, `Bonjour ${r.firstNames.split(' ')[0]}, c'est l'équipe Afé à propos de votre demande pour « ${r.property.title} ».`)}>Écrire au client</a>
              {r.status === 'new' && <button className="btn s sm" onClick={() => set(r.id, { status: 'in_progress' }, 'Réservation prise en charge')}>Prendre en charge</button>}
              {['new', 'in_progress'].includes(r.status) && <button className="btn p sm" onClick={() => set(r.id, { status: 'done', propertyStatus: 'reserved' }, 'Traitée · bien marqué réservé')}>Conclue : bien réservé</button>}
              {['new', 'in_progress'].includes(r.status) && <button className="btn d sm" onClick={() => set(r.id, { status: 'cancelled' }, 'Réservation annulée')}>Annuler</button>}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
