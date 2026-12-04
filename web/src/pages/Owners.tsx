import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AuthImg, Badge, Head, Loading, d, fcfa, useFetch, wa } from '../lib';
import { Icon } from '../icons';

export default function Owners() {
  const [q, setQ] = useState('');
  const { data } = useFetch<any[]>(`/api/admin/owners?q=${encodeURIComponent(q)}`);
  const nav = useNavigate();
  return (
    <>
      <Head title="Propriétaires" sub="Comptes inscrits depuis l'app (consultation seule)."><input placeholder="Nom, ID AF-…, téléphone" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 260 }} /></Head>
      <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        {!data ? <Loading /> : !data.length ? <div className="empty">Aucun propriétaire.</div> : (
          <table><thead><tr><th>Propriétaire</th><th>ID</th><th>Téléphone</th><th>Résidence</th><th>Biens</th><th>Inscrit le</th></tr></thead>
            <tbody>{data.map((o) => (
              <tr key={o.id} onClick={() => nav(`/proprietaires/${o.id}`)} style={{ cursor: 'pointer' }}>
                <td><b>{o.firstNames} {o.lastName}</b></td><td><span className="badge b-g">{o.code}</span></td><td>{o.phone}</td><td>{o.residence}</td><td>{o.properties}</td><td className="muted">{d(o.createdAt)}</td>
              </tr>))}</tbody></table>
        )}
      </div>
    </>
  );
}

export function OwnerPage() {
  const { id } = useParams();
  const { data: o } = useFetch<any>(`/api/admin/owners/${id}`);
  const nav = useNavigate();
  if (!o) return <Loading />;
  return (
    <>
      <button className="btn s sm" onClick={() => nav(-1)} style={{ marginBottom: 12 }}><Icon n="back" s={15} />Retour</button>
      <Head title={`${o.firstNames} ${o.lastName}`} sub={`ID ${o.code} · inscrit le ${d(o.createdAt)}`}>
        <a className="btn w sm" target="_blank" href={wa(o.whatsapp)}>WhatsApp</a><Link className="btn s sm" to={`/messages/${o.id}`}>Message</Link>{o.email && <a className="btn s sm" href={`mailto:${o.email}`}>Email</a>}
      </Head>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(260px,340px) minmax(0,1fr)' }}>
        <div className="card col">
          {[['Téléphone', o.phone], ['WhatsApp', o.whatsapp], ['Email', o.email || '—'], ['Résidence', o.residence], ['Pièce d’identité', `${o.idType} · ${o.idNumber}`]].map(([k, v]) => <div key={k}><span className="label">{k}</span>{v}</div>)}
        </div>
        <div className="card" style={{ padding: 0, overflow: 'auto' }}>
          <table><thead><tr><th>Bien</th><th>Prix</th><th>Statut</th></tr></thead>
            <tbody>{o.properties.map((p: any) => (
              <tr key={p.id} onClick={() => nav(`/annonces/${p.id}`)} style={{ cursor: 'pointer' }}>
                <td><div className="row">{p.cover ? <AuthImg className="thumb" src={p.cover.url} /> : <div className="thumb" />}<div><b>{p.title || 'Sans titre'}</b><div className="muted" style={{ fontSize: 12.5 }}>{p.ref} · {p.zone?.name}</div></div></div></td>
                <td>{fcfa(p.price)} F</td><td><Badge s={p.status} /></td>
              </tr>))}</tbody></table>
        </div>
      </div>
    </>
  );
}
