create table public.songs (id uuid primary key default gen_random_uuid(), owner uuid not null default auth.uid(), guest text not null check(length(guest) between 1 and 100), title text not null, video_id text not null check(video_id ~ '^[A-Za-z0-9_-]{11}$'), status text not null default 'offen' check(status in ('offen','gesungen')), created_at timestamptz default now());
alter table public.songs enable row level security;
create policy own_read on public.songs for select to authenticated using (owner=auth.uid() or (auth.jwt()->>'email') = 'andi_schmidt@posteo.de');
create policy own_insert on public.songs for insert to authenticated with check(owner=auth.uid() and status='offen');
create policy own_delete on public.songs for delete to authenticated using(owner=auth.uid() or (auth.jwt()->>'email')='andi_schmidt@posteo.de');
create policy admin_update on public.songs for update to authenticated using((auth.jwt()->>'email')='andi_schmidt@posteo.de') with check((auth.jwt()->>'email')='andi_schmidt@posteo.de');
