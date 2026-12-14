'use client';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { ConnectionProvider, WalletProvider, useWallet } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { api, sb } from '@/lib/supabase';
import { linkMessage, SOLANA_RPC } from '@/lib/config';
import type { Profile } from '@/lib/data';

type Auth = {
  ready: boolean; session: Session | null; user: User | null; profile: Profile | null;
  refresh: () => Promise<void>; signOut: () => Promise<void>;
};
const AuthCtx = createContext<Auth>({ ready: false, session: null, user: null, profile: null, refresh: async () => {}, signOut: async () => {} });
export const useAuth = () => useContext(AuthCtx);

const ToastCtx = createContext<(m: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  const synced = useRef(false);

  const load = useCallback(async (s: Session | null) => {
    if (!s) { setProfile(null); return; }
    const { data } = await sb().from('profiles').select('*').eq('id', s.user.id).maybeSingle();
    let p = data as Profile | null;
    // Wallet sign-in: copy the wallet address onto the profile once.
    const web3 = s.user.app_metadata?.provider === 'web3' || (s.user.identities || []).some((i) => i.provider === 'web3');
    if (p && !p.wallet && web3 && !synced.current) {
      synced.current = true;
      try { const r = await api<{ wallet: string | null }>('/api/wallet/sync', {}); if (r.wallet) p = { ...p, wallet: r.wallet }; } catch { /* user can link manually */ }
    }
    setProfile(p);
  }, []);

  useEffect(() => {
    sb().auth.getSession().then(async ({ data }) => { setSession(data.session); await load(data.session); setReady(true); });
    const { data } = sb().auth.onAuthStateChange((_e, s) => { setSession(s); setTimeout(() => load(s), 0); });
    return () => data.subscription.unsubscribe();
  }, [load]);

  const value = useMemo<Auth>(() => ({
    ready, session, user: session?.user || null, profile,
    refresh: () => load(session),
    signOut: async () => { await sb().auth.signOut(); setProfile(null); },
  }), [ready, session, profile, load]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((m: string) => { setMsg(m); clearTimeout(t.current); t.current = setTimeout(() => setMsg(null), 3000); }, []);
  return <ToastCtx.Provider value={show}>{children}{msg && <div className="toast" role="status">{msg}</div>}</ToastCtx.Provider>;
}

/** Ask the connected wallet to sign a message proving ownership, then link it to the account. */
export function useLinkWallet() {
  const { publicKey, signMessage } = useWallet();
  const { user, refresh } = useAuth();
  return useCallback(async () => {
    if (!user) throw new Error('Sign in first');
    if (!publicKey) throw new Error('Connect a wallet first');
    if (!signMessage) throw new Error('This wallet cannot sign messages');
    const iso = new Date().toISOString();
    const sig = await signMessage(new TextEncoder().encode(linkMessage(publicKey.toBase58(), user.id, iso)));
    let b = ''; sig.forEach((x) => (b += String.fromCharCode(x)));
    await api('/api/wallet/link', { wallet: publicKey.toBase58(), iso, signature: btoa(b) });
    await refresh();
  }, [publicKey, signMessage, user, refresh]);
}

export default function Providers({ children }: { children: ReactNode }) {
  const wallets = useMemo(() => [], []); // Wallet Standard wallets (Phantom, Solflare, Backpack…) register themselves
  return (
    <ConnectionProvider endpoint={SOLANA_RPC}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          <AuthProvider><ToastProvider>{children}</ToastProvider></AuthProvider>
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
