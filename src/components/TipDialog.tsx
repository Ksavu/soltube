'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { PublicKey, Transaction } from '@solana/web3.js';
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction, getAssociatedTokenAddressSync } from '@solana/spl-token';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletReadyState } from '@solana/wallet-adapter-base';
import { api } from '@/lib/supabase';
import { CLUSTER, FEE_BPS, PLATFORM_WALLET, splitUnits, USDC_DECIMALS, USDC_MINT } from '@/lib/config';
import type { Profile } from '@/lib/data';
import Icon from './Icon';
import { useAuth, useLinkWallet, useToast } from './Providers';

const AMOUNTS = [1, 2, 5, 10];

export default function TipDialog({ creator, videoId, title, onClose }: {
  creator: Pick<Profile, 'id' | 'display_name' | 'wallet'>; videoId?: string; title?: string; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { user, profile } = useAuth();
  const { connection } = useConnection();
  const wallet = useWallet();
  const link = useLinkWallet();
  const toast = useToast();
  const [amount, setAmount] = useState('5');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { ref.current?.showModal(); }, []);

  const total = BigInt(Math.round((Number(amount) || 0) * 10 ** USDC_DECIMALS));
  const { fee, creator: toCreator } = splitUnits(total);
  const fmt = (u: bigint) => '$' + (Number(u) / 10 ** USDC_DECIMALS).toFixed(2);
  const pct = 100 - FEE_BPS / 100;
  const connected = wallet.publicKey?.toBase58();
  const linked = !!profile?.wallet && profile.wallet === connected;

  const send = async () => {
    setErr('');
    if (total < 500000n) return setErr('Minimum tip is $0.50');
    if (!wallet.publicKey || !creator.wallet || !PLATFORM_WALLET) return;
    try {
      setBusy('Preparing…');
      const mint = new PublicKey(USDC_MINT), me = wallet.publicKey;
      const creatorPk = new PublicKey(creator.wallet), platformPk = new PublicKey(PLATFORM_WALLET);
      const from = getAssociatedTokenAddressSync(mint, me);
      const bal = await connection.getTokenAccountBalance(from).catch(() => null);
      if (!bal || BigInt(bal.value.amount) < total) throw new Error(`Not enough USDC in your wallet${CLUSTER === 'devnet' ? ' (devnet USDC: faucet.circle.com)' : ''}`);
      const toC = getAssociatedTokenAddressSync(mint, creatorPk), toP = getAssociatedTokenAddressSync(mint, platformPk);
      const tx = new Transaction().add(
        createAssociatedTokenAccountIdempotentInstruction(me, toC, creatorPk, mint),
        createAssociatedTokenAccountIdempotentInstruction(me, toP, platformPk, mint),
        createTransferCheckedInstruction(from, mint, toC, me, toCreator, USDC_DECIMALS),
        createTransferCheckedInstruction(from, mint, toP, me, fee, USDC_DECIMALS),
      );
      setBusy('Approve in your wallet…');
      const { context: { slot: minContextSlot }, value: { blockhash, lastValidBlockHeight } } = await connection.getLatestBlockhashAndContext();
      const sig = await wallet.sendTransaction(tx, connection, { minContextSlot });
      setBusy('Confirming…');
      await connection.confirmTransaction({ blockhash, lastValidBlockHeight, signature: sig }, 'confirmed');
      setBusy('Recording…');
      await api('/api/tips', { signature: sig, creatorId: creator.id, videoId, message: msg });
      toast(`Tip of ${fmt(total)} sent to ${creator.display_name}`);
      onClose();
    } catch (e: any) {
      setErr(e?.message?.includes('User rejected') ? 'You cancelled in your wallet.' : e?.message || 'Tip failed');
    } finally { setBusy(null); }
  };

  let body;
  if (!user) body = <><p>Sign in to tip creators.</p><Link className="go" href="/login" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }}>Sign in</Link></>;
  else if (!creator.wallet) body = <p>{creator.display_name} hasn't set up tips yet.</p>;
  else if (creator.id === user.id) body = <p>This is your own channel.</p>;
  else if (!PLATFORM_WALLET) body = <p className="err">Tips are not configured yet (platform wallet missing).</p>;
  else if (!connected) {
    // The wallet-adapter modal would open behind this dialog, so list wallets here.
    const ws = wallet.wallets.filter((w) => w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable);
    body = <><p>Connect a Solana wallet to send USDC.</p>
      {ws.length ? ws.map((w) => <button key={w.adapter.name} className="gbtn" onClick={() => { wallet.select(w.adapter.name); }}>
        <img src={w.adapter.icon} alt="" width={22} height={22} />{wallet.connecting && wallet.wallet?.adapter.name === w.adapter.name ? 'Connecting…' : w.adapter.name}</button>)
        : <p className="fine">No Solana wallet found. Install Phantom or Solflare, then reload.</p>}</>;
  }
  else if (!linked) body = <><p>Link this wallet to your account first. You'll sign a message; nothing is charged.</p>
    <button className="go" disabled={!!busy} onClick={async () => { setBusy('Signing…'); try { await link(); } catch (e: any) { setErr(e.message); } setBusy(null); }}>{busy || 'Link wallet'}</button></>;
  else body = (
    <form onSubmit={(e) => { e.preventDefault(); send(); }}>
      <div className="amts">{AMOUNTS.map((a) => <button type="button" key={a} className={Number(amount) === a ? 'on' : ''} onClick={() => setAmount(String(a))}>${a}</button>)}</div>
      <label>Amount (USDC)<input type="number" min="0.5" step="0.5" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <div><div className="split"><i style={{ width: `${pct}%` }} /><u /></div><div className="sl"><span>Creator gets {fmt(toCreator)}</span><span>SolTube {fmt(fee)}</span></div></div>
      <label>Message (optional)<textarea rows={2} maxLength={200} value={msg} onChange={(e) => setMsg(e.target.value)} /></label>
      <button className="go" disabled={!!busy}>{busy || `Send ${fmt(total)}`}</button>
      {CLUSTER !== 'mainnet-beta' && <p className="fine">Test network ({CLUSTER}): uses test USDC, no real money.</p>}
    </form>
  );

  return (
    <dialog ref={ref} onClose={onClose}>
      <div className="dh"><div><h2>Send a tip</h2><p className="fine">To {creator.display_name}{title ? ` · for “${title}”` : ''}</p></div>
        <button className="ib" aria-label="Close" onClick={() => ref.current?.close()}><Icon n="close" /></button></div>
      <div style={{ display: 'grid', gap: 12 }}>{body}{err && <p className="err">{err}</p>}</div>
    </dialog>
  );
}
