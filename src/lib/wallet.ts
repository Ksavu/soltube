import 'server-only';
import { adminClient, HttpError } from '@/lib/server';

export async function setWallet(userId: string, wallet: string) {
  const db = adminClient();
  const { data: taken } = await db.from('profiles').select('id').eq('wallet', wallet).neq('id', userId).maybeSingle();
  if (taken) throw new HttpError(409, 'This wallet is already linked to another SolTube account');
  const { error } = await db.from('profiles').update({ wallet }).eq('id', userId);
  if (error) throw error;
  return { wallet };
}
