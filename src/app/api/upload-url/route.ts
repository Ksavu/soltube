import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';
import { adminClient, handle, HttpError, requireUser } from '@/lib/server';
import { BUCKET, r2 } from '@/lib/r2';

export const runtime = 'nodejs';

const VIDEO_TYPES: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm' };

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { kind, contentType, size } = await req.json();
  const maxMb = Number(process.env.MAX_UPLOAD_MB || 500);
  let key: string;
  if (kind === 'video') {
    const ext = VIDEO_TYPES[contentType];
    if (!ext) throw new HttpError(400, 'Upload an MP4 (H.264) or WebM video');
    if (!(size > 0) || size > maxMb * 1024 * 1024) throw new HttpError(400, `Videos can be up to ${maxMb} MB`);
    const since = new Date(Date.now() - 86400000).toISOString();
    const { count } = await adminClient().from('videos').select('id', { count: 'exact', head: true }).eq('creator_id', user.id).gte('created_at', since);
    const limit = Number(process.env.DAILY_UPLOAD_LIMIT || 10);
    if ((count || 0) >= limit) throw new HttpError(429, `Upload limit is ${limit} videos per day`);
    key = `videos/${user.id}/${randomUUID()}.${ext}`;
  } else if (kind === 'thumb') {
    if (contentType !== 'image/jpeg') throw new HttpError(400, 'Thumbnail must be JPEG');
    if (!(size > 0) || size > 2 * 1024 * 1024) throw new HttpError(400, 'Thumbnail too large');
    key = `thumbs/${user.id}/${randomUUID()}.jpg`;
  } else throw new HttpError(400, 'Unknown upload kind');

  const url = await getSignedUrl(r2(), new PutObjectCommand({ Bucket: BUCKET(), Key: key, ContentType: contentType }), { expiresIn: 900 });
  return { url, key };
});
