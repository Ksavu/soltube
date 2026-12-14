'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import Icon from '@/components/Icon';
import { Head, NeedAuth } from '@/components/Page';
import { useAuth } from '@/components/Providers';

type Ev = { id: number; amount: number; label: string; created_at: string };

export default function Coins() {
  const { user } = useAuth();
  const [ev, setEv] = useState<Ev[] | null>(null);
  useEffect(() => {
    if (!user) return;
    sb().from('coin_events').select('id, amount, label, created_at').order('created_at', { ascending: false }).limit(200).then(({ data }) => setEv((data as Ev[]) || []));
  }, [user]);
  const bal = (ev || []).reduce((s, e) => s + e.amount, 0);
  return (
    <div className="pg">
      <Head title="SolCoins" sub="Reward points for using SolTube." />
      <div className="rules"><div><strong>+10</strong>First play of each video</div><div><strong>+3</strong>First save of each video</div><div><strong>+5</strong>First creator tip each day</div></div>
      <NeedAuth what="your SolCoins">
        <div className="stats"><div className="a"><strong>{bal}</strong>your balance</div><div><strong>{ev?.length ?? 0}</strong>rewards earned</div></div>
        <h2 className="sec">Activity</h2>
        {!ev ? <p className="empty">Loading…</p> : ev.length ? <ul className="list">{ev.map((e) => (
          <li key={e.id}><Icon n="coin" /><div><b>{e.label}</b><br /><small>{new Date(e.created_at).toLocaleString()}</small></div><span className="amt">+{e.amount}</span></li>
        ))}</ul> : <p className="empty">Watch, save or tip to earn your first SolCoins.</p>}
      </NeedAuth>
    </div>
  );
}
