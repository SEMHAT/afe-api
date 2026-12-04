import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AuthImg, Head, Loading, Tabs, api, d, dt, useApp, useFetch, wa } from '../lib';
import { Icon } from '../icons';

const ST: Record<string, [string, string]> = { planned: ['Planifiée', 'b-y'], done: ['Faite', 'b-g'], cancelled: ['Annulée', ''] };

export default function Inspections() {
  const [tab, setTab] = useState('planned');
  const [mine, setMine] = useState(false);
  const { data } = useFetch<any[]>(`/api/admin/inspections?status=${tab}${mine ? '&mine=1' : ''}`);
  const nav = useNavigate();
  const today = new Date().toDateString();
  return (
    <>
      <Head title="Visites terrain" sub="Un agent passe sur place, photographie le bien et confirme qu'il existe et qu'il est libre.">
        <label className="row" style={{ gap: 6 }}><input type="checkbox" style={{ width: 16 }} checked={mine} onChange={(e) => setMine(e.target.checked)} />Seulement mes visites</label>
      </Head>
      <Tabs value={tab} onChange={setTab} items={[['planned', 'Planifiées'], ['done', 'Faites'], ['cancelled', 'Annulées']]} />
      <div className="card" style={{ padding: 0, marginTop: 14, overflow: 'auto' }}>
        {!data ? <Loading /> : !data.length ? <div className="empty">Aucune visite. Planifie-en depuis la fiche d'une annonce.</div> : (
          <table><thead><tr><th>Quand</th><th>Bien</th><th>Propriétaire</th><th>Agent</th><th>Résultat</th></tr></thead>
            <tbody>{data.map((i) => (
              <tr key={i.id} onClick={() => nav(`/visites/${i.id}`)} style={{ cursor: 'pointer' }}>
                <td><b>{dt(i.status === 'done' ? i.doneAt : i.scheduledAt)}</b>{i.status === 'planned' && new Date(i.scheduledAt).toDateString() === today && <span className="badge b-y" style={{ marginLeft: 6 }}>Aujourd'hui</span>}{i.status === 'planned' && new Date(i.scheduledAt) < new Date(Date.now() - 864e5) && <span className="badge b-r" style={{ marginLeft: 6 }}>En retard</span>}</td>
                <td><b>{i.title}</b><div className="muted" style={{ fontSize: 12.5 }}>{i.ref} · {i.zone}</div></td>
                <td>{i.owner.name}<div className="muted" style={{ fontSize: 12.5 }}>{i.owner.phone}</div></td>
                <td>{i.agent?.name || '—'}</td>
                <td>{i.status === 'done' ? (i.result === 'ok' ? <span className="badge b-g">Conforme · {i.photos} photos</span> : <span className="badge b-r">Problème</span>) : <span className={`badge ${ST[i.status][1]}`}>{ST[i.status][0]}</span>}</td>
              </tr>))}</tbody></table>
        )}
      </div>
    </>
  );
}

