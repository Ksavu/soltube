'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { fmtCount, Profile, Video, VIDEO_SELECT } from '@/lib/data';
import { Grid } from '@/components/VideoCard';
import Avatar from '@/components/Avatar';
import Icon, { Check } from '@/components/Icon';
import TipDialog from '@/components/TipDialog';
import { useSubscribe } from '@/components/useSubscribe';
import { useAuth } from '@/components/Providers';

export default function Channel() {
  const { handle } = useParams<{ handle: string }>();
  const { user } = useAuth();
  const [p, setP] = useState<Profile | null | undefined>(undefined);
  const [list, setList] = useState<Video[] | null>(null);
  const [tip, setTip] = useState(false);
  const sub = useSubscribe(p?.id);
  useEffect(() => {
    sb().from('profiles').select('*').eq('handle', decodeURIComponent(handle).toLowerCase()).maybeSingle().then(({ data }) => {
      setP(data as Profile | null);
      if (data) sb().from('videos').select(VIDEO_SELECT).eq('creator_id', data.id).order('created_at', { ascending: false }).then(({ data: v }) => setList((v as Video[]) || []));
    });
  }, [handle]);
  if (p === undefined) return <p className="empty">Loading…</p>;
  if (!p) return <p className="empty">Channel not found.</p>;
  const mine = user?.id === p.id;
  return (
    <>
      <div className="ban" style={{ background: `linear-gradient(120deg, #1a1033, ${p.avatar_color})` }} />
      <div className="chh">
        <Avatar p={p} />
        <div>
          <h1>{p.display_name}{p.verified && <Check />}</h1>
          <p>@{p.handle} · {fmtCount(p.subscriber_count)} subscribers · {list?.length ?? 0} videos</p>
          {p.bio && <p style={{ maxWidth: 640, whiteSpace: 'pre-wrap' }}>{p.bio}</p>}
          <div className="row">
            {mine ? <Link className="pill" href="/settings"><Icon n="gear" />Edit channel</Link> : <>
              <button className={`sub ${sub.on ? 'on' : ''}`} onClick={sub.toggle}>{sub.on ? 'Subscribed' : 'Subscribe'}</button>
              <button className="tipb" onClick={() => setTip(true)}><Icon n="heart" />Tip</button>
              <Link className="pill" href={`/messages?to=${p.handle}`}><Icon n="msg" />Message</Link>
            </>}
          </div>
        </div>
      </div>
      <div className="tabs"><span>Videos</span></div>
      <Grid list={list} empty={mine ? 'Upload your first video from Create.' : 'No videos yet.'} />
      {tip && <TipDialog creator={p} onClose={() => setTip(false)} />}
    </>
  );
}
