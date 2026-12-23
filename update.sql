begin;
alter table public.songs enable row level security;
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.songs to authenticated;
drop policy if exists own_read on public.songs;
create policy own_read on public.songs for select to authenticated using (true);
commit;
