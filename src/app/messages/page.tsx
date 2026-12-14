'use client';
import { useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { sb } from '@/lib/supabase';
import { Profile, timeAgo } from '@/lib/data';
import Avatar from '@/components/Avatar';
import { Head, NeedAuth } from '@/components/Page';
import { useAuth, useToast } from '@/components/Providers';

type Msg = { id: string; sender_id: string; recipient_id: string; body: string; created_at: string };

function Inbox() {
  const { user } = useAuth();
  const toast = useToast();
  const sp = useSearchParams();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [people, setPeople] = useState<Record<string, Profile>>({});
  const [cur, setCur] = useState<string | null>(null);
  const [text, setText] = useState('');
  const log = useRef<HTMLDivElement>(null);

  const loadPeople = async (ids: string[]) => {
    const missing = ids.filter((i) => !people[i]);
    if (!missing.length) return;
    const { data } = await sb().from('profiles').select('*').in('id', missing);
    setPeople((p) => ({ ...p, ...Object.fromEntries((data || []).map((x: Profile) => [x.id, x])) }));
  };

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await sb().from('messages').select('*').or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`).order('created_at', { ascending: true }).limit(1000);
      const m = (data || []) as Msg[]; setMsgs(m);
      const ids = [...new Set(m.map((x) => (x.sender_id === user.id ? x.recipient_id : x.sender_id)))];
      const to = sp.get('to');
      if (to) {
        const { data: p } = await sb().from('profiles').select('*').eq('handle', to).maybeSingle();
        if (p && p.id !== user.id) { setPeople((x) => ({ ...x, [p.id]: p as Profile })); setCur(p.id); }
      } else if (ids.length) setCur(ids[ids.length - 1]);
      await loadPeople(ids);
    })();
    const ch = sb().channel('inbox-' + user.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `recipient_id=eq.${user.id}` }, (pl) => {
        const m = pl.new as Msg; setMsgs((x) => (x.some((y) => y.id === m.id) ? x : [...x, m])); loadPeople([m.sender_id]);
      }).subscribe();
    return () => { sb().removeChannel(ch); };
  }, [user, sp]); // eslint-disable-line react-hooks/exhaustive-deps

  const convs = useMemo(() => {
    if (!user) return [];
    const last = new Map<string, Msg>();
    for (const m of msgs) last.set(m.sender_id === user.id ? m.recipient_id : m.sender_id, m);
    if (cur && !last.has(cur)) return [[cur, null] as const, ...[...last.entries()].reverse()];
    return [...last.entries()].reverse();
  }, [msgs, user, cur]);
  const thread = msgs.filter((m) => cur && (m.sender_id === cur || m.recipient_id === cur));
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight); }, [thread.length, cur]);

  const send = async (e: FormEvent) => {
    e.preventDefault(); if (!user || !cur) return;
    const body = text.trim(); if (!body) return;
    setText('');
    const { data, error } = await sb().from('messages').insert({ sender_id: user.id, recipient_id: cur, body }).select('*').single();
    if (error) { setText(body); return toast(error.message); }
    setMsgs((x) => [...x, data as Msg]);
  };
  const p = cur ? people[cur] : null;

  return (
    <div className="ms">
      <div className="cl">
        {convs.length ? convs.map(([id, m]) => (
          <button key={id} className={id === cur ? 'on' : ''} onClick={() => setCur(id)}>
            <Avatar p={people[id]} /><span><b>{people[id]?.display_name || '…'}</b><small>{m ? m.body : 'New conversation'}</small></span>
          </button>
        )) : <p className="empty">No conversations yet. Use Message on a video or channel.</p>}
      </div>
      <div className="th2">
        {cur ? <>
          <header><Avatar p={p} /><div><b>{p?.display_name}</b><br /><small style={{ color: 'var(--mut)' }}>@{p?.handle}</small></div></header>
          <div className="log" ref={log}>
            {thread.length ? thread.map((m) => <div key={m.id} className={`m ${m.sender_id === user?.id ? 'me' : ''}`} title={timeAgo(m.created_at)}>{m.body}</div>) : <p className="empty">Say hello.</p>}
          </div>
          <form className="mf" onSubmit={send}><input placeholder="Write a message" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /><button className="tipb">Send</button></form>
        </> : <p className="empty">Pick a conversation.</p>}
      </div>
    </div>
  );
}

export default function Messages() {
  return <><Head title="Messages" sub="Talk to creators and fans directly." /><NeedAuth what="your messages"><Suspense><Inbox /></Suspense></NeedAuth></>;
}
