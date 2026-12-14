export type Profile = {
  id: string; handle: string; display_name: string; bio: string; avatar_color: string;
  wallet: string | null; verified: boolean; subscriber_count: number; created_at: string;
};
export type Video = {
  id: string; creator_id: string; title: string; description: string; category: string; genre: string | null;
  object_key: string; thumb_key: string | null; duration_sec: number; width: number | null; height: number | null;
  views: number; like_count: number; created_at: string; creator?: Profile;
};
export const CREATOR = 'creator:profiles!videos_creator_id_fkey(id,handle,display_name,avatar_color,verified,subscriber_count,wallet)';
export const VIDEO_SELECT = `*, ${CREATOR}`;

export const fmtCount = (n: number) =>
  n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(n);
export const fmtDur = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60);
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(x).padStart(2, '0');
};
export const timeAgo = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  const u: [number, string][] = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
  for (const [sec, name] of u) if (s >= sec) { const n = Math.floor(s / sec); return `${n} ${name}${n > 1 ? 's' : ''} ago`; }
  return 'just now';
};
export const usd = (units: number | bigint) => '$' + (Number(units) / 1e6).toFixed(2);
/** Strip characters that would break a PostgREST or() filter. */
export const cleanQuery = (q: string) => q.replace(/[,()%*\\]/g, ' ').trim().slice(0, 80);
