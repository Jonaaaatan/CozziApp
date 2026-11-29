begin;

create table if not exists public.guest_data_imports (
  user_id uuid not null references public.profiles (id) on delete cascade,
  source_id uuid not null,
  payload_hash text not null,
  result jsonb not null default '{}'::jsonb,
  imported_at timestamptz not null default now(),
  primary key (user_id, source_id)
);

alter table public.guest_data_imports enable row level security;
revoke all on public.guest_data_imports from public, anon, authenticated;

create or replace function public.import_guest_data(p_source_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_payload_hash text;
  v_saved_hash text;
  v_saved_result jsonb;
  v_inserted boolean;
  v_profile public.profiles%rowtype;
  v_item jsonb;
  v_old_recipe_id text;
  v_new_recipe_id text;
  v_recipe_map jsonb := '{}'::jsonb;
  v_preferences jsonb;
  v_allergies text[];
  v_merged_allergies text[];
  v_recipe_count integer := 0;
  v_favorite_count integer := 0;
  v_history_count integer := 0;
  v_pantry_count integer := 0;
  v_shopping_count integer := 0;
  v_preferences_count integer := 0;
  v_avatar_count integer := 0;
  v_rows integer;
  v_recipe_exists boolean;
begin
  if v_user_id is null then
    raise exception 'Authentication is required';
  end if;
  if p_source_id is null then
    raise exception 'Import source id is required';
  end if;
  if jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception 'Import payload must be an object';
  end if;
  if jsonb_typeof(coalesce(p_payload -> 'recipes', '[]'::jsonb)) is distinct from 'array'
    or jsonb_typeof(coalesce(p_payload -> 'pantryItems', '[]'::jsonb)) is distinct from 'array'
    or jsonb_typeof(coalesce(p_payload -> 'shoppingList', '[]'::jsonb)) is distinct from 'array'
    or jsonb_typeof(coalesce(p_payload -> 'favorites', '[]'::jsonb)) is distinct from 'array'
    or jsonb_typeof(coalesce(p_payload -> 'history', '[]'::jsonb)) is distinct from 'array'
    or jsonb_typeof(coalesce(p_payload -> 'allergies', '[]'::jsonb)) is distinct from 'array' then
    raise exception 'Import payload contains an invalid collection';
  end if;

  v_payload_hash := md5(p_payload::text);
  select payload_hash, result
    into v_saved_hash, v_saved_result
    from public.guest_data_imports
    where user_id = v_user_id and source_id = p_source_id
    for update;
  if found then
    if v_saved_hash <> v_payload_hash then
      raise exception 'This import source was already used with different data';
    end if;
    return jsonb_set(v_saved_result, '{alreadyImported}', 'true'::jsonb, true);
  end if;

  v_inserted := false;
  insert into public.guest_data_imports (user_id, source_id, payload_hash)
  values (v_user_id, p_source_id, v_payload_hash)
  on conflict (user_id, source_id) do nothing
  returning true into v_inserted;
  if not coalesce(v_inserted, false) then
    select payload_hash, result
      into v_saved_hash, v_saved_result
      from public.guest_data_imports
      where user_id = v_user_id and source_id = p_source_id
      for update;
    if v_saved_hash <> v_payload_hash then
      raise exception 'This import source was already used with different data';
    end if;
    return jsonb_set(v_saved_result, '{alreadyImported}', 'true'::jsonb, true);
  end if;

  select *
    into v_profile
    from public.profiles
    where id = v_user_id
    for update;
  if not found then
    raise exception 'User profile was not found';
  end if;

  select coalesce(array_agg(value), '{}'::text[])
    into v_allergies
    from jsonb_array_elements_text(coalesce(p_payload -> 'allergies', '[]'::jsonb)) as item(value);

  select coalesce(array_agg(value order by lower(value)), '{}'::text[])
    into v_merged_allergies
    from (
      select distinct on (lower(btrim(value))) btrim(value) as value
        from unnest(coalesce(v_profile.allergies, '{}'::text[]) || v_allergies) as item(value)
        where nullif(btrim(value), '') is not null
        order by lower(btrim(value)), btrim(value)
    ) as unique_allergies;

  update public.profiles
    set allergies = v_merged_allergies,
        updated_at = now()
    where id = v_user_id;

  v_preferences := coalesce(p_payload -> 'preferences', '{}'::jsonb);
  if jsonb_typeof(v_preferences) is distinct from 'object' then
    raise exception 'Profile preferences must be an object';
  end if;

  if v_profile.default_servings is null
    and v_profile.read_aloud is true
    and v_profile.speech_rate = 1
    and v_profile.auto_hands_free is false
    and v_profile.timer_sound_enabled is true
    and v_profile.timer_vibration_enabled is true then
    update public.profiles
      set default_servings = nullif(v_preferences ->> 'default_servings', '')::integer,
          read_aloud = coalesce((v_preferences ->> 'read_aloud')::boolean, true),
          speech_rate = coalesce((v_preferences ->> 'speech_rate')::real, 1),
          auto_hands_free = coalesce((v_preferences ->> 'auto_hands_free')::boolean, false),
          timer_sound_enabled = coalesce((v_preferences ->> 'timer_sound_enabled')::boolean, true),
          timer_vibration_enabled = coalesce((v_preferences ->> 'timer_vibration_enabled')::boolean, true),
          updated_at = now()
      where id = v_user_id;
    if v_preferences is distinct from jsonb_build_object(
      'default_servings', null,
      'read_aloud', true,
      'speech_rate', 1,
      'auto_hands_free', false,
      'timer_sound_enabled', true,
      'timer_vibration_enabled', true
    ) then
      v_preferences_count := 1;
    end if;
  end if;

  if v_profile.avatar_id = 'chef'
    and (p_payload ->> 'avatarId') in ('pan', 'cupcake', 'salad', 'pizza') then
    update public.profiles
      set avatar_id = p_payload ->> 'avatarId',
          updated_at = now()
      where id = v_user_id;
    v_avatar_count := 1;
  end if;

  for v_item in
    select value from jsonb_array_elements(coalesce(p_payload -> 'recipes', '[]'::jsonb))
  loop
    v_old_recipe_id := nullif(btrim(v_item ->> 'id'), '');
    if v_old_recipe_id is null then
      raise exception 'Imported recipe is missing its id';
    end if;
    v_new_recipe_id := 'guest-' || replace(v_user_id::text, '-', '') || '-' ||
      substr(md5(p_source_id::text || ':' || v_old_recipe_id), 1, 24);
    v_recipe_map := v_recipe_map || jsonb_build_object(v_old_recipe_id, v_new_recipe_id);
    perform public.save_user_recipe(v_item || jsonb_build_object('id', v_new_recipe_id));
    v_recipe_count := v_recipe_count + 1;
  end loop;

  for v_item in
    select value from jsonb_array_elements(coalesce(p_payload -> 'favorites', '[]'::jsonb))
  loop
    v_old_recipe_id := coalesce(v_item #>> '{}', v_item ->> 'recipeId');
    v_new_recipe_id := coalesce(v_recipe_map ->> v_old_recipe_id, v_old_recipe_id);
    select exists (
      select 1 from public.recipes
      where id = v_new_recipe_id and (owner_id is null or owner_id = v_user_id)
    ) into v_recipe_exists;
    if v_recipe_exists then
      insert into public.favorites (user_id, recipe_id)
      values (v_user_id, v_new_recipe_id)
      on conflict (user_id, recipe_id) do nothing;
      get diagnostics v_rows = row_count;
      v_favorite_count := v_favorite_count + v_rows;
    end if;
  end loop;

  for v_item in
    select value from jsonb_array_elements(coalesce(p_payload -> 'history', '[]'::jsonb))
  loop
    v_old_recipe_id := nullif(v_item ->> 'recipeId', '');
    v_new_recipe_id := coalesce(v_recipe_map ->> v_old_recipe_id, v_old_recipe_id);
    select exists (
      select 1 from public.recipes
      where id = v_new_recipe_id and (owner_id is null or owner_id = v_user_id)
    ) into v_recipe_exists;
    insert into public.recipe_history (
      user_id, recipe_id, recipe_title, category, completed_at, progress
    )
    values (
      v_user_id,
      case when v_recipe_exists then v_new_recipe_id else null end,
      coalesce(nullif(v_item ->> 'title', ''), 'Receta importada'),
      coalesce(nullif(v_item ->> 'category', ''), 'Otra'),
      coalesce(nullif(v_item ->> 'date', '')::timestamptz, now()),
      greatest(0, least(1, coalesce(nullif(v_item ->> 'progress', '')::numeric, 1)))
    );
    v_history_count := v_history_count + 1;
  end loop;

  for v_item in
    select value from jsonb_array_elements(coalesce(p_payload -> 'pantryItems', '[]'::jsonb))
  loop
    if nullif(btrim(v_item ->> 'name'), '') is null then
      raise exception 'Imported pantry item is missing its name';
    end if;
    insert into public.pantry_items (user_id, name, quantity)
    values (v_user_id, btrim(v_item ->> 'name'), coalesce(v_item ->> 'quantity', ''))
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_pantry_count := v_pantry_count + v_rows;
  end loop;

  for v_item in
    select value from jsonb_array_elements(coalesce(p_payload -> 'shoppingList', '[]'::jsonb))
  loop
    if nullif(btrim(v_item ->> 'label'), '') is null then
      raise exception 'Imported shopping item is missing its label';
    end if;
    v_old_recipe_id := nullif(v_item ->> 'recipeId', '');
    v_new_recipe_id := coalesce(v_recipe_map ->> v_old_recipe_id, v_old_recipe_id);
    select exists (
      select 1 from public.recipes
      where id = v_new_recipe_id and (owner_id is null or owner_id = v_user_id)
    ) into v_recipe_exists;
    if exists (
      select 1 from public.shopping_list_items
      where user_id = v_user_id
        and lower(btrim(label)) = lower(btrim(v_item ->> 'label'))
        and lower(btrim(category)) = lower(btrim(coalesce(v_item ->> 'category', 'Otros')))
    ) then
      continue;
    end if;
    insert into public.shopping_list_items (user_id, recipe_id, label, category, done)
    values (
      v_user_id,
      case when v_recipe_exists then v_new_recipe_id else null end,
      btrim(v_item ->> 'label'),
      coalesce(nullif(v_item ->> 'category', ''), 'Otros'),
      coalesce((v_item ->> 'done')::boolean, false)
    );
    v_shopping_count := v_shopping_count + 1;
  end loop;

  v_saved_result := jsonb_build_object(
    'alreadyImported', false,
    'counts', jsonb_build_object(
      'recipes', v_recipe_count,
      'favorites', v_favorite_count,
      'history', v_history_count,
      'pantryItems', v_pantry_count,
      'shoppingItems', v_shopping_count,
      'allergies', cardinality(v_allergies),
      'preferences', v_preferences_count,
      'avatar', v_avatar_count
    )
  );
  update public.guest_data_imports
    set result = v_saved_result
    where user_id = v_user_id and source_id = p_source_id;

  return v_saved_result;
end;
$$;

revoke all on function public.import_guest_data(uuid, jsonb) from public, anon;
grant execute on function public.import_guest_data(uuid, jsonb) to authenticated;

commit;
