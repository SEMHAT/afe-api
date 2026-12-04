import { useState } from 'react';
import { Head, Loading, api, d, useApp, useFetch } from '../lib';

export default function Team() {
  const { data, reload } = useFetch<any[]>('/api/admin/team');
  const { session, toast } = useApp();
  const admin = session?.admin.role === 'admin';
  const [f, setF] = useState({ name: '', email: '', phone: '', role: 'agent', password: '' });
  const [open, setOpen] = useState(false);
  const create = async () => { try { await api('/api/admin/team', { body: f }); toast('Compte créé. Transmets le mot de passe en main propre.'); setF({ name: '', email: '', phone: '', role: 'agent', password: '' }); setOpen(false); reload(); } catch (e: any) { toast(e.message); } };
  const patch = async (id: number, body: any) => { try { await api(`/api/admin/team/${id}`, { method: 'PATCH', body }); reload(); } catch (e: any) { toast(e.message); } };
  return (
    <>
      <Head title="Équipe" sub="Administrateurs (tout l'espace) et agents terrain (visites, annonces, clients).">
        {admin && <button className="btn p" onClick={() => setOpen(!open)}>Ajouter un membre</button>}
      </Head>
      {open && (
        <div className="card grid g3" style={{ marginBottom: 14 }}>
          <div><label className="label">Nom</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><label className="label">Email (identifiant)</label><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          <div><label className="label">Téléphone</label><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
          <div><label className="label">Rôle</label><select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="agent">Agent terrain</option><option value="admin">Administrateur</option></select></div>
          <div><label className="label">Mot de passe provisoire (8+)</label><input type="text" autoComplete="off" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
          <div style={{ alignSelf: 'end' }}><button className="btn p" style={{ width: '100%' }} onClick={create}>Créer le compte</button></div>
        </div>
      )}
      <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        {!data ? <Loading /> : (
          <table><thead><tr><th>Membre</th><th>Rôle</th><th>Visites</th><th>Depuis</th><th></th></tr></thead>
            <tbody>{data.map((a) => (
              <tr key={a.id} style={{ opacity: a.active ? 1 : 0.5 }}>
                <td><b>{a.name}</b>{a.id === session?.admin.id && <span className="badge" style={{ marginLeft: 6 }}>vous</span>}<div className="muted" style={{ fontSize: 12.5 }}>{a.email}{a.phone ? ` · ${a.phone}` : ''}</div></td>
                <td><span className={`badge ${a.role === 'admin' ? 'b-d' : 'b-g'}`}>{a.role === 'admin' ? 'Administrateur' : 'Agent terrain'}</span>{!a.active && <span className="badge b-r" style={{ marginLeft: 4 }}>Désactivé</span>}</td>
                <td>{a.visits_done} faites · {a.visits_planned} prévues</td>
                <td className="muted">{d(a.created_at)}</td>
                <td>{admin && a.id !== session?.admin.id && <div className="row" style={{ gap: 6 }}>
                  <button className="btn s sm" onClick={() => patch(a.id, { role: a.role === 'admin' ? 'agent' : 'admin' })}>{a.role === 'admin' ? 'Passer agent' : 'Passer admin'}</button>
                  <button className={`btn sm ${a.active ? 'd' : 's'}`} onClick={() => patch(a.id, { active: !a.active })}>{a.active ? 'Désactiver' : 'Réactiver'}</button></div>}</td>
              </tr>))}</tbody></table>
        )}
      </div>
    </>
  );
}
