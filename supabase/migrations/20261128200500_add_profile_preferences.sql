alter table public.profiles
  add column if not exists default_servings integer
    check (default_servings between 1 and 100),
  add column if not exists read_aloud boolean not null default true,
  add column if not exists speech_rate real not null default 1
    check (speech_rate between 0.5 and 2),
  add column if not exists timer_sound_enabled boolean not null default true,
  add column if not exists timer_vibration_enabled boolean not null default true;
