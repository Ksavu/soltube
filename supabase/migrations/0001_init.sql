-- SolTube initial schema. Run in Supabase SQL editor (or `supabase db push`).

create extension if not exists pgcrypto;

-- PROFILES ------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  handle text unique not null check (handle ~ '^[a-z0-9_]{3,30}$'),
  display_name text not null default 'New creator' check (char_length(display_name) between 1 and 60),
  bio text not null default '' check (char_length(bio) <= 1000),
  avatar_color text not null default '#6935e1',
  wallet text unique,
  verified boolean not null default false,
  subscriber_count int not null default 0,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  colors text[] := array['#be384e','#a94726','#8f3add','#296ed6','#168481','#7c3aed','#e11d48','#ea580c','#0284c7','#15803d','#db2777','#6935e1'];
  nm text;
begin
  nm := coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(coalesce(new.email,''), '@', 1));
  if nm is null or nm = '' then nm := 'New creator'; end if;
  insert into public.profiles (id, handle, display_name, avatar_color)
  values (new.id, 'user_' || substr(replace(new.id::text,'-',''), 1, 10), left(nm, 60),
          colors[1 + (abs(hashtext(new.id::text)) % array_length(colors,1))]);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
create policy "profiles are public" on public.profiles for select using (true);
-- Users may edit their own name/bio/handle; wallet and verified are set by the server only.
create policy "update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
revoke update on public.profiles from anon, authenticated;
grant update (handle, display_name, bio) on public.profiles to authenticated;

-- VIDEOS --------------------------------------------------------------------
create table public.videos (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  description text not null default '' check (char_length(description) <= 5000),
  category text not null,
  genre text,
  object_key text not null,
  thumb_key text,
  duration_sec int not null default 0,
  width int, height int,
  size_bytes bigint,
  views bigint not null default 0,
  like_count int not null default 0,
  created_at timestamptz not null default now()
);
create index videos_created_idx on public.videos (created_at desc);
create index videos_creator_idx on public.videos (creator_id, created_at desc);
create index videos_category_idx on public.videos (category, created_at desc);

alter table public.videos enable row level security;
create policy "videos are public" on public.videos for select using (true);
-- Inserts go through /api/videos (service role) so uploads can be checked.
create policy "delete own videos" on public.videos for delete using (auth.uid() = creator_id);
create policy "update own videos" on public.videos for update using (auth.uid() = creator_id) with check (auth.uid() = creator_id);
revoke update on public.videos from anon, authenticated;
grant update (title, description, category, genre) on public.videos to authenticated;

-- SUBSCRIPTIONS, SAVES, LIKES, HISTORY --------------------------------------
create table public.subscriptions (
  subscriber_id uuid references public.profiles on delete cascade,
  channel_id uuid references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (subscriber_id, channel_id),
  check (subscriber_id <> channel_id)
);
create table public.saves (
  user_id uuid references public.profiles on delete cascade,
  video_id uuid references public.videos on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, video_id)
);
create table public.likes (
  user_id uuid references public.profiles on delete cascade,
  video_id uuid references public.videos on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, video_id)
);
create table public.history (
  user_id uuid references public.profiles on delete cascade,
  video_id uuid references public.videos on delete cascade,
  watched_at timestamptz not null default now(),
  primary key (user_id, video_id)
);

alter table public.subscriptions enable row level security;
alter table public.saves enable row level security;
alter table public.likes enable row level security;
alter table public.history enable row level security;

create policy "own subs read" on public.subscriptions for select using (auth.uid() = subscriber_id);
create policy "own subs write" on public.subscriptions for insert with check (auth.uid() = subscriber_id);
create policy "own subs delete" on public.subscriptions for delete using (auth.uid() = subscriber_id);
create policy "own saves read" on public.saves for select using (auth.uid() = user_id);
create policy "own saves write" on public.saves for insert with check (auth.uid() = user_id);
create policy "own saves delete" on public.saves for delete using (auth.uid() = user_id);
create policy "own likes read" on public.likes for select using (auth.uid() = user_id);
create policy "own likes write" on public.likes for insert with check (auth.uid() = user_id);
create policy "own likes delete" on public.likes for delete using (auth.uid() = user_id);
create policy "own history read" on public.history for select using (auth.uid() = user_id);
create policy "own history delete" on public.history for delete using (auth.uid() = user_id);

-- Counters
create or replace function public.bump_subscriber_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update profiles set subscriber_count = subscriber_count + 1 where id = new.channel_id;
  else update profiles set subscriber_count = greatest(subscriber_count - 1, 0) where id = old.channel_id; end if;
  return null;
