import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { marked } from 'marked';
import { Head, Loading, api, d, dt, downloadPrivate, openPrivate, useApp, useFetch } from '../lib';
import { Icon } from '../icons';

const CATS = ['Projet', 'Marché & stratégie', 'Produit', 'Identité visuelle', 'Technique', 'Opérations', 'Juridique', 'Finances', 'Divers'];
const size = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(b / 1024))} Ko`);
const ext = (doc: any) => (doc.kind === 'text' ? 'TXT' : (doc.filename?.split('.').pop() || 'FIC').toUpperCase().slice(0, 4));
const extColor = (e: string) => ({ TXT: '#0E5E4A', DOCX: '#2B579A', DOC: '#2B579A', PDF: '#C8553D', XLSX: '#217346', XLS: '#217346', CSV: '#217346', PPTX: '#C4512F', PNG: '#8A5A00', JPG: '#8A5A00', JPEG: '#8A5A00', WEBP: '#8A5A00', ZIP: '#15201C' } as any)[e] || '#64716B';
// Rendu du texte : on retire toute balise HTML écrite à la main (seul le markdown est interprété)
const render = (md: string) => marked.parse((md || '').replace(/<[^>]*>/g, ''), { async: false }) as string;

export default function Documents() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const { data, reload } = useFetch<any>(`/api/admin/documents?q=${encodeURIComponent(q)}`);
  const { session, toast } = useApp();
  const nav = useNavigate();
  const file = useRef<HTMLInputElement>(null);
  const pack = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [newCat, setNewCat] = useState('Divers');
  const admin = session?.admin.role === 'admin';

  const items = useMemo(() => (data?.items || []).filter((x: any) => !cat || x.category === cat), [data, cat]);
  const groups = useMemo(() => {
    const g: Record<string, any[]> = {};
    items.forEach((x: any) => (g[x.category] ||= []).push(x));
    return Object.entries(g).sort(([a], [b]) => (CATS.indexOf(a) + 100) % 109 - (CATS.indexOf(b) + 100) % 109);
  }, [items]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        const fd = new FormData(); fd.append('file', f); fd.append('category', cat || newCat);
        await api('/api/admin/documents/upload', { form: fd });
      }
      toast(`${files.length} fichier(s) ajouté(s)`); reload();
    } catch (e: any) { toast(e.message); } finally { setBusy(false); if (file.current) file.current.value = ''; }
  };
  const importPack = async (files: FileList | null) => {
    if (!files?.[0]) return;
    setBusy(true);
    try { const fd = new FormData(); fd.append('file', files[0]); const r = await api('/api/admin/documents/import', { form: fd }); toast(`${r.created} document(s) importé(s)${r.skipped ? `, ${r.skipped} déjà présent(s)` : ''}`); reload(); }
    catch (e: any) { toast(e.message); } finally { setBusy(false); if (pack.current) pack.current.value = ''; }
  };
  const createText = async () => {
    const title = window.prompt('Titre du nouveau document');
    if (!title) return;
    try { const r = await api('/api/admin/documents', { body: { title, category: cat || newCat, content: `# ${title}\n\n` } }); nav(`/documents/${r.id}?edit=1`); } catch (e: any) { toast(e.message); }
  };

  return (
    <>
      <Head title="Documents" sub="Tous les documents du projet, partagés par l’équipe : lire, modifier, télécharger, déposer.">
        <input placeholder="Rechercher dans les documents…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 260 }} />
        <select value={newCat} onChange={(e) => setNewCat(e.target.value)} style={{ width: 170 }} title="Rubrique des nouveaux documents">{CATS.map((c) => <option key={c}>{c}</option>)}</select>
        <button className="btn s" onClick={createText}><Icon n="edit" s={16} />Nouveau texte</button>
        <input ref={file} type="file" multiple hidden onChange={(e) => upload(e.target.files)} />
        <button className="btn p" disabled={busy} onClick={() => file.current?.click()}><Icon n="upload" s={16} />{busy ? 'Envoi…' : 'Déposer des fichiers'}</button>
      </Head>
      <div className="tabs" style={{ marginBottom: 16 }}>
        <button className={!cat ? 'on' : ''} onClick={() => setCat('')}>Tout · {data?.items.length ?? 0}</button>
        {(data?.categories || []).map((c: any) => <button key={c.category} className={cat === c.category ? 'on' : ''} onClick={() => setCat(c.category)}>{c.category} · {c.n}</button>)}
      </div>
      {!data ? <Loading /> : !data.items.length && !q ? (
        <div className="card empty">
          <h3 style={{ fontSize: 18, color: 'var(--ink)', marginBottom: 8 }}>Aucun document pour l’instant</h3>
          <p>Importe le pack de documents du projet (fichier <b>Afe-documents.zip</b>) ou dépose tes propres fichiers.</p>
          {admin && <><input ref={pack} type="file" accept=".zip" hidden onChange={(e) => importPack(e.target.files)} /><button className="btn p" style={{ marginTop: 12 }} disabled={busy} onClick={() => pack.current?.click()}>Importer le pack de documents (.zip)</button></>}
        </div>
      ) : (
        <div className="col" style={{ gap: 22 }}>
          {groups.map(([g, list]) => (
            <div key={g}>
              <h3 style={{ fontSize: 15, marginBottom: 10, color: 'var(--mut)', textTransform: 'uppercase', letterSpacing: '.06em' }}>{g}</h3>
              <div className="doc-grid">{list.map((x: any) => {
                const e = ext(x);
                return (
                  <Link to={`/documents/${x.id}`} key={x.id} className="doc">
                    <div className="row" style={{ alignItems: 'flex-start' }}><span className="ext" style={{ background: extColor(e) }}>{e}</span>
                      <div style={{ minWidth: 0 }}><b style={{ display: 'block' }}>{x.pinned ? '📌 ' : ''}{x.title}</b><span className="muted" style={{ fontSize: 12.5 }}>{x.description}</span></div></div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 'auto' }}>v{x.version} · {size(x.size)} · {d(x.updatedAt)}{x.updatedBy ? ` · ${x.updatedBy}` : ''}</div>
                  </Link>
                );
              })}</div>
            </div>
          ))}
          {admin && <div className="muted" style={{ fontSize: 13 }}><input ref={pack} type="file" accept=".zip" hidden onChange={(e) => importPack(e.target.files)} /><button className="btn s sm" disabled={busy} onClick={() => pack.current?.click()}>Importer un pack .zip</button> Les documents déjà présents (même titre) ne sont pas dupliqués.</div>}
        </div>
      )}
    </>
  );
}

