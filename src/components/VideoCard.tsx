import Link from 'next/link';
import type { Video } from '@/lib/data';
import { fmtCount, fmtDur, timeAgo } from '@/lib/data';
import { media, CATEGORIES } from '@/lib/config';
import Avatar from './Avatar';
import Icon, { Check } from './Icon';

export function Thumb({ v }: { v: Video }) {
  const icon = CATEGORIES.find((c) => c.id === v.category)?.icon || 'vid';
  return (
    <span className="th">
      {v.thumb_key ? <img src={media(v.thumb_key)} alt="" loading="lazy" /> : (
        <span className="gen" style={{ background: 'linear-gradient(135deg,#2a1760,#6935e1)' }}><Icon n={icon} /><b>{v.title}</b></span>
      )}
      {v.duration_sec > 0 && <span className="dur">{fmtDur(v.duration_sec)}</span>}
    </span>
  );
}
export const meta = (v: Video) => `${fmtCount(v.views)} views · ${timeAgo(v.created_at)}`;

export default function VideoCard({ v }: { v: Video }) {
  return (
    <Link className="card" href={`/watch/${v.id}`}>
      <Thumb v={v} />
      <div className="meta">
        <Avatar p={v.creator} />
        <div>
          <h4>{v.title}</h4>
          <p>{v.creator?.display_name}{v.creator?.verified && <Check />}</p>
          <p>{meta(v)}</p>
        </div>
      </div>
    </Link>
  );
}

export function Grid({ list, empty = 'Nothing here yet.' }: { list: Video[] | null; empty?: string }) {
  if (!list) return <p className="empty">Loading…</p>;
  if (!list.length) return <p className="empty">{empty}</p>;
  return <div className="grid">{list.map((v) => <VideoCard key={v.id} v={v} />)}</div>;
}
