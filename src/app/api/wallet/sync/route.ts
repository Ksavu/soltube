import { PublicKey } from '@solana/web3.js';
import { handle, requireUser } from '@/lib/server';
import { setWallet } from '@/lib/wallet';

export const runtime = 'nodejs';

// After "Sign in with Solana", copy the wallet from the auth identity to the profile.
export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const candidates: unknown[] = [
    (user.user_metadata as any)?.custom_claims?.address,
    (user.user_metadata as any)?.address,
    ...(user.identities || []).flatMap((i) => [(i.identity_data as any)?.address, (i.identity_data as any)?.custom_claims?.address, String(i.identity_data?.sub || '').split(':').pop()]),
  ];
  for (const c of candidates) {
    if (typeof c !== 'string' || c.length < 32 || c.length > 44) continue;
    try { const pk = new PublicKey(c); return await setWallet(user.id, pk.toBase58()); } catch { /* try next */ }
  }
  return { wallet: null };
});
