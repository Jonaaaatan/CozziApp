alter table public.profiles
  add column if not exists auto_hands_free boolean not null default false;
