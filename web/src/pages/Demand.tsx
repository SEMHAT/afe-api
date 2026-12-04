import { useState } from 'react';
import { Bars, Columns, Head, Loading, Tabs, TYPES, d, dt, fcfa, useFetch, wa } from '../lib';

export default function Demand() {
  const [period, setPeriod] = useState('30');
  const [objective, setObjective] = useState('rent');
  const { data: s } = useFetch<any>(`/api/admin/searches/stats?period=${period}&objective=${objective}`);
  const log = useFetch<any[]>('/api/admin/searches');
  const alerts = useFetch<any[]>('/api/admin/alerts');
  const cities = s ? s.byCity.slice(0, 8).map((c: any) => c.key) : [];
  const heatMax = s ? Math.max(1, ...s.heat.map((h: any) => h.count)) : 1;
  return (
    <>
      <Head title="Demande" sub="Ce que les gens cherchent vraiment : chaque filtre lancé depuis l'app, avec le numéro WhatsApp.">
        <Tabs value={objective} onChange={setObjective} items={[['rent', 'Location'], ['sale', 'Achat']]} />
        <Tabs value={period} onChange={setPeriod} items={[['7', '7 j'], ['30', '30 j'], ['365', '12 mois'], ['all', 'Tout']]} />
      </Head>
      {!s ? <Loading /> : (
        <>
          <div className="grid g3">
            <div className="card"><h3 style={{ fontSize: 16 }}>Types demandés</h3><div className="muted" style={{ fontSize: 12.5 }}>{fcfa(s.total)} recherches</div><Bars rows={s.byType.slice(0, 7).map((t: any) => ({ label: t.label, value: t.count }))} /></div>
            <div className="card"><h3 style={{ fontSize: 16 }}>Quartiers les plus demandés</h3><Bars rows={s.byZone.slice(0, 7).map((z: any) => ({ label: z.label.split(' · ')[0], value: z.count }))} total={s.total} /></div>
            <div className="card"><h3 style={{ fontSize: 16 }}>Budgets</h3><Bars rows={s.byBudget.map((b: any) => ({ label: b.label, value: b.count }))} /></div>
          </div>
          <div className="grid g2" style={{ marginTop: 14 }}>
            <div className="card" style={{ overflow: 'auto' }}>
              <h3 style={{ fontSize: 16, marginBottom: 10 }}>Commune × budget</h3>
              <table style={{ fontSize: 12.5 }}><thead><tr><th></th>{s.budgetOrder.map((b: string) => <th key={b} style={{ textAlign: 'center' }}>{b}</th>)}</tr></thead>
                <tbody>{cities.map((c: string) => (
                  <tr key={c}><td style={{ whiteSpace: 'nowrap' }}>{c.replace(/^Golfe \d · /, '')}</td>{s.budgetOrder.map((b: string) => {
                    const v = s.heat.find((h: any) => h.city === c && h.bucket === b)?.count || 0;
                    return <td key={b} style={{ textAlign: 'center', background: v ? `rgba(14,94,74,${0.12 + (v / heatMax) * 0.8})` : '#FAF7F1', color: v / heatMax > 0.5 ? '#fff' : 'var(--ink)', fontWeight: 600 }}>{v || ''}</td>;
                  })}</tr>))}</tbody></table>
            </div>
            <div className="card"><h3 style={{ fontSize: 16, marginBottom: 10 }}>Recherches par jour (30 j)</h3><Columns data={s.series} height={190} keys={[{ k: 'count', c: '#0E5E4A', l: 'Recherches' }]} /></div>
          </div>
        </>
      )}
      <div className="grid g2" style={{ marginTop: 14 }}>
        <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: 520 }}>
          <h3 style={{ fontSize: 16, padding: '16px 16px 4px' }}>Derniers filtres</h3>
          <table><tbody>{(log.data || []).slice(0, 40).map((l) => (
            <tr key={l.id}><td className="muted" style={{ whiteSpace: 'nowrap' }}>{dt(l.createdAt)}</td>
              <td>{[l.types.map((t: string) => TYPES[t] || t).join(', ') || 'Tous types', l.zone?.split(' (')[0] || 'Tout le Togo', l.budgetMin != null ? `${fcfa(l.budgetMin)}${l.budgetMax ? ` – ${fcfa(l.budgetMax)}` : ' +'} F` : null].filter(Boolean).join(' · ')}<div className="muted" style={{ fontSize: 12 }}>{l.results} résultat(s)</div></td>
              <td><a className="btn s sm" target="_blank" href={wa(l.whatsapp, 'Bonjour, c’est l’équipe Afé. Nous avons peut-être un bien pour vous.')}>{l.whatsapp}</a></td></tr>))}</tbody></table>
        </div>
        <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: 520 }}>
          <h3 style={{ fontSize: 16, padding: '16px 16px 4px' }}>Alertes actives ({alerts.data?.length ?? 0})</h3>
          {alerts.data && !alerts.data.length && <div className="empty">Aucune alerte enregistrée pour l'instant.</div>}
          <table><tbody>{(alerts.data || []).map((a) => (
            <tr key={a.id}><td>{a.objective === 'sale' ? 'Achat' : 'Location'} · {a.types.map((t: string) => TYPES[t]).join(', ') || 'Tous types'} · {a.zone || 'Tout le Togo'}{a.maxPrice ? ` · ≤ ${fcfa(a.maxPrice)} F` : ''}<div className="muted" style={{ fontSize: 12 }}>créée le {d(a.createdAt)} · {a.matches} bien(s) envoyé(s)</div></td>
              <td>{a.whatsapp}</td></tr>))}</tbody></table>
        </div>
      </div>
    </>
  );
}
