import { DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { adminClient, handle, HttpError, requireUser } from '@/lib/server';
import { BUCKET, r2 } from '@/lib/r2';
import { CATEGORIES } from '@/lib/config';
import { ALL_GENRES } from '@/lib/genres';

export const runtime = 'nodejs';

async function head(key: string) {
  try { return await r2().send(new HeadObjectCommand({ Bucket: BUCKET(), Key: key })); } catch { return null; }
}
async function remove(key?: string | null) {
  if (key) await r2().send(new DeleteObjectCommand({ Bucket: BUCKET(), Key: key })).catch(() => {});
}

// Finalize an upload: check the files exist in R2 and create the video row.
export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const b = await req.json();
  const title = String(b.title || '').trim().slice(0, 100);
  const description = String(b.description || '').slice(0, 5000);
  const category = String(b.category || '');
  const genre = category === 'music' && ALL_GENRES.includes(b.genre) ? b.genre : null;
  if (!title) throw new HttpError(400, 'Add a title');
  if (!CATEGORIES.some((c) => c.id === category)) throw new HttpError(400, 'Pick a category');
  const own = `videos/${user.id}/`, ownThumb = `thumbs/${user.id}/`;
  if (typeof b.objectKey !== 'string' || !b.objectKey.startsWith(own)) throw new HttpError(400, 'Bad upload');
  if (b.thumbKey && (typeof b.thumbKey !== 'string' || !b.thumbKey.startsWith(ownThumb))) throw new HttpError(400, 'Bad thumbnail');

  const obj = await head(b.objectKey);
  if (!obj) throw new HttpError(400, 'Upload not found, try again');
  const maxMb = Number(process.env.MAX_UPLOAD_MB || 500);
  if ((obj.ContentLength || 0) > maxMb * 1024 * 1024) { await remove(b.objectKey); throw new HttpError(400, `Videos can be up to ${maxMb} MB`); }
  const thumbOk = b.thumbKey ? !!(await head(b.thumbKey)) : false;

  const { data, error } = await adminClient().from('videos').insert({
    creator_id: user.id, title, description, category, genre,
    object_key: b.objectKey, thumb_key: thumbOk ? b.thumbKey : null,
    duration_sec: Math.max(0, Math.round(Number(b.duration) || 0)),
    width: Number(b.width) || null, height: Number(b.height) || null,
    size_bytes: obj.ContentLength || null,
  }).select('id').single();
  if (error) throw error;
  await startTranscode(data.id);
  return { id: data.id };
});

// Ask GitHub Actions to compress the new video. If it fails, the original still plays.
async function startTranscode(videoId: string) {
  const repo = process.env.GITHUB_REPO, token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!repo || !token) return;
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: JSON.stringify({ event_type: 'transcode', client_payload: { video_id: videoId } }),
    });
    if (!r.ok) console.error('transcode dispatch failed', r.status, await r.text());
  } catch (e) { console.error('transcode dispatch failed', e); }
}

// Delete own video and its files.
export const DELETE = handle(async (req) => {
  const user = await requireUser(req);
  const { id } = await req.json();
  const db = adminClient();
  const { data: v } = await db.from('videos').select('id, creator_id, object_key, thumb_key').eq('id', id).single();
  if (!v || v.creator_id !== user.id) throw new HttpError(404, 'Video not found');
  await db.from('videos').delete().eq('id', id);
  await remove(v.object_key); await remove(v.thumb_key);
  return { ok: true };
});
