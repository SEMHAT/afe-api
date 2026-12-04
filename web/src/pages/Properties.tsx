import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AuthImg, Badge, Head, Loading, Tabs, TYPES, api, d, fcfa, openPrivate, useApp, useFetch, wa } from '../lib';
import { Icon } from '../icons';

export default function Properties() {
  const [tab, setTab] = useState('pending');
  const [q, setQ] = useState('');
  const status = { pending: 'pending', to_fix: 'to_fix', published: 'published', closed: 'reserved,occupied,sold,archived' }[tab];
  const { data } = useFetch<any>(`/api/admin/properties?status=${status}&q=${encodeURIComponent(q)}`);
  const nav = useNavigate();
  return (
    <>
      <Head title="Annonces" sub="Validation, statut et mise en avant des biens.">
        <input placeholder="Rechercher : titre, quartier, AF-B-…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 280 }} />
      </Head>
      <Tabs value={tab} onChange={setTab} items={[['pending', 'À valider'], ['to_fix', 'À corriger'], ['published', 'En ligne'], ['closed', 'Fermées']]} />
      <div className="card" style={{ padding: 0, marginTop: 14, overflow: 'auto' }}>
        {!data ? <Loading /> : !data.items.length ? <div className="empty">Aucune annonce ici.</div> : (
          <table>
            <thead><tr><th>Bien</th><th>Quartier</th><th>Prix</th><th>Statut</th><th>Contrôles</th><th>Mis à jour</th></tr></thead>
            <tbody>{data.items.map((p: any) => (
              <tr key={p.id} onClick={() => nav(`/annonces/${p.id}`)} style={{ cursor: 'pointer' }}>
                <td><div className="row">{p.cover ? <AuthImg className="thumb" src={p.cover.url} /> : <div className="thumb" />}<div><b>{p.title || 'Sans titre'}</b><div className="muted" style={{ fontSize: 12.5 }}>{p.ref} · {TYPES[p.type]} {p.isDemo && <span className="badge b-y" style={{ marginLeft: 4 }}>Exemple</span>}</div></div></div></td>
                <td>{p.zone?.name || '—'}<div className="muted" style={{ fontSize: 12 }}>{p.zone?.city?.replace(/^.*·\s*/, '')}</div></td>
                <td><b>{fcfa(p.price)}</b> F{p.objective === 'rent' ? '/mois' : ''}</td>
                <td><Badge s={p.status} />{p.featured && <span className="badge b-y" style={{ marginLeft: 4 }}>Mis en avant</span>}</td>
                <td className="row" style={{ gap: 4 }}>{p.verified && <span className="badge b-g">Docs</span>}{p.fieldVerified && <span className="badge b-g">Visité</span>}</td>
                <td className="muted">{d(p.updatedAt)}</td>
              </tr>))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}

const CHECKS = ['Identité du propriétaire conforme', 'Document de propriété lisible et au bon nom', 'Photos réelles et conformes', 'Prix cohérent avec le quartier', 'Caution et avance ≤ 3 mois'];

export function PropertyPage() {
  const { id } = useParams();
  const { toast, refreshTodo, session } = useApp();
  const { data: p, reload } = useFetch<any>(`/api/admin/properties/${id}`);
  const team = useFetch<any[]>('/api/admin/team');
  const [checks, setChecks] = useState<boolean[]>(CHECKS.map(() => false));
  const [note, setNote] = useState('');
  const [visit, setVisit] = useState({ date: new Date(Date.now() + 864e5).toISOString().slice(0, 16), agentId: '' });
  const nav = useNavigate();
  if (!p) return <Loading />;
  const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); toast(ok); reload(); refreshTodo(); } catch (e: any) { toast(e.message); } };
  const photos = p.media.filter((m: any) => m.kind === 'image');
  const videos = p.media.filter((m: any) => m.kind === 'video');
  const proofs = p.media.filter((m: any) => m.kind === 'proof');
  const allOk = checks.every(Boolean);
  return (
    <>
      <button className="btn s sm" onClick={() => nav(-1)} style={{ marginBottom: 12 }}><Icon n="back" s={15} />Retour</button>
      <Head title={p.title || 'Sans titre'} sub={`${p.ref} · ${TYPES[p.type]} · ${p.zone?.name || '—'} · ${p.objective === 'rent' ? 'Location' : 'Vente'}`}>
        <Badge s={p.status} />{p.isDemo && <span className="badge b-y">Annonce exemple</span>}
        {p.status === 'published' && <a className="btn s sm" href={`/b/${p.id}`} target="_blank">Voir la fiche publique</a>}
      </Head>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.6fr) minmax(300px,1fr)' }}>
        <div className="col">
          <div className="card">
            <div className="photos">{photos.map((m: any) => <AuthImg key={m.id} src={m.url} />)}</div>
            {videos.length > 0 && <div className="muted" style={{ marginTop: 8 }}>{videos.length} vidéo(s) jointe(s)</div>}
          </div>
          <div className="card grid g3">
            <div><span className="label">Prix</span><b style={{ fontSize: 20 }}>{fcfa(p.price)} F</b>{p.objective === 'rent' && ' / mois'}</div>
            {p.objective === 'rent' && <div><span className="label">Caution · avance</span><b>{p.depositMonths ?? '—'} mois · {p.advanceMonths ?? '—'} mois</b><div>{p.depositCompliant ? <span className="badge b-g">Conforme (≤ 3 mois)</span> : <span className="badge b-r">Au-delà de 3 mois</span>}</div></div>}
            <div><span className="label">Composition</span>{[p.bedrooms && `${p.bedrooms} ch.`, p.livingRooms && `${p.livingRooms} salon`, p.bathrooms && `${p.bathrooms} douche`, p.garages && `${p.garages} garage`, p.hasYard && 'cour', p.surfaceM2 && `${p.surfaceM2} m²`].filter(Boolean).join(' · ') || '—'}</div>
          </div>
          <div className="card"><span className="label">Description</span><div style={{ whiteSpace: 'pre-line' }}>{p.description || '—'}</div></div>
          <div className="card">
            <h3 style={{ fontSize: 16, marginBottom: 8 }}>Pièces justificatives (privées)</h3>
            {!proofs.length ? <div className="muted">Aucune preuve envoyée.</div> : (
              <div className="row wrap">{proofs.map((m: any) => <button key={m.id} className="btn s sm" onClick={() => openPrivate(m.url)}>📄 {m.label || 'Document'}</button>)}</div>
            )}
          </div>
        </div>
        <div className="col">
          <div className="card">
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>Propriétaire</h3>
            <Link to={`/proprietaires/${p.owner.id}`}><b>{p.owner.firstNames} {p.owner.lastName}</b> <span className="badge b-g">{p.owner.code}</span></Link>
            <div className="muted" style={{ margin: '4px 0 10px' }}>{p.owner.phone} · {p.owner.residence}</div>
            <div className="row wrap"><a className="btn w sm" target="_blank" href={wa(p.owner.whatsapp, `Bonjour ${p.owner.firstNames.split(' ')[0]}, c'est l'équipe Afé à propos de « ${p.title} » (${p.ref}).`)}>WhatsApp</a><Link className="btn s sm" to={`/messages/${p.owner.id}`}>Message in-app</Link><a className="btn s sm" href={`tel:${p.owner.phone}`}>Appeler</a></div>
          </div>
          {['pending', 'to_fix'].includes(p.status) && (
            <div className="card">
              <h3 style={{ fontSize: 16, marginBottom: 6 }}>Vérification des documents</h3>
              {CHECKS.map((c, i) => <label key={c} className="check"><input type="checkbox" checked={checks[i]} onChange={(e) => setChecks(checks.map((x, j) => (j === i ? e.target.checked : x)))} />{c}</label>)}
              <button className="btn p" style={{ width: '100%', marginTop: 8 }} disabled={!allOk} onClick={() => act(() => api(`/api/admin/properties/${p.id}/approve`, { method: 'POST' }), 'Annonce validée et mise en ligne')}>Valider et publier</button>
              <label className="label" style={{ marginTop: 14 }}>Ou demander une correction</label>
              <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. Merci de renvoyer une photo nette du titre foncier." />
              <button className="btn d" style={{ width: '100%', marginTop: 8 }} disabled={note.trim().length < 3} onClick={() => act(() => api(`/api/admin/properties/${p.id}/request-fix`, { body: { note } }), 'Correction demandée au propriétaire')}>Demander une correction</button>
            </div>
          )}
          <div className="card">
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>Visite terrain</h3>
            {p.fieldVerifiedAt ? <div className="badge b-g">Visité le {d(p.fieldVerifiedAt)}</div> : <div className="muted" style={{ marginBottom: 8 }}>Pas encore visité. Planifie le passage d'un agent.</div>}
            <div className="grid g2" style={{ marginTop: 8 }}>
              <input type="datetime-local" value={visit.date} onChange={(e) => setVisit({ ...visit, date: e.target.value })} />
              <select value={visit.agentId} onChange={(e) => setVisit({ ...visit, agentId: e.target.value })}>
                <option value="">Moi ({session!.admin.name})</option>
                {(team.data || []).filter((a) => a.active && a.id !== session!.admin.id).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <button className="btn s" style={{ width: '100%', marginTop: 8 }} onClick={() => act(() => api('/api/admin/inspections', { body: { propertyId: p.id, scheduledAt: new Date(visit.date).toISOString(), agentId: visit.agentId || undefined } }), 'Visite planifiée')}>Planifier la visite</button>
          </div>
          <div className="card">
            <h3 style={{ fontSize: 16, marginBottom: 8 }}>Statut et visibilité</h3>
            <div className="row wrap">
              {['published', 'reserved', 'occupied', p.objective === 'sale' ? 'sold' : null, 'archived'].filter(Boolean).map((s) => (
                <button key={s} className={`btn sm ${p.status === s ? 'p' : 's'}`} onClick={() => act(() => api(`/api/admin/properties/${p.id}/status`, { method: 'PATCH', body: { status: s } }), 'Statut mis à jour')}>{{ published: 'En ligne', reserved: 'Réservé', occupied: 'Occupé', sold: 'Vendu', archived: 'Archivé' }[s as string]}</button>
              ))}
            </div>
            <div className="row wrap" style={{ marginTop: 10 }}>
              <span className="muted">Mise en avant offerte :</span>
              {[7, 30, 0].map((n) => <button key={n} className="btn s sm" onClick={() => act(() => api(`/api/admin/properties/${p.id}/feature`, { body: { days: n } }), n ? `Mise en avant ${n} jours` : 'Mise en avant retirée')}>{n ? `${n} j` : 'Retirer'}</button>)}
            </div>
          </div>
          {p.reservations?.length > 0 && (
            <div className="card"><h3 style={{ fontSize: 16, marginBottom: 6 }}>Réservations</h3>
              {p.reservations.map((r: any) => <div key={r.id} className="row sp" style={{ padding: '6px 0' }}><span>{r.first_names} {r.last_name}</span><span className="muted">{d(r.created_at)}</span></div>)}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
