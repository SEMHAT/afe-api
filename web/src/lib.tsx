import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

const KEY = 'afe-equipe-session';
export type Staff = { id: number; name: string; email: string; role: 'admin' | 'agent' };
type Session = { token: string; admin: Staff } | null;

function load(): Session {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
}
let token: string | null = load()?.token || null;

export class ApiError extends Error { status: number; constructor(m: string, s: number) { super(m); this.status = s; } }

export async function api<T = any>(path: string, opts: { method?: string; body?: any; form?: FormData } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(path, { method: opts.method || (opts.body || opts.form ? 'POST' : 'GET'), headers, body: opts.form || (opts.body !== undefined ? JSON.stringify(opts.body) : undefined) });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) { localStorage.removeItem(KEY); token = null; location.href = '/equipe/'; }
  if (!res.ok) throw new ApiError(data.error || 'Erreur serveur', res.status);
  return data;
}

const Ctx = createContext<{ session: Session; signIn: (s: Session) => void; signOut: () => void; toast: (t: string) => void; todo: any; refreshTodo: () => void }>(null as any);
export const useApp = () => useContext(Ctx);

export function Provider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session>(load);
  const [msg, setMsg] = useState<string | null>(null);
  const [todo, setTodo] = useState<any>(null);
  const signIn = (s: Session) => { localStorage.setItem(KEY, JSON.stringify(s)); token = s!.token; setSession(s); };
  const signOut = () => { localStorage.removeItem(KEY); token = null; setSession(null); };
  const toast = useCallback((t: string) => { setMsg(t); setTimeout(() => setMsg(null), 2600); }, []);
  const refreshTodo = useCallback(() => { if (token) api('/api/admin/dashboard?period=30').then((d) => setTodo(d.todo)).catch(() => {}); }, []);
  useEffect(() => { if (session) { refreshTodo(); const t = setInterval(refreshTodo, 60000); return () => clearInterval(t); } }, [session, refreshTodo]);
  return <Ctx.Provider value={{ session, signIn, signOut, toast, todo, refreshTodo }}>{children}{msg && <div className="toast">{msg}</div>}</Ctx.Provider>;
}

export function useFetch<T = any>(path: string | null, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    setError(null);
    api<T>(path).then((d) => live && setData(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [path, n, ...deps]);
  return { data, error, reload: () => setN((x) => x + 1), setData };
}

// Image servie par l'API, avec le jeton (nécessaire pour les preuves privées)
export function AuthImg({ src, ...p }: React.ImgHTMLAttributes<HTMLImageElement>) {
  const [url, setUrl] = useState<string | undefined>(src?.startsWith('http') ? src : undefined);
  useEffect(() => {
    if (!src || src.startsWith('http')) { setUrl(src); return; }
    let u: string | null = null;
    fetch(src, { headers: token ? { Authorization: `Bearer ${token}` } : {} }).then((r) => r.blob()).then((b) => { u = URL.createObjectURL(b); setUrl(u); }).catch(() => {});
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [src]);
  return <img {...p} src={url} />;
}

export async function downloadPrivate(src: string, fallbackName = 'document') {
  const r = await fetch(src, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!r.ok) throw new Error('Téléchargement impossible');
  const cd = r.headers.get('content-disposition') || '';
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd);
  const name = m ? decodeURIComponent(m[1]) : fallbackName;
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function openPrivate(src: string) {
  const r = await fetch(src, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const b = await r.blob();
  window.open(URL.createObjectURL(b), '_blank');
}

export const fcfa = (v: number | null | undefined) => (v == null ? '—' : Number(v).toLocaleString('fr-FR').replace(/ /g, ' '));
export const dt = (s: string) => new Date(s).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const d = (s: string) => new Date(s).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
export const ago = (s: string) => {
  const m = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (m < 60) return `il y a ${Math.max(m, 1)} min`;
  if (m < 1440) return `il y a ${Math.round(m / 60)} h`;
  return `il y a ${Math.round(m / 1440)} j`;
};
export const wa = (phone: string, text = '') => `https://wa.me/${phone.replace(/\D/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

export const STATUS: Record<string, [string, string]> = {
  draft: ['Brouillon', ''], pending: ['À valider', 'b-y'], to_fix: ['À corriger', 'b-r'], published: ['En ligne', 'b-g'],
  reserved: ['Réservé', 'b-d'], occupied: ['Occupé', ''], sold: ['Vendu', ''], archived: ['Archivé', ''],
};
export const RESA: Record<string, [string, string]> = { new: ['Nouvelle', 'b-y'], in_progress: ['En cours', 'b-g'], done: ['Traitée', ''], cancelled: ['Annulée', 'b-r'] };
export const TYPES: Record<string, string> = { chambre: 'Chambre', chambre_salon: 'Chambre-salon', appartement: 'Appartement', maison: 'Maison / villa', boutique: 'Boutique', bureau: 'Bureau', entrepot: 'Entrepôt', terrain: 'Terrain' };

export const Badge = ({ s, map = STATUS }: { s: string; map?: Record<string, [string, string]> }) => { const [l, c] = map[s] || [s, '']; return <span className={`badge ${c}`}>{l}</span>; };
export const Tabs = ({ items, value, onChange }: { items: [string, string][]; value: string; onChange: (v: string) => void }) => (
  <div className="tabs">{items.map(([k, l]) => <button key={k} className={k === value ? 'on' : ''} onClick={() => onChange(k)}>{l}</button>)}</div>
);
export const Head = ({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) => (
  <div className="head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="row wrap">{children}</div></div>
);
export const Loading = () => <div className="empty">Chargement…</div>;
export const Bars = ({ rows, total }: { rows: { label: string; value: number }[]; total?: number }) => {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const t = total || rows.reduce((a, r) => a + r.value, 0) || 1;
  return <div className="bars">{rows.map((r) => (
    <div className="r" key={r.label}><span title={r.label} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.label}</span>
      <div className="t"><div className="f" style={{ width: `${(r.value / max) * 100}%` }} /></div><b style={{ textAlign: 'right' }}>{Math.round((r.value / t) * 100)} %</b></div>))}</div>;
};
export function Columns({ data, height = 120, keys }: { data: any[]; height?: number; keys: { k: string; c: string; l: string }[] }) {
  const max = Math.max(1, ...data.flatMap((x) => keys.map((k) => x[k.k])));
  const w = 100 / data.length;
  return (
    <div>
      <svg viewBox={`0 0 100 ${height / 3}`} preserveAspectRatio="none" style={{ width: '100%', height }}>
        {data.map((x, i) => keys.map((k, j) => {
          const h = (x[k.k] / max) * (height / 3 - 2);
          const bw = (w * 0.7) / keys.length;
          return <rect key={`${i}-${j}`} x={i * w + w * 0.15 + j * bw} y={height / 3 - h} width={bw} height={h} rx={0.6} fill={k.c}><title>{`${x.day} · ${k.l} : ${x[k.k]}`}</title></rect>;
        }))}
      </svg>
      <div className="row sp muted" style={{ fontSize: 11.5 }}><span>{data[0]?.day?.slice(5).split('-').reverse().join('/')}</span><span className="row">{keys.map((k) => <span key={k.k} className="row" style={{ gap: 5 }}><i style={{ width: 9, height: 9, borderRadius: 3, background: k.c, display: 'inline-block' }} />{k.l}</span>)}</span><span>{data.at(-1)?.day?.slice(5).split('-').reverse().join('/')}</span></div>
    </div>
  );
}
