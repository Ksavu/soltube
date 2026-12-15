# SolTube

YouTube-like video platform with a music section and USDC tips on Solana.

- **Stack:** Next.js 15, Supabase (Postgres, Auth, Realtime), Cloudflare R2 (video storage, free egress), Solana wallet-adapter
- **Sign-in:** email + password, magic link, Google, Sign in with Solana. Email/Google users can link a wallet later (signed message).
- **Upload:** the browser uploads the MP4/WebM directly to R2 using a presigned URL; the thumbnail is cut from the video in the browser. No transcoding.
- **Tips:** one transaction with two USDC transfers: 95% to the creator, 5% to the platform (`NEXT_PUBLIC_FEE_BPS`). The server checks the transaction on-chain before recording it.
- **Also included:** subscriptions, likes, saves, history, comments, real-time messages, SolCoins (points: +10 first play, +3 first save, +5 first tip of the day).

---

## 1. Supabase

1. Create a project at supabase.com.
2. **SQL Editor** → paste and run `supabase/migrations/0001_init.sql`.
3. **Authentication → Providers**
   - **Email:** on (confirming emails is recommended).
   - **Google:** on. In Google Cloud Console create an OAuth Client ID (Web). Set the Authorized redirect URI to `https://<project>.supabase.co/auth/v1/callback`, then paste the Client ID and Secret into Supabase.
   - **Web3 Wallet → Solana:** on.
4. **Authentication → URL Configuration**
   - Site URL: `https://your-domain`
   - Redirect URLs: `http://localhost:3000/**` and `https://your-domain/**`. Without these, Sign in with Solana and Google redirects don't work.
5. **Authentication → Rate Limits:** set a Web3 limit (e.g. 30 per 5 min). Turning on CAPTCHA is recommended, because wallet accounts have no email.
6. **Project Settings → API:** copy the URL, the `anon` key and the `service_role` key (server only, never expose it in the frontend).

The verified badge is set manually: `update profiles set verified = true where handle = '...';`

## 2. Cloudflare R2

1. R2 → **Create bucket** `soltube`.
2. Bucket → Settings → **Public access**: turn on the r2.dev URL, or connect your own domain (better for production). That URL goes into `NEXT_PUBLIC_MEDIA_URL`.
3. Bucket → Settings → **CORS policy**:
   ```json
   [{ "AllowedOrigins": ["http://localhost:3000", "https://your-domain"],
      "AllowedMethods": ["PUT", "GET", "HEAD"],
      "AllowedHeaders": ["content-type"],
      "MaxAgeSeconds": 3600 }]
   ```
4. R2 → **Manage API tokens** → Create token with *Object Read & Write* permission, limited to this bucket. Copy the Access Key ID, Secret and Account ID.

Free tier: 10 GB storage, 1M writes and 10M reads per month, unlimited egress.

## 3. Solana

- Create a platform wallet (it receives the 5%) and put its address in `NEXT_PUBLIC_PLATFORM_WALLET`.
- Devnet test: SOL from faucet.solana.com, USDC from faucet.circle.com (choose Solana Devnet).
- The first tip to a new creator also creates their USDC account. The tipper pays about 0.002 SOL rent for that, once per creator.
- Mainnet: `NEXT_PUBLIC_SOLANA_CLUSTER=mainnet-beta`, a mainnet RPC (Helius etc.) in both RPC variables, and `NEXT_PUBLIC_USDC_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`.

## 4. Running locally

```bash
cp .env.example .env.local   # fill in the values
npm install --legacy-peer-deps
npm run dev                  # http://localhost:3000
```

## 5. Deploy (Vercel)

Import the repo, add every variable from `.env.example` under Environment Variables, and deploy. Add the production domain to the Supabase Redirect URLs and the R2 CORS policy.
Note: the Vercel Hobby plan is for non-commercial use only. Move to Pro once tips go live on mainnet.

## 6. Video compression (GitHub Actions)

After each upload the app triggers `.github/workflows/transcode.yml`. The worker downloads the original from R2, re-encodes it to H.264 (max 1080p, CRF 23, faststart), uploads the new file, updates the video row and deletes the original. If the new file isn't at least 10% smaller, the original stays.

1. Supabase SQL Editor: run `supabase/migrations/0003_processed.sql`.
2. GitHub repo → Settings → Secrets and variables → Actions → New repository secret, one for each of: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` (same values as `.env.local`).
3. GitHub → Settings (your account) → Developer settings → Fine-grained tokens → Generate: only this repo, permission **Contents: Read and write**. Put it in Vercel as `GITHUB_DISPATCH_TOKEN`, and add `GITHUB_REPO=owner/repo`.
4. Already uploaded videos: repo → Actions → Transcode videos → Run workflow → `all`.

Private repos get 2,000 free Actions minutes a month; public repos are unlimited.

## Known limits (MVP)

- Until the worker finishes (a few minutes), the original upload is served.
- Anonymous views are counted on every play. Signed-in users count at most once a day per video.
- No content reporting or moderation yet. Add it before opening to the public.
- SolCoins are database points, not a token.
