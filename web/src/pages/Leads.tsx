import { useState } from 'react';
import { Head, Loading, Tabs, TYPES, api, dt, fcfa, useApp, useFetch, wa } from '../lib';

const ST: Record<string, [string, string]> = { new: ['Nouveau', 'b-y'], contacted: ['Contacté', 'b-g'], converted: ['Inscrit', 'b-d'], dismissed: ['Écarté', ''] };

export default function Leads() {
  const [kind, setKind] = useState('owner');
  const { data, reload } = useFetch<any[]>(`/api/admin/leads?kind=${kind}`);
  const { refreshTodo } = useApp();
  const set = async (id: number, status: string) => { await api(`/api/admin/leads/${id}`, { method: 'PATCH', body: { status } }); reload(); refreshTodo(); };
  return (
    <>
      <Head title="Demandes du site" sub="Propriétaires qui veulent être rappelés et personnes en attente de la version iPhone (afe.eledji.com)." />
      <Tabs value={kind} onChange={setKind} items={[['owner', 'Propriétaires à rappeler'], ['ios', 'Liste d’attente iPhone'], ['contact', 'Messages']]} />
      <div className="card" style={{ padding: 0, marginTop: 14, overflow: 'auto' }}>
        {!data ? <Loading /> : !data.length ? <div className="empty">Aucune demande pour l’instant.</div> : (
          <table><thead><tr><th>Date</th><th>Personne</th>{kind === 'owner' && <th>Bien</th>}<th>Statut</th><th></th></tr></thead>
            <tbody>{data.map((l) => (
              <tr key={l.id}><td className="muted">{dt(l.created_at)}</td>
                <td><b>{l.name || '—'}</b><div className="muted" style={{ fontSize: 12.5 }}>{l.phone}</div>{l.message && <div style={{ fontSize: 13, marginTop: 4 }}>« {l.message} »</div>}</td>
                {kind === 'owner' && <td>{l.objective === 'sale' ? 'Vente' : 'Location'} · {TYPES[l.type] || '—'}<div className="muted" style={{ fontSize: 12.5 }}>{l.zone || '—'}{l.price ? ` · ${fcfa(l.price)} F` : ''}</div></td>}
                <td><span className={`badge ${ST[l.status][1]}`}>{ST[l.status][0]}</span></td>
                <td><div className="row" style={{ gap: 6 }}>
                  <a className="btn w sm" target="_blank" href={wa(l.phone, kind === 'ios' ? 'Bonjour, c’est Afé : la version iPhone est disponible !' : `Bonjour ${l.name ? l.name.split(' ')[0] : ''}, c’est l’équipe Afé suite à votre demande sur notre site.`)} onClick={() => l.status === 'new' && set(l.id, 'contacted')}>WhatsApp</a>
                  {kind === 'owner' && l.status !== 'converted' && <button className="btn s sm" onClick={() => set(l.id, 'converted')}>Inscrit</button>}
                  {l.status !== 'dismissed' && <button className="btn s sm" onClick={() => set(l.id, 'dismissed')}>Écarter</button>}
                </div></td></tr>))}</tbody></table>
        )}
      </div>
    </>
  );
}
