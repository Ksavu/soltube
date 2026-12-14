import nacl from 'tweetnacl';
import { PublicKey } from '@solana/web3.js';
import { handle, HttpError, requireUser } from '@/lib/server';
import { setWallet } from '@/lib/wallet';
import { linkMessage } from '@/lib/config';

export const runtime = 'nodejs';

// Link a Solana wallet to the signed-in account by verifying a signed message.
export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { wallet, iso, signature } = await req.json();
  let pk: PublicKey;
  try { pk = new PublicKey(wallet); } catch { throw new HttpError(400, 'Invalid wallet address'); }
  const age = Date.now() - new Date(iso).getTime();
  if (!(age >= -60000 && age < 10 * 60000)) throw new HttpError(400, 'Signature expired, try again');
  const msg = new TextEncoder().encode(linkMessage(pk.toBase58(), user.id, iso));
  const sig = Buffer.from(String(signature), 'base64');
  if (sig.length !== 64 || !nacl.sign.detached.verify(msg, sig, pk.toBytes())) throw new HttpError(400, 'Signature check failed');
  return setWallet(user.id, pk.toBase58());
});

