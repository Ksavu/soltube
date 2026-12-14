'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { sb } from '@/lib/supabase';
import { catName, media } from '@/lib/config';
import { fmtCount, timeAgo, Video, VIDEO_SELECT } from '@/lib/data';
import { meta, Thumb } from '@/components/VideoCard';
import Avatar from '@/components/Avatar';
import Icon, { Check } from '@/components/Icon';
import TipDialog from '@/components/TipDialog';
import { useSubscribe } from '@/components/useSubscribe';
import { useAuth, useToast } from '@/components/Providers';

type Comment = { id: string; body: string; created_at: string; user_id: string; author: { handle: string; display_name: string; avatar_color: string } };

export default function Watch() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const [v, setV] = useState<Video | null | undefined>(undefined);
  const [next, setNext] = useState<Video[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [liked, setLiked] = useState(false), [saved, setSaved] = useState(false);
  const [audio, setAudio] = useState(false);
  const [tip, setTip] = useState(false);
  const [text, setText] = useState('');
  const counted = useRef<string | null>(null);
  const sub = useSubscribe(v?.creator_id);

  useEffect(() => {
    setV(undefined); window.scrollTo(0, 0);
    sb().from('videos').select(VIDEO_SELECT).eq('id', id).maybeSingle().then(({ data }) => {
      const vid = data as Video | null; setV(vid);
      if (!vid) return;
      sb().from('videos').select(VIDEO_SELECT).neq('id', id).eq('category', vid.category).order('views', { ascending: false }).limit(16)
        .then(({ data: n }) => setNext((n as Video[]) || []));
    });
    sb().from('comments').select('id, body, created_at, user_id, author:profiles!comments_user_id_fkey(handle, display_name, avatar_color)').eq('video_id', id).order('created_at', { ascending: false }).limit(100)
      .then(({ data }) => setComments((data as any) || []));
  }, [id]);

  useEffect(() => {
    if (!user) { setLiked(false); setSaved(false); return; }
    sb().from('likes').select('video_id').eq('user_id', user.id).eq('video_id', id).maybeSingle().then(({ data }) => setLiked(!!data));
    sb().from('saves').select('video_id').eq('user_id', user.id).eq('video_id', id).maybeSingle().then(({ data }) => setSaved(!!data));
  }, [user, id]);

  const onPlay = () => {
    if (counted.current === id) return;
    counted.current = id;
    sb().rpc('record_view', { p_video: id }).then(() => {});
  };
  const toggleRow = async (table: 'likes' | 'saves', state: boolean, set: (b: boolean) => void) => {
    if (!user) return toast('Sign in first');
    set(!state);
    if (table === 'likes' && v) setV({ ...v, like_count: v.like_count + (state ? -1 : 1) });
    const t = sb().from(table);
    const { error } = state ? await t.delete().eq('user_id', user.id).eq('video_id', id) : await t.insert({ user_id: user.id, video_id: id });
    if (error) { set(state); toast(error.message); }
    else if (table === 'saves' && !state) toast('Saved');
  };
  const share = () => navigator.clipboard?.writeText(location.href).then(() => toast('Link copied'), () => toast('Copy the link from the address bar'));
  const comment = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return toast('Sign in to comment');
    const body = text.trim(); if (!body) return;
    const { data, error } = await sb().from('comments').insert({ video_id: id, user_id: user.id, body })
      .select('id, body, created_at, user_id, author:profiles!comments_user_id_fkey(handle, display_name, avatar_color)').single();
    if (error) return toast(error.message);
    setComments([data as any, ...comments]); setText('');
  };
  const delComment = async (c: Comment) => {
    const { error } = await sb().from('comments').delete().eq('id', c.id);
    if (!error) setComments(comments.filter((x) => x.id !== c.id));
  };

  if (v === undefined) return <p className="empty">Loading…</p>;
  if (v === null) return <p className="empty">This video doesn't exist or was removed.</p>;
  const c = v.creator!;
  const isMusic = v.category === 'music';
  const art = v.thumb_key ? media(v.thumb_key) : '/hero.jpg';

  return (
    <div className="wt">
      <div>
        <div className="pl">
          <video key={v.id} src={media(v.object_key)} poster={v.thumb_key ? media(v.thumb_key) : undefined} controls playsInline autoPlay onPlay={onPlay} />
          {isMusic && audio && (
            <div className="ao" style={{ backgroundImage: `url(${art})` }}>
              <div><img src={art} alt="" /><div className="bars"><i /><i /><i /><i /><i /></div><p>Audio only</p></div>
            </div>
          )}
        </div>
        <h1>{v.title}</h1>
        <div className="row">
          <div className="who"><Avatar p={c} /><div><Link href={`/c/${c.handle}`}>{c.display_name}{c.verified && <Check />}</Link><small>{fmtCount(c.subscriber_count)} subscribers</small></div></div>
          {user?.id !== c.id && <button className={`sub ${sub.on ? 'on' : ''}`} onClick={sub.toggle}>{sub.on ? 'Subscribed' : 'Subscribe'}</button>}
          <button className="tipb" onClick={() => setTip(true)}><Icon n="heart" />Tip</button>
          <div className="sp">
            {isMusic && <button className={`pill ${audio ? 'on' : ''}`} onClick={() => setAudio(!audio)}><Icon n="head" /><span className="t">Audio only</span></button>}
            <button className={`pill ${liked ? 'on' : ''}`} onClick={() => toggleRow('likes', liked, setLiked)} aria-label="Like"><Icon n="like" /><span className="t">{fmtCount(v.like_count)}</span></button>
            <button className={`pill ${saved ? 'on' : ''}`} onClick={() => toggleRow('saves', saved, setSaved)}><Icon n="bookmark" /><span className="t">{saved ? 'Saved' : 'Save'}</span></button>
            <button className="pill" onClick={share}><Icon n="share" /><span className="t">Share</span></button>
            {user?.id !== c.id && <Link className="pill" href={`/messages?to=${c.handle}`}><Icon n="msg" /><span className="t">Message</span></Link>}
          </div>
        </div>
        <div className="desc"><b>{meta(v)} · {catName(v.category)}{v.genre ? ` · ${v.genre}` : ''}</b>{v.description}</div>
        <div className="cm">
          <h3>{comments.length} Comments</h3>
          <form className="cf" onSubmit={comment}><span className="av" style={{ background: 'var(--acc)' }}>{user ? '✓' : '?'}</span>
            <input placeholder={user ? 'Add a comment…' : 'Sign in to comment'} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} disabled={!user} />
            <button className="pill" disabled={!user || !text.trim()}>Comment</button></form>
          {comments.map((x) => (
            <div className="c" key={x.id}><Avatar p={x.author} /><div style={{ flex: 1 }}><b>{x.author?.display_name}<span>{timeAgo(x.created_at)}</span></b><p>{x.body}</p></div>
              {user?.id === x.user_id && <button className="ib" aria-label="Delete comment" onClick={() => delComment(x)}><Icon n="trash" /></button>}</div>
          ))}
        </div>
      </div>
      <aside>
        <div className="nx">
          {next.length ? next.map((x) => (
            <Link key={x.id} href={`/watch/${x.id}`}><Thumb v={x} /><div><h4>{x.title}</h4><p>{x.creator?.display_name}</p><p>{meta(x)}</p></div></Link>
          )) : <p className="fine">More videos will show up here.</p>}
        </div>
      </aside>
      {tip && <TipDialog creator={c} videoId={v.id} title={v.title} onClose={() => setTip(false)} />}
    </div>
  );
}