export function DocumentPage() {
  const { id } = useParams();
  const { data: doc, reload } = useFetch<any>(`/api/admin/documents/${id}`);
  const { toast, session } = useApp();
  const nav = useNavigate();
  const [edit, setEdit] = useState(new URLSearchParams(location.search).get('edit') === '1');
  const [text, setText] = useState<string | null>(null);
  const [meta, setMeta] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  if (!doc) return <Loading />;
  const content = text ?? doc.content ?? '';
  const m = meta ?? { title: doc.title, category: doc.category, description: doc.description || '' };
  const base = `/api/admin/documents/${doc.id}`;
  const dl = (q = '') => downloadPrivate(`${base}/download${q}`, doc.filename || doc.title).catch((e) => toast(e.message));
  const save = async () => {
    setSaving(true);
    try {
      await api(base, { method: 'PATCH', body: { title: m.title, category: m.category, description: m.description, ...(doc.kind === 'text' ? { content } : {}) } });
      toast('Enregistré · l’ancienne version est conservée'); setEdit(false); setText(null); setMeta(null); reload();
    } catch (e: any) { toast(e.message); } finally { setSaving(false); }
  };
  const newVersion = async (files: FileList | null) => {
    if (!files?.[0]) return;
    const fd = new FormData(); fd.append('file', files[0]);
    try { await api(`${base}/upload`, { form: fd }); toast('Nouvelle version déposée'); reload(); } catch (e: any) { toast(e.message); }
  };
  const isImg = /^image\//.test(doc.mime || '');
  return (
    <>
      <div className="row sp no-print" style={{ marginBottom: 12 }}>
        <button className="btn s sm" onClick={() => nav('/documents')}><Icon n="back" s={15} />Documents</button>
        <div className="row wrap">
          {doc.kind === 'text' ? <>
            <button className="btn p sm" onClick={() => dl('?format=docx')}><Icon n="download" s={15} />Word (.docx)</button>
            <button className="btn s sm" onClick={() => window.print()}>PDF / Imprimer</button>
            <button className="btn s sm" onClick={() => dl('?format=md')}>Markdown</button>
          </> : <button className="btn p sm" onClick={() => dl()}><Icon n="download" s={15} />Télécharger</button>}
          {!edit && <button className="btn s sm" onClick={() => setEdit(true)}><Icon n="edit" s={15} />Modifier</button>}
          {doc.kind === 'file' && <><input ref={file} type="file" hidden onChange={(e) => newVersion(e.target.files)} /><button className="btn s sm" onClick={() => file.current?.click()}><Icon n="upload" s={15} />Nouvelle version</button></>}
          <button className="btn s sm" onClick={async () => { await api(base, { method: 'PATCH', body: { pinned: !doc.pinned } }); reload(); }}>{doc.pinned ? 'Désépingler' : 'Épingler'}</button>
          {session?.admin.role === 'admin' && <button className="btn d sm" onClick={async () => { if (!window.confirm(`Supprimer « ${doc.title} » et tout son historique ? Cette action est définitive.`)) return; await api(base, { method: 'DELETE' }); nav('/documents'); }}>Supprimer</button>}
        </div>
      </div>

      {edit ? (
        <div className="card col">
          <div className="grid g3">
            <div><label className="label">Titre</label><input value={m.title} onChange={(e) => setMeta({ ...m, title: e.target.value })} /></div>
            <div><label className="label">Rubrique</label><select value={m.category} onChange={(e) => setMeta({ ...m, category: e.target.value })}>{[...new Set([...CATS, m.category])].map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className="label">Description</label><input value={m.description} onChange={(e) => setMeta({ ...m, description: e.target.value })} /></div>
          </div>
          {doc.kind === 'text' && (
            <div className="editor">
              <div><label className="label">Texte (# titre, ## sous-titre, **gras**, - liste, | tableau |)</label><textarea value={content} onChange={(e) => setText(e.target.value)} /></div>
              <div><label className="label">Aperçu</label><div className="md" style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 16, minHeight: '62vh', overflow: 'auto', background: '#fff' }} dangerouslySetInnerHTML={{ __html: render(content) }} /></div>
            </div>
          )}
          <div className="row"><button className="btn p" disabled={saving} onClick={save}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button><button className="btn s" onClick={() => { setEdit(false); setText(null); setMeta(null); }}>Annuler</button></div>
        </div>
      ) : (
        <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) 280px', alignItems: 'start' }}>
          <div className="card">
            {doc.kind === 'text' ? <div className="md" dangerouslySetInnerHTML={{ __html: render(content) }} /> : (
              <div className="col">
                <h1 style={{ fontSize: 24 }}>{doc.title}</h1>
                <div className="muted">{doc.filename} · {size(doc.size)}</div>
                {doc.description && <p>{doc.description}</p>}
                {isImg ? <button className="btn s" onClick={() => openPrivate(`${base}/download`)}>Ouvrir l’image en grand</button> : <p className="muted">Aperçu non disponible pour ce type de fichier : télécharge-le pour l’ouvrir (Word, Excel, PDF…). Pour le modifier, dépose ensuite une nouvelle version.</p>}
              </div>
            )}
          </div>
          <div className="card no-print" style={{ fontSize: 13.5 }}>
            <h3 style={{ fontSize: 15, marginBottom: 8 }}>Informations</h3>
            <div className="col" style={{ gap: 6 }}>
              <div><span className="muted">Rubrique :</span> {doc.category}</div>
              <div><span className="muted">Version :</span> {doc.version}</div>
              <div><span className="muted">Modifié :</span> {dt(doc.updatedAt)}{doc.updatedBy ? ` par ${doc.updatedBy}` : ''}</div>
              <div><span className="muted">Créé :</span> {d(doc.createdAt)}{doc.createdBy ? ` par ${doc.createdBy}` : ''}</div>
            </div>
            <h3 style={{ fontSize: 15, margin: '16px 0 8px' }}>Historique</h3>
            {!doc.versions.length ? <div className="muted">Aucune ancienne version.</div> : doc.versions.map((v: any) => (
              <div key={v.id} style={{ padding: '8px 0', borderTop: '1px solid #F2ECE1' }}>
                <b>v{v.version}</b> · {dt(v.created_at)}{v.by ? ` · ${v.by}` : ''}{v.note && <div className="muted">{v.note}</div>}
                <div className="row" style={{ gap: 6, marginTop: 4 }}>
                  <button className="btn s sm" onClick={() => dl(`?version=${v.id}${doc.kind === 'text' ? '&format=docx' : ''}`)}>Télécharger</button>
                  <button className="btn s sm" onClick={async () => { if (!window.confirm(`Revenir à la version ${v.version} ? La version actuelle sera gardée dans l’historique.`)) return; await api(`${base}/versions/${v.id}/restore`, { method: 'POST' }); toast('Version restaurée'); reload(); }}>Restaurer</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
