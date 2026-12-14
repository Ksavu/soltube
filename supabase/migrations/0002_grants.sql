-- Needed on Supabase projects where new tables are not exposed to the Data API automatically.
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, delete on public.subscriptions, public.saves, public.likes, public.comments to authenticated;
grant insert on public.messages to authenticated;
grant delete on public.history, public.videos to authenticated;
grant update (handle, display_name, bio) on public.profiles to authenticated;
grant update (title, description, category, genre) on public.videos to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
