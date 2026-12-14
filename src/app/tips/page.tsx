'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { FEE_BPS } from '@/lib/config';
import { usd } from '@/lib/data';
import Avatar from '@/components/Avatar';
import { Head } from '@/components/Page';
import { useAuth } from '@/components/Providers';

type Tip = { id: string; signature: string; amount_units: number; creator_units: number; message: string | null; created_at: string; from_user: string; to_user: string;
  from: { handle: string; display_name: string; avatar_color: string }; to: { handle: string; display_name: string; avatar_color: string }; video: { id: string; title: string } | null };

export default function Tips() {
  const { user, profile } = useAuth();
  const [tips, setTips] = useState<Tip[] | null>(null);
  useEffect(() => {
    if (!user) return;
    sb().from('tips').select('*, from:profiles!tips_from_user_fkey(handle,display_name,avatar_color), to:profiles!tips_to_user_fkey(handle,display_name,avatar_color), video:videos(id,title)')
      .order('created_at', { ascending: false }).limit(200).then(({ data }) => setTips((data as any) || []));
  }, [user]);
  const sent = (tips || []).filter((t) => t.from_user === user?.id), got = (tips || []).filter((t) => t.to_user === user?.id);
  const sum = (l: Tip[], k: 'amount_units' | 'creator_units') => l.reduce((s, t) => s + Number(t[k]), 0);
  const share = 100 - FEE_BPS / 100;
  const cluster = process.env.NEXT_PUBLIC_SOLANA_CLUSTER === 'mainnet-beta' ? '' : `?cluster=${process.env.NEXT_PUBLIC_SOLANA_CLUSTER || 'devnet'}`;
  const row = (t: Tip, other: Tip['from'], amt: number) => (
    <li key={t.id}><Avatar p={other} /><div><b><Link href={`/c/${other?.handle}`}>{other?.display_name}</Link></b><br />
      <small>{t.video ? <Link href={`/watch/${t.video.id}`}>{t.video.title}</Link> : 'Channel tip'} · {new Date(t.created_at).toLocaleString()} · <a href={`https://solscan.io/tx/${t.signature}${cluster}`} target="_blank" rel="noreferrer">on-chain</a></small>
      {t.message && <p style={{ margin: '4px 0 0' }}>{t.message}</p>}</div><span className="amt">{usd(amt)}</span></li>
  );
  return (
    <div className="pg">
      <Head title="Tips" sub={`Support creators directly. ${share}% of every tip goes straight to the creator's wallet in USDC; SolTube keeps ${100 - share}%.`} />
      {!user ? <p className="empty"><Link href="/login">Sign in</Link> to see your tips.</p> : <>
        <div className="stats">
          <div className="a"><strong>{usd(sum(got, 'creator_units'))}</strong>received</div>
          <div><strong>{usd(sum(sent, 'amount_units'))}</strong>tipped by you</div>
          <div><strong>{share}%</strong>creator share</div>
        </div>
        {!profile?.wallet && <p className="promo">Link a wallet in <Link href="/settings">Settings</Link> to receive tips on your channel.</p>}
        <h2 className="sec">Received</h2>
        {!tips ? <p className="empty">Loading…</p> : got.length ? <ul className="list">{got.map((t) => row(t, t.from, Number(t.creator_units)))}</ul> : <p className="empty">No tips received yet.</p>}
        <h2 className="sec">Sent</h2>
        {tips && (sent.length ? <ul className="list">{sent.map((t) => row(t, t.to, Number(t.amount_units)))}</ul> : <p className="empty">You haven't tipped anyone yet. Open any video and press Tip.</p>)}
      </>}
    </div>
  );
}
