begin;

create or replace function public.save_user_recipe(recipe_data jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_recipe_id text;
begin
  v_recipe_id := recipe_data ->> 'id';
  if nullif(btrim(v_recipe_id), '') is null then
    raise exception 'Recipe id is required';
  end if;

  insert into public.recipes (
    id, owner_id, title, category, time, difficulty, servings, steps, timers, tips
  )
  values (
    v_recipe_id,
    auth.uid(),
    btrim(recipe_data ->> 'title'),
    coalesce(nullif(recipe_data ->> 'category', ''), 'Otra'),
    coalesce(nullif(recipe_data ->> 'time', '')::integer, 0),
    coalesce(nullif(recipe_data ->> 'difficulty', ''), 'Fácil'),
    coalesce(nullif(recipe_data ->> 'servings', '')::integer, 1),
    coalesce(recipe_data -> 'steps', '[]'::jsonb),
    coalesce(recipe_data -> 'timers', '{}'::jsonb),
    coalesce(recipe_data -> 'tips', '{}'::jsonb)
  )
  on conflict (id) do update set
    title = excluded.title,
    category = excluded.category,
    time = excluded.time,
    difficulty = excluded.difficulty,
    servings = excluded.servings,
    steps = excluded.steps,
    timers = excluded.timers,
    tips = excluded.tips,
    updated_at = now()
  where public.recipes.owner_id = auth.uid();

  if not found then
    raise exception 'Recipe does not exist or is not owned by the current user'
      using errcode = '42501';
  end if;

  delete from public.recipe_ingredients
  where public.recipe_ingredients.recipe_id = v_recipe_id;

  insert into public.recipe_ingredients (
    recipe_id, name, quantity, allergen, substitutable, substitute, position
  )
  select
    v_recipe_id,
    btrim(item.ingredient ->> 'name'),
    coalesce(item.ingredient ->> 'qty', ''),
    nullif(item.ingredient ->> 'allergen', ''),
    coalesce((item.ingredient ->> 'substitutable')::boolean, false),
    nullif(item.ingredient ->> 'substitute', ''),
    (item.ordinality - 1)::integer
  from jsonb_array_elements(coalesce(recipe_data -> 'ingredients', '[]'::jsonb))
    with ordinality as item(ingredient, ordinality)
  where nullif(btrim(item.ingredient ->> 'name'), '') is not null;
end;
$$;

revoke all on function public.save_user_recipe(jsonb) from public;
grant execute on function public.save_user_recipe(jsonb) to authenticated;

commit;
