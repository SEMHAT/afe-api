import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import './styles.css';
import { Provider, api, useApp } from './lib';
import { Icon } from './icons';
import Dashboard from './pages/Dashboard';
import Properties, { PropertyPage } from './pages/Properties';
import Inspections, { InspectionPage } from './pages/Inspections';
import Reservations from './pages/Reservations';
import Messages from './pages/Messages';
import Owners, { OwnerPage } from './pages/Owners';
import Queue from './pages/Queue';
import Demand from './pages/Demand';
import Quality from './pages/Quality';
import Payments from './pages/Payments';
import Team from './pages/Team';
import Settings from './pages/Settings';
import Leads from './pages/Leads';
import Documents, { DocumentPage } from './pages/Documents';

function Login() {
  const { signIn } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await api('/api/auth/admin/login', { body: { email, password } }); signIn(r); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="login">
      <form onSubmit={submit} className="card" style={{ width: 380, padding: 28 }}>
        <div className="row" style={{ marginBottom: 18 }}><img src="/equipe/afe-icon.svg" width={44} height={44} alt="" /><div><h2 style={{ fontSize: 22 }}>Espace équipe</h2><div className="muted">Afé · réservé à l'équipe</div></div></div>
        <label className="label">Email</label><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label className="label" style={{ marginTop: 12 }}>Mot de passe</label><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {err && <div className="badge b-r" style={{ marginTop: 12 }}>{err}</div>}
        <button className="btn p" style={{ width: '100%', marginTop: 18, padding: 12 }} disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
      </form>
    </div>
  );
}

function Shell() {
  const { session, signOut, todo } = useApp();
  if (!session) return <Login />;
  const admin = session.admin.role === 'admin';
  const N = ({ to, i, l, n, y }: { to: string; i: string; l: string; n?: number; y?: boolean }) => (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => `nav${isActive ? ' active' : ''}`}><Icon n={i} />{l}{n ? <span className={`dot${y ? ' y' : ''}`}>{n}</span> : null}</NavLink>
  );
  return (
    <div className="layout">
      <aside className="side">
        <div className="brand"><img src="/equipe/afe-icon.svg" width={34} height={34} alt="" /><div><b style={{ fontFamily: 'Bricolage Grotesque', fontSize: 19 }}>Afé</b><small>Espace équipe</small></div></div>
        <N to="/" i="home" l="Tableau de bord" />
        <div className="sep">Annonces</div>
        <N to="/annonces" i="list" l="Annonces" n={todo?.pending_properties} />
        <N to="/visites" i="pin" l="Visites terrain" n={todo?.visits_today} y />
        <N to="/qualite" i="shield" l="Qualité" n={(todo?.stale || 0) + (todo?.reports || 0)} y />
        <div className="sep">Clients</div>
        <N to="/reservations" i="cal" l="Réservations" n={todo?.new_reservations} />
        <N to="/whatsapp" i="send" l="File WhatsApp" n={todo?.whatsapp_queue} />
        <N to="/messages" i="chat" l="Messages" n={todo?.unread_messages} />
        <N to="/proprietaires" i="users" l="Propriétaires" />
        <N to="/demandes-site" i="home" l="Demandes du site" n={todo?.new_leads} />
        <N to="/demande" i="search" l="Demande" />
        <div className="sep">Gestion</div>
        <N to="/paiements" i="card" l="Paiements" />
        <N to="/documents" i="doc" l="Documents" />
        <N to="/equipe" i="team" l="Équipe" />
        {admin && <N to="/reglages" i="cog" l="Réglages" />}
        <div style={{ flex: 1 }} />
        <div className="nav" style={{ cursor: 'default' }}><div style={{ width: 28, height: 28, borderRadius: 14, background: 'var(--s)', color: 'var(--ink)', display: 'grid', placeItems: 'center', fontWeight: 800 }}>{session.admin.name[0]}</div><div style={{ lineHeight: 1.2 }}><div style={{ color: '#fff' }}>{session.admin.name}</div><small style={{ color: '#ffffff77' }}>{admin ? 'Administrateur' : 'Agent terrain'}</small></div></div>
        <button className="nav" style={{ background: 'none', border: 0 }} onClick={signOut}><Icon n="out" />Se déconnecter</button>
      </aside>
      <main className="main">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/annonces" element={<Properties />} />
          <Route path="/annonces/:id" element={<PropertyPage />} />
          <Route path="/visites" element={<Inspections />} />
          <Route path="/visites/:id" element={<InspectionPage />} />
          <Route path="/qualite" element={<Quality />} />
          <Route path="/reservations" element={<Reservations />} />
          <Route path="/whatsapp" element={<Queue />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/messages/:ownerId" element={<Messages />} />
          <Route path="/proprietaires" element={<Owners />} />
          <Route path="/proprietaires/:id" element={<OwnerPage />} />
          <Route path="/demande" element={<Demand />} />
          <Route path="/demandes-site" element={<Leads />} />
          <Route path="/paiements" element={<Payments />} />
          <Route path="/equipe" element={<Team />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/documents/:id" element={<DocumentPage />} />
          <Route path="/reglages" element={admin ? <Settings /> : <Navigate to="/" />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <BrowserRouter basename="/equipe"><Provider><Shell /></Provider></BrowserRouter>
);
