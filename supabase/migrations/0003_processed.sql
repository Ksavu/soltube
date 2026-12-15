-- Marks videos that the GitHub Actions worker has already compressed.
alter table public.videos add column if not exists processed boolean not null default false;
