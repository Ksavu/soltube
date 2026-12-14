import { Connection, ParsedTransactionWithMeta } from '@solana/web3.js';
import { adminClient, handle, HttpError, requireUser } from '@/lib/server';
import { FEE_BPS, PLATFORM_WALLET, USDC_MINT } from '@/lib/config';

export const runtime = 'nodejs';

/** Net change of the given token per wallet owner in a transaction. */
function ownerDeltas(tx: ParsedTransactionWithMeta, mint: string) {
  const d = new Map<string, bigint>();
  const add = (list: any[] | null | undefined, sign: bigint) => {
    for (const b of list || []) {
      if (b.mint !== mint || !b.owner) continue;
      d.set(b.owner, (d.get(b.owner) || 0n) + sign * BigInt(b.uiTokenAmount.amount));
    }
  };
  add(tx.meta?.postTokenBalances, 1n);
  add(tx.meta?.preTokenBalances, -1n);
  return d;
}

async function fetchTx(conn: Connection, sig: string) {
  for (let i = 0; i < 6; i++) {
    const tx = await conn.getParsedTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: 'confirmed' });
    if (tx) return tx;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return null;
}

// Record a tip after checking the USDC transfer on-chain.
export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { signature, creatorId, videoId, message } = await req.json();
  if (typeof signature !== 'string' || signature.length < 60 || signature.length > 100) throw new HttpError(400, 'Bad signature');
  if (!PLATFORM_WALLET) throw new HttpError(500, 'Platform wallet is not configured');

  const db = adminClient();
  const { data: profiles } = await db.from('profiles').select('id, wallet').in('id', [user.id, creatorId]);
  const me = profiles?.find((p) => p.id === user.id), creator = profiles?.find((p) => p.id === creatorId);
  if (!me?.wallet) throw new HttpError(400, 'Link your wallet first');
  if (!creator?.wallet) throw new HttpError(400, "This creator hasn't set up tips yet");
  if (creator.id === me.id) throw new HttpError(400, "You can't tip yourself");

  const conn = new Connection(process.env.SOLANA_RPC || process.env.NEXT_PUBLIC_SOLANA_RPC || 'https://api.devnet.solana.com', 'confirmed');
  const tx = await fetchTx(conn, signature);
  if (!tx) throw new HttpError(404, 'Transaction not found yet, try again in a moment');
  if (tx.meta?.err) throw new HttpError(400, 'Transaction failed on-chain');

  const signers = tx.transaction.message.accountKeys.filter((k) => k.signer).map((k) => k.pubkey.toBase58());
  if (!signers.includes(me.wallet)) throw new HttpError(400, 'Transaction was not signed by your linked wallet');

  const d = ownerDeltas(tx, USDC_MINT);
  const toCreator = d.get(creator.wallet) || 0n, toPlatform = d.get(PLATFORM_WALLET) || 0n, fromMe = d.get(me.wallet) || 0n;
  const total = toCreator + toPlatform;
  if (toCreator <= 0n || fromMe >= 0n) throw new HttpError(400, 'No USDC transfer to this creator found');
  if (toPlatform < (total * BigInt(FEE_BPS)) / 10000n) throw new HttpError(400, 'Platform fee missing');

  let vid: string | null = null;
  if (videoId) {
    const { data: v } = await db.from('videos').select('id').eq('id', videoId).eq('creator_id', creator.id).maybeSingle();
    vid = v?.id || null;
  }
  const { error } = await db.from('tips').insert({
    signature, video_id: vid, from_user: me.id, to_user: creator.id,
    amount_units: total.toString(), creator_units: toCreator.toString(), fee_units: toPlatform.toString(),
    message: typeof message === 'string' && message.trim() ? message.trim().slice(0, 200) : null,
  });
  if (error?.code === '23505') throw new HttpError(409, 'This tip was already recorded');
  if (error) throw error;
  return { ok: true, total: total.toString(), creator: toCreator.toString() };
});
