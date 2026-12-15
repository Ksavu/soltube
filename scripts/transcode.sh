#!/usr/bin/env bash
# Compress SolTube videos: download from R2, re-encode to H.264 (max 1080p), upload, update DB, delete original.
# Usage: transcode.sh <video_id|all>
# Env: SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET
set -euo pipefail

TARGET="${1:?video id or 'all'}"
export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" AWS_DEFAULT_REGION=auto
# Newer AWS CLI checksum defaults are not fully supported by R2.
export AWS_REQUEST_CHECKSUM_CALCULATION=WHEN_REQUIRED AWS_RESPONSE_CHECKSUM_VALIDATION=WHEN_REQUIRED
S3="aws s3 --endpoint-url https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
API="${SUPABASE_URL%/}/rest/v1/videos"
H=(-H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY")

if [ "$TARGET" = "all" ]; then
  IDS=$(curl -fsS "${H[@]}" "$API?processed=eq.false&select=id&order=created_at.asc&limit=200" | jq -r '.[].id')
else
  [[ "$TARGET" =~ ^[0-9a-f-]{36}$ ]] || { echo "Bad video id"; exit 1; }
  IDS="$TARGET"
fi

mark_done() { # $1=id, optional $2=json patch
  local body="${2:-{\}}"
  body=$(jq -c '. + {processed: true}' <<<"$body")
  curl -fsS -X PATCH "${H[@]}" -H "Content-Type: application/json" -H "Prefer: return=minimal" "$API?id=eq.$1" -d "$body"
}

for ID in $IDS; do
  echo "== $ID"
  ROW=$(curl -fsS "${H[@]}" "$API?id=eq.$ID&select=object_key,processed")
  KEY=$(jq -r '.[0].object_key // empty' <<<"$ROW")
  if [ -z "$KEY" ]; then echo "not found, skipping"; continue; fi
  if [ "$(jq -r '.[0].processed' <<<"$ROW")" = "true" ]; then echo "already processed"; continue; fi

  WORK=$(mktemp -d); IN="$WORK/in"; OUT="$WORK/out.mp4"
  $S3 cp "s3://$R2_BUCKET/$KEY" "$IN" --only-show-errors
  IN_SIZE=$(stat -c%s "$IN")

  # Long side at most 1920 (1080p landscape or portrait), even dimensions, web-friendly MP4.
  ffmpeg -hide_banner -loglevel error -y -i "$IN" \
    -vf "scale='if(gte(iw,ih),min(1920,iw),-2)':'if(gte(iw,ih),-2,min(1920,ih))',scale=trunc(iw/2)*2:trunc(ih/2)*2" \
    -c:v libx264 -preset veryfast -crf 23 -maxrate 5M -bufsize 10M -pix_fmt yuv420p \
    -c:a aac -b:a 128k -ac 2 -movflags +faststart "$OUT"
  OUT_SIZE=$(stat -c%s "$OUT")
  echo "size: $IN_SIZE -> $OUT_SIZE bytes"

  if [ "$OUT_SIZE" -ge $(( IN_SIZE * 9 / 10 )) ] && [[ "$KEY" == *.mp4 ]]; then
    echo "already small enough, keeping original"
    mark_done "$ID"
  else
    NEW_KEY="${KEY%.*}-c.mp4"
    $S3 cp "$OUT" "s3://$R2_BUCKET/$NEW_KEY" --content-type video/mp4 --only-show-errors
    mark_done "$ID" "$(jq -nc --arg k "$NEW_KEY" --argjson s "$OUT_SIZE" '{object_key: $k, size_bytes: $s}')"
    $S3 rm "s3://$R2_BUCKET/$KEY" --only-show-errors
    echo "replaced $KEY -> $NEW_KEY"
  fi
  rm -rf "$WORK"
done
