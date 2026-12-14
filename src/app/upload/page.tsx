'use client';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/supabase';
import { CATEGORIES } from '@/lib/config';
import { MUSIC_GENRES } from '@/lib/genres';
import { Head, NeedAuth } from '@/components/Page';

type Meta = { duration: number; width: number; height: number; thumb: Blob | null };

/** Read duration/size from the file and grab a frame for the thumbnail. */
function inspect(file: File): Promise<Meta> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata'; v.muted = true; v.playsInline = true; v.src = url;
    v.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This browser can't read the video. Use MP4 (H.264) or WebM.")); };
    v.onloadedmetadata = () => { v.currentTime = Math.min(3, (v.duration || 1) / 3); };
    v.onseeked = () => {
      const c = document.createElement('canvas');
      const w = 640, h = Math.round((640 * (v.videoHeight || 360)) / (v.videoWidth || 640));
      c.width = w; c.height = Math.min(h, 640);
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => { URL.revokeObjectURL(url); resolve({ duration: v.duration, width: v.videoWidth, height: v.videoHeight, thumb: b }); }, 'image/jpeg', 0.82);
    };
  });
}

function put(url: string, body: Blob, type: string, onProgress?: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url); x.setRequestHeader('Content-Type', type);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    x.onload = () => (x.status < 300 ? resolve() : reject(new Error(`Upload failed (${x.status})`)));
    x.onerror = () => reject(new Error('Upload failed. Check your connection.'));
    x.send(body);
  });
}

export default function Upload() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [preview, setPreview] = useState('');
  const [f, setF] = useState({ title: '', description: '', category: 'music', genre: '' });
  const [progress, setProgress] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const busy = progress !== null;
  const prevUrl = useRef('');
  useEffect(() => () => { if (prevUrl.current) URL.revokeObjectURL(prevUrl.current); }, []);

  const choose = async (fl: File | undefined) => {
    setErr(''); setMeta(null); setFile(null);
    if (!fl) return;
    if (!['video/mp4', 'video/webm'].includes(fl.type)) return setErr('Use an MP4 (H.264) or WebM file.');
    try {
      const m = await inspect(fl);
      if (Math.max(m.width, m.height) > 1920) return setErr('Max resolution is 1080p (1920×1080). Export a smaller version.');
      if (m.duration > 4 * 3600) return setErr('Videos can be up to 4 hours long.');
      setFile(fl); setMeta(m);
      if (prevUrl.current) URL.revokeObjectURL(prevUrl.current);
      prevUrl.current = URL.createObjectURL(fl); setPreview(prevUrl.current);
      if (!f.title) setF((x) => ({ ...x, title: fl.name.replace(/\.[^.]+$/, '').slice(0, 100) }));
    } catch (e: any) { setErr(e.message); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!file || !meta) return;
    setErr(''); setProgress(0);
    try {
      const vid = await api<{ url: string; key: string }>('/api/upload-url', { kind: 'video', contentType: file.type, size: file.size });
      await put(vid.url, file, file.type, (p) => setProgress(p * 0.97));
      let thumbKey: string | null = null;
      if (meta.thumb) {
        const th = await api<{ url: string; key: string }>('/api/upload-url', { kind: 'thumb', contentType: 'image/jpeg', size: meta.thumb.size });
        await put(th.url, meta.thumb, 'image/jpeg'); thumbKey = th.key;
      }
      const r = await api<{ id: string }>('/api/videos', { ...f, genre: f.category === 'music' ? f.genre : null, objectKey: vid.key, thumbKey, duration: meta.duration, width: meta.width, height: meta.height });
      router.push(`/watch/${r.id}`);
    } catch (e: any) { setErr(e.message); setProgress(null); }
  };

  return (
    <>
      <Head title="Upload video" sub="MP4 (H.264) or WebM, up to 1080p." />
      <NeedAuth what="the upload page">
        <form className="form" onSubmit={submit}>
          <label>Video file<input type="file" accept="video/mp4,video/webm" disabled={busy} onChange={(e) => choose(e.target.files?.[0])} /></label>
          {preview && file && <div className="prev"><video src={preview} controls muted playsInline /></div>}
          <label>Title<input required maxLength={100} value={f.title} disabled={busy} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <label>Category<select value={f.category} disabled={busy} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          {f.category === 'music' && (
            <label>Genre<select value={f.genre} disabled={busy} onChange={(e) => setF({ ...f, genre: e.target.value })}>
              <option value="">Choose a genre</option>
              {Object.entries(MUSIC_GENRES).map(([fam, st]) => <optgroup key={fam} label={fam}>{st.map((s) => <option key={s}>{s}</option>)}</optgroup>)}
            </select></label>
          )}
          <label>Description<textarea rows={4} maxLength={5000} value={f.description} disabled={busy} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
          {progress !== null && <div><div className="prog"><i style={{ width: `${Math.round(progress * 100)}%` }} /></div><small>Uploading… {Math.round(progress * 100)}%</small></div>}
          {err && <p className="err">{err}</p>}
          <button className="go" disabled={!file || busy}>{busy ? 'Uploading…' : 'Publish'}</button>
          <p className="fine">Only upload videos you own or have the rights to. Music must be your own or licensed.</p>
        </form>
      </NeedAuth>
    </>
  );
}