end $$;
create trigger subs_count after insert or delete on public.subscriptions for each row execute function public.bump_subscriber_count();

create or replace function public.bump_like_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update videos set like_count = like_count + 1 where id = new.video_id;
  else update videos set like_count = greatest(like_count - 1, 0) where id = old.video_id; end if;
  return null;
end $$;
create trigger likes_count after insert or delete on public.likes for each row execute function public.bump_like_count();

-- COMMENTS ------------------------------------------------------------------
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index comments_video_idx on public.comments (video_id, created_at desc);
alter table public.comments enable row level security;
create policy "comments are public" on public.comments for select using (true);
create policy "write own comments" on public.comments for insert with check (auth.uid() = user_id);
create policy "delete own comments" on public.comments for delete using (auth.uid() = user_id);

-- MESSAGES ------------------------------------------------------------------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles on delete cascade,
  recipient_id uuid not null references public.profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index messages_pair_idx on public.messages (sender_id, recipient_id, created_at desc);
create index messages_recipient_idx on public.messages (recipient_id, created_at desc);
alter table public.messages enable row level security;
create policy "read own messages" on public.messages for select using (auth.uid() in (sender_id, recipient_id));
create policy "send as self" on public.messages for insert with check (auth.uid() = sender_id);
alter publication supabase_realtime add table public.messages;

-- TIPS (inserted only by /api/tips after on-chain verification) ------------
create table public.tips (
  id uuid primary key default gen_random_uuid(),
  signature text unique not null,
  video_id uuid references public.videos on delete set null,
  from_user uuid not null,
  to_user uuid not null,
  amount_units bigint not null,       -- total sent, in token base units (USDC: 6 decimals)
  creator_units bigint not null,
  fee_units bigint not null,
  message text check (char_length(message) <= 200),
  created_at timestamptz not null default now(),
  constraint tips_from_user_fkey foreign key (from_user) references public.profiles on delete cascade,
  constraint tips_to_user_fkey foreign key (to_user) references public.profiles on delete cascade
);
alter table public.tips enable row level security;
create policy "read own tips" on public.tips for select using (auth.uid() in (from_user, to_user));

-- SOLCOINS (off-chain reward points) ---------------------------------------
create table public.coin_events (
  id bigserial primary key,
  user_id uuid not null references public.profiles on delete cascade,
  reason text not null,
  ref text not null,
  amount int not null,
  label text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, reason, ref)
);
alter table public.coin_events enable row level security;
create policy "read own coins" on public.coin_events for select using (auth.uid() = user_id);

create or replace function public.coins_on_save() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into coin_events (user_id, reason, ref, amount, label)
  select new.user_id, 'save', new.video_id::text, 3, 'First save: ' || v.title from videos v where v.id = new.video_id
  on conflict do nothing;
  return null;
end $$;
create trigger saves_coins after insert on public.saves for each row execute function public.coins_on_save();

create or replace function public.coins_on_tip() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into coin_events (user_id, reason, ref, amount, label)
  values (new.from_user, 'tip', to_char(new.created_at at time zone 'utc', 'YYYY-MM-DD'), 5, 'First tip of the day')
  on conflict do nothing;
  return null;
end $$;
create trigger tips_coins after insert on public.tips for each row execute function public.coins_on_tip();

-- RPCs ----------------------------------------------------------------------
-- Count a play. Signed-in users: one view per user per video per day, history and +10 coins on first play.
create or replace function public.record_view(p_video uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); last_seen timestamptz; t text;
begin
  if uid is null then
    update videos set views = views + 1 where id = p_video;
    return;
  end if;
  select watched_at into last_seen from history where user_id = uid and video_id = p_video;
  if last_seen is null or last_seen < now() - interval '1 day' then
    update videos set views = views + 1 where id = p_video;
  end if;
  insert into history (user_id, video_id, watched_at) values (uid, p_video, now())
  on conflict (user_id, video_id) do update set watched_at = now();
  select title into t from videos where id = p_video;
  if t is not null then
    insert into coin_events (user_id, reason, ref, amount, label)
    values (uid, 'play', p_video::text, 10, 'First play: ' || t) on conflict do nothing;
  end if;
end $$;
grant execute on function public.record_view(uuid) to anon, authenticated;

create or replace function public.discover_videos(n int default 24) returns setof public.videos
language sql stable as $$ select * from public.videos order by random() limit least(n, 60) $$;
grant execute on function public.discover_videos(int) to anon, authenticated;
