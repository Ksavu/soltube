'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, sb } from '@/lib/supabase';
import { fmtCount, timeAgo, Video, VIDEO_SELECT } from '@/lib/data';
import { catName } from '@/lib/config';
import { Thumb } from '@/components/VideoCard';
import Icon from '@/components/Icon';
import { Head, NeedAuth } from '@/components/Page';
import { useAuth, useToast } from '@/components/Providers';

export default function Studio() {
  const { user } = useAuth();
  const toast = useToast();
  const [list, setList] = useState<Video[] | null>(null);
  const load = () => user && sb().from('videos').select(VIDEO_SELECT).eq('creator_id', user.id).order('created_at', { ascending: false }).then(({ data }) => setList((data as Video[]) || []));
  useEffect(() => { load(); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  const del = async (v: Video) => {
    if (!window.confirm(`Delete “${v.title}”? This cannot be undone.`)) return;
    try { await api('/api/videos', { id: v.id }, 'DELETE'); toast('Video deleted'); load(); } catch (e: any) { toast(e.message); }
  };
  return (
    <>
      <Head title="Your videos"><Link className="tipb" href="/upload" style={{ textDecoration: 'none', marginTop: 12 }}><Icon n="up" />Upload video</Link></Head>
      <NeedAuth what="your videos">
        {!list ? <p className="empty">Loading…</p> : !list.length ? <p className="empty">You haven't uploaded anything yet.</p> : (
          <ul className="list" style={{ maxWidth: 1000 }}>
            {list.map((v) => (
              <li key={v.id}>
                <Link href={`/watch/${v.id}`} style={{ width: 160, flex: 'none' }}><Thumb v={v} /></Link>
                <div><b>{v.title}</b><br /><small>{catName(v.category)}{v.genre ? ` · ${v.genre}` : ''} · {fmtCount(v.views)} views · {v.like_count} likes · {timeAgo(v.created_at)}</small></div>
                <button className="ib" aria-label="Delete video" onClick={() => del(v)}><Icon n="trash" /></button>
              </li>
            ))}
          </ul>
        )}
      </NeedAuth>
    </>
  );
}
