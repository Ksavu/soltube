'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { CATEGORIES } from '@/lib/config';
import { MUSIC_GENRES } from '@/lib/genres';
import { cleanQuery, Video, VIDEO_SELECT } from '@/lib/data';
import { Grid } from '@/components/VideoCard';
import Icon from '@/components/Icon';

function GenrePicker({ genre, pick }: { genre: string | null; pick: (g: string | null) => void }) {
  const [f, setF] = useState('');
  const s = f.toLowerCase();
  return (
    <details className="gp">
      <summary>{genre || 'All genres & styles'} ▾</summary>
      <div className="gpan">
        <input type="search" placeholder="Find a genre or style" value={f} onChange={(e) => setF(e.target.value)} />
        <button onClick={() => pick(null)}>All genres & styles</button>
        {Object.entries(MUSIC_GENRES).map(([fam, styles]) => {
          const shown = styles.filter((x) => !s || x.toLowerCase().includes(s));
          if (!shown.length) return null;
          return (
            <details key={fam} open={!!s}>
              <summary>{fam}</summary>
              {shown.map((x) => <button key={x} className={genre === x ? 'on' : ''} onClick={() => pick(x)}>{x}</button>)}
            </details>
          );
        })}
      </div>
    </details>
  );
}

function Home() {
  const sp = useSearchParams();
  const router = useRouter();
  const cat = sp.get('cat') || 'all';
  const genre = sp.get('genre');
  const q = sp.get('q') || '';
  const [list, setList] = useState<Video[] | null>(null);

  useEffect(() => {
    setList(null);
    let query = sb().from('videos').select(VIDEO_SELECT).order('created_at', { ascending: false }).limit(48);
    if (cat !== 'all' && cat !== 'new') query = query.eq('category', cat);
    if (cat === 'music' && genre) query = query.eq('genre', genre);
    const cq = cleanQuery(q);
    if (cq) query = query.or(`title.ilike.%${cq}%,genre.ilike.%${cq}%,description.ilike.%${cq}%`);
    query.then(({ data }) => setList((data as Video[]) || []));
  }, [cat, genre, q]);

  const go = (c: string, g?: string | null) => router.push(c === 'all' ? '/' : `/?cat=${c}${g ? `&genre=${encodeURIComponent(g)}` : ''}`);
  const chips = [['all', 'All'], ...CATEGORIES.map((c) => [c.id, c.name]), ['new', 'Recently uploaded']];

  return (
    <>
      <div className="chips">
        <div className="chiprow">{chips.map(([id, n]) => <button key={id} className={`chip ${cat === id ? 'on' : ''}`} onClick={() => go(id)}>{n}</button>)}</div>
        {cat === 'music' && <GenrePicker genre={genre} pick={(g) => go('music', g)} />}
      </div>
      {q ? <h2 className="sec">Results for “{q}”</h2> : cat === 'music' && !genre ? (
        <section className="hero"><div><small>MUSIC ON SOLTUBE</small><h1>Find your<br /><em>frequency.</em></h1><p>New music videos and live sets from independent artists.</p><Link className="wbtn" href="/upload" style={{ textDecoration: 'none' }}><Icon n="up" />Upload your music</Link></div></section>
      ) : cat === 'all' ? (
        <div className="promo"><Icon n="heart" /><strong>Creators keep 95% of every tip.</strong><span>Paid in USDC, straight to their wallet.</span><Link href="/tips">How tips work</Link></div>
      ) : genre ? <h2 className="sec">{genre}</h2> : null}
      <Grid list={list} empty={q ? 'No videos match your search.' : 'No videos here yet. Be the first to upload.'} />
    </>
  );
}

export default function Page() { return <Suspense><Home /></Suspense>; }
