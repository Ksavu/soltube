export const MEDIA_URL = (process.env.NEXT_PUBLIC_MEDIA_URL || '').replace(/\/$/, '');
export const media = (key?: string | null) => (key ? `${MEDIA_URL}/${key}` : '');
export const USDC_MINT = process.env.NEXT_PUBLIC_USDC_MINT || '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
export const USDC_DECIMALS = 6;
export const PLATFORM_WALLET = process.env.NEXT_PUBLIC_PLATFORM_WALLET || '';
export const FEE_BPS = Number(process.env.NEXT_PUBLIC_FEE_BPS || 500);
export const SOLANA_RPC = process.env.NEXT_PUBLIC_SOLANA_RPC || 'https://api.devnet.solana.com';
export const CLUSTER = process.env.NEXT_PUBLIC_SOLANA_CLUSTER || 'devnet';

export const splitUnits = (total: bigint) => {
  const fee = (total * BigInt(FEE_BPS)) / 10000n;
  return { fee, creator: total - fee };
};

export const CATEGORIES: { id: string; name: string; icon: string }[] = [
  { id: 'music', name: 'Music', icon: 'music' },
  { id: 'gaming', name: 'Gaming', icon: 'game' },
  { id: 'crypto', name: 'Crypto', icon: 'chain' },
  { id: 'education', name: 'Education', icon: 'book' },
  { id: 'tech', name: 'Tech', icon: 'chip' },
  { id: 'food', name: 'Food', icon: 'food' },
  { id: 'travel', name: 'Travel', icon: 'plane' },
  { id: 'podcasts', name: 'Podcasts', icon: 'mic' },
  { id: 'comedy', name: 'Comedy', icon: 'laugh' },
  { id: 'sports', name: 'Sports', icon: 'flame' },
  { id: 'other', name: 'Other', icon: 'vid' },
];
export const catName = (id: string) => CATEGORIES.find((c) => c.id === id)?.name || id;

export const linkMessage = (wallet: string, userId: string, iso: string) =>
  `SolTube: link wallet ${wallet} to account ${userId} at ${iso}`;
