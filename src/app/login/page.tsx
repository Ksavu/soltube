'use client';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { sb } from '@/lib/supabase';
import { useAuth } from '@/components/Providers';

const G = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
);

export default function Login() {
  const { user } = useAuth();
  const router = useRouter();
  const wallet = useWallet();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [err, setErr] = useState(''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (user) router.replace('/'); }, [user, router]);

  const run = async (fn: () => Promise<{ error: { message: string } | null }>, okMsg?: string) => {
    setErr(''); setOk(''); setBusy(true);
    try { const { error } = await fn(); if (error) setErr(error.message); else if (okMsg) setOk(okMsg); }
    catch (e: any) { setErr(e?.message || 'Something went wrong'); }
    finally { setBusy(false); }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'in') run(() => sb().auth.signInWithPassword({ email, password: pw }));
    else run(() => sb().auth.signUp({ email, password: pw, options: { emailRedirectTo: location.origin } }), 'Check your email to confirm your account.');
  };
  const magic = () => email ? run(() => sb().auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } }), 'Sign-in link sent. Check your email.') : setErr('Enter your email first');
  const google = () => run(() => sb().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } }));
  const solana = () => run(() => sb().auth.signInWithWeb3({ chain: 'solana', statement: 'Sign in to SolTube. This does not cost anything.', wallet: wallet as any }));

  return (
    <div className="auth">
      <h1>{mode === 'in' ? 'Sign in' : 'Create account'}</h1>
      <p style={{ margin: 0, color: 'var(--mut)' }}>Use email, Google or a Solana wallet.</p>
      <div style={{ display: 'grid', gap: 10, marginTop: 20 }}>
        <button className="gbtn" onClick={google} disabled={busy}><G />Continue with Google</button>
        {wallet.connected
          ? <button className="gbtn" onClick={solana} disabled={busy}>Sign in with {wallet.wallet?.adapter.name || 'wallet'}</button>
          : <div style={{ display: 'flex', justifyContent: 'center' }}><WalletMultiButton>Connect Solana wallet</WalletMultiButton></div>}
      </div>
      <div className="or">or with email</div>
      <form onSubmit={submit} style={{ margin: 0 }}>
        <input type="email" required placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input type="password" required minLength={8} placeholder="Password (8+ characters)" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} />
        <button className="go" disabled={busy}>{mode === 'in' ? 'Sign in' : 'Create account'}</button>
      </form>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, gap: 8, flexWrap: 'wrap' }}>
        <button className="btn2" onClick={magic} disabled={busy}>Email me a sign-in link</button>
        <button className="btn2" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'New here? Sign up' : 'Have an account? Sign in'}</button>
      </div>
      {err && <p className="err" style={{ marginTop: 12 }}>{err}</p>}
      {ok && <p className="ok" style={{ marginTop: 12 }}>{ok}</p>}
    </div>
  );
}