export function InspectionPage() {
  const { id } = useParams();
  const { toast, refreshTodo } = useApp();
  const { data: i, reload } = useFetch<any>(`/api/admin/inspections/${id}`);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const nav = useNavigate();
  if (!i) return <Loading />;
  const position = () => new Promise<GeolocationPosition | null>((res) => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(res, () => res(null), { enableHighAccuracy: true, timeout: 8000 });
  });
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const pos = await position();
    try {
      for (const f of Array.from(files)) {
        const fd = new FormData();
        fd.append('file', f);
        if (pos) { fd.append('lat', String(pos.coords.latitude)); fd.append('lng', String(pos.coords.longitude)); }
        await api(`/api/admin/inspections/${i.id}/photos`, { form: fd });
      }
      toast(pos ? 'Photos ajoutées avec la position GPS' : 'Photos ajoutées (position non disponible)');
      reload();
    } catch (e: any) { toast(e.message); } finally { setBusy(false); if (file.current) file.current.value = ''; }
  };
  const finish = async (result: 'ok' | 'issues') => {
    try { await api(`/api/admin/inspections/${i.id}`, { method: 'PATCH', body: { status: 'done', result, notes: notes || undefined } }); toast(result === 'ok' ? 'Visite validée : badge « Visité » ajouté' : 'Problème enregistré'); reload(); refreshTodo(); } catch (e: any) { toast(e.message); }
  };
  const gps = i.photoList.find((p: any) => p.lat);
  return (
    <>
      <button className="btn s sm" onClick={() => nav(-1)} style={{ marginBottom: 12 }}><Icon n="back" s={15} />Retour</button>
      <Head title={`Visite · ${i.title}`} sub={`${i.ref} · ${i.zone} · prévue le ${dt(i.scheduledAt)}${i.agent ? ` · ${i.agent.name}` : ''}`}>
        <span className={`badge ${ST[i.status][1]}`}>{ST[i.status][0]}</span><Link className="btn s sm" to={`/annonces/${i.propertyId}`}>Voir l'annonce</Link>
      </Head>
      <div className="grid g2">
        <div className="col">
          <div className="card">
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>Propriétaire</h3>
            <b>{i.owner.name}</b><div className="muted">{i.owner.phone}</div>
            <div className="row wrap" style={{ marginTop: 10 }}>
              <a className="btn w sm" target="_blank" href={wa(i.owner.whatsapp, `Bonjour, c'est l'équipe Afé. Notre agent passe visiter « ${i.title} » le ${dt(i.scheduledAt)}. Est-ce que ça vous convient ?`)}>Prévenir sur WhatsApp</a>
              <a className="btn s sm" href={`tel:${i.owner.phone}`}>Appeler</a>
            </div>
          </div>
          <div className="card">
            <div className="row sp"><h3 style={{ fontSize: 16 }}>Photos prises sur place ({i.photoList.length})</h3>
              {i.status === 'planned' && <><input ref={file} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => upload(e.target.files)} /><button className="btn p sm" disabled={busy} onClick={() => file.current?.click()}><Icon n="cam" s={15} />{busy ? 'Envoi…' : 'Ajouter des photos'}</button></>}
            </div>
            {gps && <a className="muted" style={{ display: 'block', marginTop: 6, fontSize: 13 }} target="_blank" href={`https://www.google.com/maps?q=${gps.lat},${gps.lng}`}>📍 Position GPS : {gps.lat.toFixed(5)}, {gps.lng.toFixed(5)} (ouvrir la carte)</a>}
            <div className="photos" style={{ marginTop: 10 }}>{i.photoList.map((p: any) => <AuthImg key={p.id} src={p.url} title={dt(p.at)} />)}</div>
            {!i.photoList.length && <div className="muted" style={{ marginTop: 8 }}>Sur téléphone, le bouton ouvre directement l'appareil photo. La position GPS est enregistrée avec chaque photo.</div>}
          </div>
        </div>
        <div className="card">
          <h3 style={{ fontSize: 16, marginBottom: 8 }}>Compte rendu</h3>
          {i.status === 'done' ? (
            <><div className={`badge ${i.result === 'ok' ? 'b-g' : 'b-r'}`}>{i.result === 'ok' ? 'Bien conforme' : 'Problème constaté'} · {d(i.doneAt)}</div><p style={{ whiteSpace: 'pre-line' }}>{i.notes || '—'}</p></>
          ) : i.status === 'cancelled' ? <div className="muted">Visite annulée.</div> : (
            <>
              <textarea rows={6} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="État du bien, conformité avec l'annonce, eau / électricité, accès, voisinage…" />
              <div className="row wrap" style={{ marginTop: 10 }}>
                <button className="btn p" disabled={!i.photoList.length} onClick={() => finish('ok')}>Conforme : valider la visite</button>
                <button className="btn d" disabled={!i.photoList.length} onClick={() => finish('issues')}>Problème constaté</button>
              </div>
              {!i.photoList.length && <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>Ajoute au moins une photo prise sur place pour terminer.</div>}
              <button className="btn s sm" style={{ marginTop: 16 }} onClick={async () => { await api(`/api/admin/inspections/${i.id}`, { method: 'PATCH', body: { status: 'cancelled' } }); reload(); refreshTodo(); }}>Annuler la visite</button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
