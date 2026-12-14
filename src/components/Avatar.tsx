import type { Profile } from '@/lib/data';
export const initials = (n: string) => n.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
export default function Avatar({ p, size }: { p?: Pick<Profile, 'display_name' | 'avatar_color'> | null; size?: number }) {
  const s = size ? { width: size, height: size, fontSize: size * 0.38 } : {};
  return <span className="av" style={{ background: p?.avatar_color || '#9aa0a6', ...s }}>{initials(p?.display_name || '?')}</span>;
}
