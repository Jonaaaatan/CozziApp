create table if not exists public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  quantity text not null default '',
  created_at timestamptz not null default now()
);

create unique index if not exists pantry_items_user_name_key
  on public.pantry_items (user_id, lower(name));

alter table public.pantry_items enable row level security;

drop policy if exists "Users can manage their pantry items" on public.pantry_items;
create policy "Users can manage their pantry items"
  on public.pantry_items for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.pantry_items to authenticated;
