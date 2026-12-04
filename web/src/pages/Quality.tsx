import { Link } from 'react-router-dom';
import { Head, Loading, api, d, fcfa, useApp, useFetch } from '../lib';

export default function Quality() {
  const { data: q, reload } = useFetch<any>('/api/admin/quality');
  const { toast, refreshTodo, session } = useApp();
  if (!q) return <Loading />;
  const report = async (id: number, status: string) => { await api(`/api/admin/reports/${id}`, { method: 'PATCH', body: { status } }); reload(); refreshTodo(); };
  const run = async () => { const r = await api('/api/admin/jobs/run', { method: 'POST' }); toast(`${r.reminded} rappel(s), ${r.alerts} alerte(s) préparés`); reload(); refreshTodo(); };
  const Section = ({ title, sub, n, children }: any) => (
    <div className="card" style={{ padding: 0 }}>
      <div style={{ padding: '16px 16px 8px' }}><div className="row sp"><h3 style={{ fontSize: 16 }}>{title}</h3><span className={`badge ${n ? 'b-y' : 'b-g'}`}>{n}</span></div><div className="muted" style={{ fontSize: 13 }}>{sub}</div></div>
      {n ? <table><tbody>{children}</tbody></table> : <div className="empty" style={{ padding: 20 }}>Rien à signaler.</div>}
    </div>
  );
  const P = ({ id, title, ref: r }: any) => <Link to={`/annonces/${id}`}><b>{title}</b> <span className="muted">{r}</span></Link>;
  return (
    <>
      <Head title="Qualité des annonces" sub={`Règles : rappel au propriétaire après ${q.rules.remindDays} jours sans confirmation, annonce masquée après ${q.rules.hideDays} jours. Vérification automatique toutes les heures.`}>
        {session?.admin.role === 'admin' && <button className="btn s" onClick={run}>Lancer la vérification maintenant</button>}
      </Head>
      <div className="grid g2">
        <Section title="Signalements des visiteurs" sub="« Déjà loué », arnaque, photos trompeuses…" n={q.reports.length}>
          {q.reports.map((r: any) => <tr key={r.id}><td><P id={r.property_id} title={r.title} ref={r.ref} /><div style={{ marginTop: 3 }}>« {r.reason} »</div><div className="muted" style={{ fontSize: 12 }}>{d(r.created_at)}</div></td>
            <td style={{ whiteSpace: 'nowrap' }}><button className="btn p sm" onClick={() => report(r.id, 'handled')}>Traité</button> <button className="btn s sm" onClick={() => report(r.id, 'dismissed')}>Ignorer</button></td></tr>)}
        </Section>
        <Section title="Disponibilité à reconfirmer" sub="Le propriétaire a reçu un rappel dans l'app et un message WhatsApp est prêt dans la file." n={q.stale.length}>
          {q.stale.map((p: any) => <tr key={p.id}><td><P {...p} /><div className="muted" style={{ fontSize: 12 }}>{p.owner} · confirmé le {d(p.confirmed_at)}</div></td><td>{p.hidden ? <span className="badge b-r">Masquée</span> : <span className="badge b-y">Rappel envoyé</span>}</td></tr>)}
        </Section>
        <Section title="Annonces en ligne jamais visitées" sub="Planifie un passage d'agent pour obtenir le badge « Visité »." n={q.notVisited.length}>
          {q.notVisited.map((p: any) => <tr key={p.id}><td><P {...p} /><div className="muted" style={{ fontSize: 12 }}>{p.zone} · {p.owner}</div></td><td><Link className="btn s sm" to={`/annonces/${p.id}`}>Planifier</Link></td></tr>)}
        </Section>
        <Section title="Doublons possibles" sub="Même quartier, même type, prix à ±5 %, propriétaires différents ou titre identique." n={q.duplicates.length}>
          {q.duplicates.map((x: any) => <tr key={`${x.a_id}-${x.b_id}`}><td><P id={x.a_id} title={x.a_title} ref={x.a_ref} /><br /><P id={x.b_id} title={x.b_title} ref={x.b_ref} /></td><td className="muted">{x.zone} · {fcfa(x.price)} F</td></tr>)}
        </Section>
        <Section title="Prix anormaux" sub="Plus de 3 fois au-dessus ou en dessous du prix médian du même type." n={q.priceOutliers.length}>
          {q.priceOutliers.map((p: any) => <tr key={p.id}><td><P {...p} /><div className="muted" style={{ fontSize: 12 }}>{p.zone}</div></td><td><b>{fcfa(p.price)} F</b></td></tr>)}
        </Section>
      </div>
    </>
  );
}
