import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Head, Loading, ago, api, dt, openPrivate, useApp, useFetch } from '../lib';

export default function Messages() {
  const { ownerId } = useParams();
  const { data: convs, reload: reloadList } = useFetch<any[]>('/api/admin/conversations');
  const nav = useNavigate();
  return (
    <>
      <Head title="Messages" sub="Conversations avec les propriétaires (messagerie de l'app)." />
      <div className="grid" style={{ gridTemplateColumns: 'minmax(260px,340px) minmax(0,1fr)' }}>
        <div className="card" style={{ padding: 6, maxHeight: '72vh', overflow: 'auto' }}>
          {!convs ? <Loading /> : !convs.length ? <div className="empty">Aucune conversation.</div> : convs.map((c) => (
            <button key={c.owner.id} onClick={() => nav(`/messages/${c.owner.id}`)} className="row" style={{ width: '100%', textAlign: 'left', border: 0, background: String(c.owner.id) === ownerId ? '#F4EEE3' : 'none', borderRadius: 12, padding: 10 }}>
              <div style={{ width: 38, height: 38, borderRadius: 19, background: 'var(--s)', display: 'grid', placeItems: 'center', fontWeight: 800, flex: 'none' }}>{c.owner.name.split(' ').map((w: string) => w[0]).slice(0, 2).join('')}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row sp"><b>{c.owner.name}</b><span className="muted" style={{ fontSize: 11.5 }}>{ago(c.last.at)}</span></div>
                <div className="muted" style={{ fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: c.unread ? 700 : 400, color: c.unread ? 'var(--ink)' : undefined }}>{c.last.sender === 'admin' ? 'Vous : ' : ''}{c.last.body}</div>
              </div>
              {c.unread ? <span className="badge b-r">{c.unread}</span> : null}
            </button>
          ))}
        </div>
        <div className="card">{ownerId ? <Thread ownerId={ownerId} onSent={reloadList} /> : <div className="empty">Choisis une conversation.</div>}</div>
      </div>
    </>
  );
}

function Thread({ ownerId, onSent }: { ownerId: string; onSent: () => void }) {
  const { data, reload } = useFetch<any[]>(`/api/admin/conversations/${ownerId}`);
  const owner = useFetch<any>(`/api/admin/owners/${ownerId}`);
  const { refreshTodo, toast } = useApp();
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView(); refreshTodo(); }, [data]);
  const send = async () => {
    if (!text.trim()) return;
    try { await api(`/api/admin/conversations/${ownerId}`, { body: { body: text.trim() } }); setText(''); reload(); onSent(); } catch (e: any) { toast(e.message); }
  };
  return (
    <>
      {owner.data && <div className="row sp" style={{ marginBottom: 10 }}><Link to={`/proprietaires/${ownerId}`}><b style={{ fontSize: 16 }}>{owner.data.firstNames} {owner.data.lastName}</b> <span className="badge b-g">{owner.data.code}</span></Link><span className="muted">{owner.data.phone}</span></div>}
      <div className="chat">
        {!data ? <Loading /> : data.map((m) => (
          <div key={m.id} className={`msg${m.sender === 'admin' ? ' me' : ''}`}>
            {m.body}
            {m.attachment && <div><button className="btn s sm" style={{ marginTop: 6 }} onClick={() => openPrivate(m.attachment.url)}>📎 Pièce jointe</button></div>}
            <div style={{ fontSize: 11, opacity: 0.7, marginTop: 4 }}>{dt(m.createdAt)}{m.property ? ` · ${m.property.title}` : ''}</div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Écrire au propriétaire…" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <button className="btn p" onClick={send}>Envoyer</button>
      </div>
    </>
  );
}
