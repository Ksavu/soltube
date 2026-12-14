'use client';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, ReactNode, Suspense, useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { CATEGORIES } from '@/lib/config';
import type { Profile } from '@/lib/data';
import Icon from './Icon';
import Avatar from './Avatar';
import { useAuth } from './Providers';

function Search() {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get('q') || '');
  const [open, setOpen] = useState(false);
  useEffect(() => setQ(sp.get('q') || ''), [sp]);
  const go = (e: FormEvent) => { e.preventDefault(); router.push(q.trim() ? `/?q=${encodeURIComponent(q.trim())}` : '/'); setOpen(false); };
  return (
    <>
      <form className={`srch ${open ? 'open' : ''}`} role="search" onSubmit={go}>
        <input type="search" placeholder="Search" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <button aria-label="Search"><Icon n="search" /></button>
      </form>
      <button className="ib sbtn" aria-label="Search" onClick={() => setOpen(!open)}><Icon n="search" /></button>
    </>
  );
}

function Account() {
  const { user, profile, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  if (!user) return <Link className="pill wallet" href="/login"><Icon n="user" /><span className="t">Sign in</span></Link>;
  return (
    <div className="menu">
      <button className="ib" aria-label="Account menu" onClick={() => setOpen(!open)}><Avatar p={profile} size={32} /></button>
      {open && (
        <div>
          <small>{profile?.display_name} · @{profile?.handle}</small>
          {profile && <Link href={`/c/${profile.handle}`}><Icon n="user" />Your channel</Link>}
          <Link href="/studio"><Icon n="vid" />Your videos</Link>
          <Link href="/settings"><Icon n="wallet" />{profile?.wallet ? `Wallet ${profile.wallet.slice(0, 4)}…${profile.wallet.slice(-4)}` : 'Link wallet for tips'}</Link>
          <Link href="/settings"><Icon n="gear" />Settings</Link>
          <button onClick={signOut}><Icon n="out" />Sign out</button>
        </div>
      )}
    </div>
  );
}

function Coins() {
  const { user } = useAuth();
  const path = usePathname();
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    if (!user) return setN(null);
    sb().from('coin_events').select('amount').then(({ data }) => setN((data || []).reduce((s, r) => s + r.amount, 0)));
  }, [user, path]);
  if (n === null) return null;
  return <Link className="pill coin" href="/coins"><Icon n="coin" /><span>{n}</span></Link>;
}

function Side() {
  const path = usePathname();
  const sp = useSearchParams();
  const { user } = useAuth();
  const [subs, setSubs] = useState<Profile[]>([]);
  useEffect(() => {
    if (!user) return setSubs([]);
    sb().from('subscriptions').select('channel:profiles!subscriptions_channel_id_fkey(*)').eq('subscriber_id', user.id).limit(50)
      .then(({ data }) => setSubs(((data || []) as any[]).map((r) => r.channel).filter(Boolean)));
  }, [user, path]);
  const on = (h: string) => (h === '/' ? path === '/' && !sp.get('cat') : h === '/?cat=music' ? path === '/' && sp.get('cat') === 'music' : path === h) ? 'on' : '';
  const L = (h: string, i: string, t: string) => <Link href={h} className={on(h)}><Icon n={i} />{t}</Link>;
  return (
    <nav className="side" aria-label="Main">
      {L('/', 'home', 'Home')}{L('/trending', 'flame', 'Trending')}{L('/subscriptions', 'subs', 'Subscriptions')}{L('/?cat=music', 'music', 'Music')}
      <hr /><h3>You</h3>
      {L('/history', 'history', 'History')}{L('/saved', 'bookmark', 'Saved')}{L('/studio', 'vid', 'Your videos')}{L('/tips', 'heart', 'Tips')}{L('/messages', 'msg', 'Messages')}{L('/coins', 'coin', 'SolCoins')}
      <hr /><h3>Subscriptions</h3>
      {subs.length ? subs.map((c) => <Link key={c.id} href={`/c/${c.handle}`}><Avatar p={c} />{c.display_name}</Link>) : <small>{user ? 'Subscribe to channels to see them here.' : 'Sign in to follow channels.'}</small>}
      <hr /><h3>Explore</h3>
      {CATEGORIES.filter((c) => c.id !== 'music').map((c) => <Link key={c.id} href={`/?cat=${c.id}`} className={path === '/' && sp.get('cat') === c.id ? 'on' : ''}><Icon n={c.icon} />{c.name}</Link>)}
    </nav>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  useEffect(() => document.body.classList.remove('open'), [path]);
  const toggle = () => (innerWidth > 1100 ? document.body.classList.toggle('mini') : document.body.classList.toggle('open'));
  return (
    <>
      <header className="top">
        <button className="ib" aria-label="Menu" onClick={toggle}><Icon n="menu" /></button>
        <Link className="logo" href="/" aria-label="SolTube home"><b><Icon n="wave" /></b><i>Sol<span>Tube</span></i></Link>
        <Suspense><Search /></Suspense>
        <div className="acts">
          <Link className="pill" href="/upload"><Icon n="plus" /><span className="t">Create</span></Link>
          <Coins />
          <Account />
        </div>
      </header>
      <Suspense><Side /></Suspense>
      <main>{children}</main>
    </>
  );
}
