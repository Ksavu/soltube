'use client';
import { FormEvent, useEffect, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { sb } from '@/lib/supabase';
import { Head, NeedAuth } from '@/components/Page';
import { useAuth, useLinkWallet, useToast } from '@/components/Providers';

export default function Settings() {
  const { user, profile, refresh } = useAuth();
  const toast = useToast();
  const wallet = useWallet();
  const link = useLinkWallet();
  const [f, setF] = useState({ display_name: '', handle: '', bio: '' });
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (profile) setF({ display_name: profile.display_name, handle: profile.handle, bio: profile.bio }); }, [profile]);

  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!user) return;
    const handle = f.handle.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,30}$/.test(handle)) return toast('Handle: 3–30 lowercase letters, numbers or _');
    setBusy(true);
    const { error } = await sb().from('profiles').update({ display_name: f.display_name.trim() || 'New creator', handle, bio: f.bio }).eq('id', user.id);
    setBusy(false);
    if (error) return toast(error.code === '23505' ? 'That handle is taken' : error.message);
    await refresh(); toast('Saved');
  };
  const doLink = async () => { setBusy(true); try { await link(); toast('Wallet linked. You can now send and receive tips.'); } catch (e: any) { toast(e.message); } setBusy(false); };
  const addEmail = async (e: FormEvent) => {
    e.preventDefault();
    const { error } = await sb().auth.updateUser({ email });
    toast(error ? error.message : 'Check your inbox to confirm the email.');
  };

  return (
    <>
      <Head title="Settings" />
      <NeedAuth what="your settings">
        <div className="pg" style={{ paddingTop: 0 }}>
          <h2 className="sec">Channel</h2>
          <form className="form" onSubmit={save}>
            <label>Name<input value={f.display_name} maxLength={60} onChange={(e) => setF({ ...f, display_name: e.target.value })} /></label>
            <label>Handle<input value={f.handle} maxLength={30} onChange={(e) => setF({ ...f, handle: e.target.value })} /></label>
            <label>About<textarea rows={4} maxLength={1000} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>
            <button className="tipb" style={{ justifySelf: 'start' }} disabled={busy}>Save</button>
          </form>

          <h2 className="sec">Wallet for tips</h2>
          <p style={{ color: 'var(--mut)', marginTop: 0 }}>Link a Solana wallet to send tips and to receive them as a creator. You sign a message to prove it is yours; nothing is charged.</p>
          {profile?.wallet && <p>Linked: <code>{profile.wallet}</code></p>}
          <div className="row">
            <WalletMultiButton />
            {wallet.connected && wallet.publicKey?.toBase58() !== profile?.wallet && (
              <button className="tipb" onClick={doLink} disabled={busy}>{profile?.wallet ? 'Switch to this wallet' : 'Link this wallet'}</button>
            )}
          </div>

          <h2 className="sec">Sign-in</h2>
          {user?.email ? <p>Email: {user.email}</p> : (
            <form className="form" onSubmit={addEmail}>
              <label>Add an email to your account<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              <button className="btn2" style={{ justifySelf: 'start' }}>Add email</button>
            </form>
          )}
        </div>
      </NeedAuth>
    </>
  );
}
