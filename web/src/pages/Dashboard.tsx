import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Columns, Head, Loading, Tabs, fcfa, useFetch } from '../lib';

export default function Dashboard() {
  const [period, setPeriod] = useState('30');
  const { data } = useFetch<any>(`/api/admin/dashboard?period=${period}`);
  if (!data) return <Loading />;
  const t = data.todo;
  const todo = [
    [t.pending_properties, 'annonces à valider', '/annonces', 'b-y'],
    [t.new_reservations, 'nouvelles réservations', '/reservations', 'b-y'],
    [t.whatsapp_queue, 'messages WhatsApp à envoyer', '/whatsapp', 'b-g'],
    [t.visits_today, "visites terrain aujourd'hui", '/visites', 'b-g'],
    [t.unread_messages, 'messages de propriétaires non lus', '/messages', 'b-y'],
    [t.stale, 'annonces à faire reconfirmer', '/qualite', 'b-r'],
    [t.reports, 'signalements ouverts', '/qualite', 'b-r'],
  ].filter((x) => x[0] > 0);
  const kpi = (v: any, l: string, d?: string) => (
    <div className="card kpi"><div className="v">{v}</div><div className="l">{l}</div>{d && <div className="d">{d}</div>}</div>
  );
  return (
    <>
      <Head title="Tableau de bord" sub="Toutes les données sont celles de la base en production.">
        <Tabs value={period} onChange={setPeriod} items={[['7', '7 jours'], ['30', '30 jours'], ['365', '12 mois'], ['all', 'Tout']]} />
      </Head>
      {t.demo_properties > 0 && (
        <div className="card row sp wrap" style={{ background: 'var(--ss)', borderColor: '#F1D9A5', marginBottom: 14 }}>
          <div><b>{t.demo_properties} annonces d'exemple</b> sont encore en ligne pour la démonstration.</div>
          <Link to="/reglages" className="btn s sm">Les retirer avant le lancement</Link>
        </div>
      )}
      <div className="grid g4">
        {kpi(data.properties.published, 'annonces en ligne', `+${data.properties.new_in_period} sur la période`)}
        {kpi(data.reservations.total, 'réservations', `${data.reservations.done} traitées`)}
        {kpi(data.searches.total, 'recherches lancées', `${data.searches.numbers} numéros WhatsApp`)}
        {kpi(`${fcfa(t.revenue_month)} F`, 'encaissé ce mois', `${data.owners.total} propriétaires inscrits`)}
      </div>
      <div className="grid g2" style={{ marginTop: 14 }}>
        <div className="card">
          <h3 style={{ fontSize: 17, marginBottom: 10 }}>À traiter</h3>
          {todo.length ? todo.map(([n, l, to, c]) => (
            <Link key={l as string} to={to as string} className="row sp" style={{ padding: '10px 0', borderBottom: '1px solid #F2ECE1' }}>
              <span>{l}</span><span className={`badge ${c}`}>{n}</span>
            </Link>
          )) : <div className="muted">Rien en attente. 👌</div>}
        </div>
        <div className="card">
          <h3 style={{ fontSize: 17, marginBottom: 10 }}>14 derniers jours</h3>
          <Columns data={data.series} height={170} keys={[{ k: 'searches', c: '#F4B43A', l: 'Recherches' }, { k: 'reservations', c: '#0E5E4A', l: 'Réservations' }]} />
          <div className="row muted" style={{ marginTop: 12, gap: 18, fontSize: 13 }}>
            <span><b style={{ color: 'var(--ink)' }}>{data.visits.devices}</b> appareils</span>
            <span><b style={{ color: 'var(--ink)' }}>{data.visits.seekers}</b> chercheurs</span>
            <span><b style={{ color: 'var(--ink)' }}>{data.visits.owners}</b> propriétaires</span>
          </div>
        </div>
      </div>
    </>
  );
}
