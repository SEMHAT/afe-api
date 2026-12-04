import { useEffect, useState } from 'react';
import { Head, Loading, api, useApp, useFetch } from '../lib';

export default function Settings() {
  const { data } = useFetch<any>('/api/admin/settings');
  const { toast, refreshTodo, todo } = useApp();
  const [s, setS] = useState<any>(null);
  useEffect(() => { if (data) setS(data); }, [data]);
  if (!s) return <Loading />;
  const save = async () => {
    try {
      await api('/api/admin/settings', { method: 'PUT', body: { teamWhatsapp: s.teamWhatsapp, teamEmail: s.teamEmail || undefined, minRentBudget: s.minRentBudget, reservationAutoMessage: s.reservationAutoMessage, prices: s.prices, social: s.social } });
      toast('Réglages enregistrés');
    } catch (e: any) { toast(e.message); }
  };
  const purge = async () => {
    if (!window.confirm('Supprimer définitivement toutes les annonces, propriétaires, réservations et recherches d’exemple ? Les vraies données ne sont pas touchées.')) return;
    await api('/api/admin/demo', { method: 'DELETE' }); toast('Données d’exemple supprimées'); refreshTodo();
  };
  const price = (k: string, l: string) => <div><label className="label">{l}</label><input type="number" value={s.prices[k]} onChange={(e) => setS({ ...s, prices: { ...s.prices, [k]: Number(e.target.value) } })} /></div>;
  return (
    <>
      <Head title="Réglages"><button className="btn p" onClick={save}>Enregistrer</button></Head>
      <div className="grid g2">
        <div className="card col">
          <h3 style={{ fontSize: 16 }}>Contact de l'équipe</h3>
          <div><label className="label">Numéro WhatsApp de l'équipe</label><input value={s.teamWhatsapp} onChange={(e) => setS({ ...s, teamWhatsapp: e.target.value })} /></div>
          <div><label className="label">Email de l'équipe (copie des réservations)</label><input type="email" value={s.teamEmail || ''} onChange={(e) => setS({ ...s, teamEmail: e.target.value })} /></div>
          <div><label className="label">Message automatique au client après réservation</label><textarea rows={4} value={s.reservationAutoMessage} onChange={(e) => setS({ ...s, reservationAutoMessage: e.target.value })} /><div className="muted" style={{ fontSize: 12 }}>{'{prenom}'} et {'{bien}'} sont remplacés automatiquement.</div></div>
        </div>
        <div className="card col">
          <h3 style={{ fontSize: 16 }}>Tarifs (FCFA)</h3>
          <div className="grid g2">{price('reservationRent', 'Frais de réservation · location')}{price('reservationSale', 'Frais de réservation · vente')}{price('boost7', 'Mise en avant 7 jours')}{price('boost30', 'Mise en avant 30 jours')}</div>
          <div><label className="label">Budget minimum de location affiché</label><input type="number" value={s.minRentBudget} onChange={(e) => setS({ ...s, minRentBudget: Number(e.target.value) })} /></div>
          <div className="muted" style={{ fontSize: 13 }}>Paiement en ligne : {s.paymentsMode ? (s.paymentsMode === 'live' ? 'FedaPay en production' : 'FedaPay en mode test') : 'pas encore connecté (voir Paiements)'}.</div>
        </div>
        <div className="card col">
          <h3 style={{ fontSize: 16 }}>Réseaux sociaux (pied de page du site)</h3>
          {[['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['linkedin', 'LinkedIn'], ['x', 'X (Twitter)'], ['youtube', 'YouTube']].map(([k, l]) => (
            <div key={k}><label className="label">{l}</label><input placeholder={`https://…`} value={s.social?.[k] || ''} onChange={(e) => setS({ ...s, social: { ...(s.social || {}), [k]: e.target.value } })} /></div>
          ))}
          <div className="muted" style={{ fontSize: 12 }}>Laisse vide pour masquer l’icône. Les liens apparaissent tout de suite sur afe.eledji.com.</div>
        </div>
        <div className="card" style={{ borderColor: '#F1C9BF' }}>
          <h3 style={{ fontSize: 16 }}>Données d'exemple</h3>
          <p className="muted">{todo?.demo_properties || 0} annonces d'exemple (marquées « Annonce exemple ») servent à la démonstration. Supprime-les le jour du lancement.</p>
          <button className="btn d" onClick={purge} disabled={!todo?.demo_properties}>Supprimer les données d'exemple</button>
        </div>
      </div>
    </>
  );
}
