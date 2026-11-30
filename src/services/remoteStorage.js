import { supabase } from './supabase';
import {
  addRecipeToShoppingList as addLocalRecipeToShoppingList,
  addPantryItem as addLocalPantryItem,
  clearShoppingList as clearLocalShoppingList,
  deleteShoppingItem as deleteLocalShoppingItem,
  deleteUserRecipe as deleteLocalUserRecipe,
  deletePantryItem as deleteLocalPantryItem,
  GUEST_USER_ID,
  getPantryItems as getLocalPantryItems,
  getRecipes as getLocalRecipes,
  getShoppingList as getLocalShoppingList,
  getStoredRecipe,
  getUserRecipes as getLocalUserRecipes,
  saveUserRecipe as saveLocalUserRecipe,
  toggleShoppingItem as toggleLocalShoppingItem,
  updateShoppingItem as updateLocalShoppingItem,
  updatePantryItem as updateLocalPantryItem,
} from './storage';

const RECIPE_COLUMNS = [
  'id',
  'owner_id',
  'title',
  'category',
  'time',
  'difficulty',
  'servings',
  'steps',
  'timers',
  'tips',
  'recipe_ingredients(name,quantity,allergen,substitutable,substitute,position)',
].join(',');

const recipeCache = new Map();

const mapRecipe = (row) => ({
  id: row.id,
  ownerId: row.owner_id,
  title: row.title,
  category: row.category,
  time: row.time,
  difficulty: row.difficulty,
  servings: row.servings,
  steps: row.steps || [],
  timers: row.timers || {},
  tips: row.tips || {},
  ingredients: [...(row.recipe_ingredients || [])]
    .sort((a, b) => a.position - b.position)
    .map((item) => ({
      name: item.name,
      qty: item.quantity,
      allergen: item.allergen,
      substitutable: item.substitutable,
      substitute: item.substitute,
    })),
});

const cacheRecipes = (recipes) => recipes.forEach((recipe) => recipeCache.set(recipe.id, recipe));

export const getCachedRecipe = (recipeId) => recipeCache.get(recipeId) || null;

export const clearRecipeCache = () => recipeCache.clear();

export async function getRecipes(userId) {
  if (userId === GUEST_USER_ID) {
    const recipes = getLocalRecipes(userId);
    cacheRecipes(recipes);
    return recipes;
  }
  const { data, error } = await supabase
    .from('recipes')
    .select(RECIPE_COLUMNS)
    .or(`owner_id.is.null,owner_id.eq.${userId}`)
    .order('title');
  if (error) throw error;
  const recipes = data.map(mapRecipe);
  cacheRecipes(recipes);
  return recipes;
}

export async function getRecipeById(recipeId, userId) {
  if (userId === GUEST_USER_ID) {
    const recipe = getStoredRecipe(recipeId, userId);
    if (recipe) recipeCache.set(recipe.id, recipe);
    return recipe;
  }
  const { data, error } = await supabase
    .from('recipes')
    .select(RECIPE_COLUMNS)
    .eq('id', recipeId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const recipe = mapRecipe(data);
  recipeCache.set(recipe.id, recipe);
  return recipe;
}

export async function searchRecipes(query, userId) {
  const recipes = await getRecipes(userId);
  const normalize = (value) => value.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const value = normalize(query);
  if (!value) return recipes;
  return recipes.filter((recipe) =>
    normalize(recipe.title).includes(value) ||
    recipe.ingredients.some((item) => normalize(item.name).includes(value))
  );
}

export async function getUserRecipes(userId) {
  if (userId === GUEST_USER_ID) {
    const recipes = getLocalUserRecipes(userId);
    cacheRecipes(recipes);
    return recipes;
  }
  const { data, error } = await supabase
    .from('recipes')
    .select(RECIPE_COLUMNS)
    .eq('owner_id', userId)
    .order('title');
  if (error) throw error;
  const recipes = data.map(mapRecipe);
  cacheRecipes(recipes);
  return recipes;
}

export async function saveUserRecipe(recipe, userId) {
  const payload = {
    id: recipe.id,
    title: recipe.title.trim(),
    category: recipe.category || 'Otra',
    time: Number(recipe.time) || 0,
    difficulty: recipe.difficulty || 'Fácil',
    servings: Number(recipe.servings) || 1,
    steps: recipe.steps || [],
    timers: recipe.timers || {},
    tips: recipe.tips || {},
    ingredients: recipe.ingredients || [],
  };
  if (userId === GUEST_USER_ID) {
    const saved = saveLocalUserRecipe(payload, userId);
    recipeCache.set(saved.id, saved);
    return saved;
  }
  const { error } = await supabase.rpc('save_user_recipe', { recipe_data: payload });
  if (error) throw error;

  const saved = { ...recipe, ownerId: userId };
  recipeCache.set(saved.id, saved);
  return saved;
}

export async function deleteUserRecipe(recipeId, userId) {
  if (userId === GUEST_USER_ID) {
    const deleted = deleteLocalUserRecipe(recipeId, userId);
    recipeCache.delete(recipeId);
    return deleted;
  }
  const { data, error } = await supabase
    .from('recipes')
    .delete()
    .eq('id', recipeId)
    .eq('owner_id', userId)
    .select('id');
  if (error) throw error;
  recipeCache.delete(recipeId);
  return data.length > 0;
}

const categoryForIngredient = (ingredient) => {
  const name = ingredient.toLocaleLowerCase();
  if (/pollo|carne|\bres\b|cerdo|pescado|camar[oó]n/.test(name)) return 'Carnes';
  if (/queso|leche|crema|mantequilla|yogur/.test(name)) return 'Lácteos';
  if (/jitomate|tomate|cebolla|ajo|chile|lechuga|zanahoria|lim[oó]n/.test(name)) return 'Verduras';
  return 'Otros';
};

export async function addRecipeToShoppingList(userId, recipe, ingredients = recipe.ingredients) {
  if (!ingredients.length) return;
  if (userId === GUEST_USER_ID) {
    addLocalRecipeToShoppingList(userId, recipe.id, ingredients.map((item) => item.name));
    return;
  }
  const items = ingredients.map((ingredient) => ({
    user_id: userId,
    recipe_id: recipe.id,
    label: `${ingredient.qty} ${ingredient.name}`.trim(),
    category: categoryForIngredient(ingredient.name),
  }));
  const { error } = await supabase.from('shopping_list_items').insert(items);
  if (error) throw error;
}

export async function getShoppingList(userId) {
  if (userId === GUEST_USER_ID) return getLocalShoppingList(userId);
  const { data, error } = await supabase
    .from('shopping_list_items')
    .select('id,label,category,done,recipe_id')
    .eq('user_id', userId)
    .order('category')
    .order('label');
  if (error) throw error;
  return data.map((item) => ({ ...item, recipeId: item.recipe_id }));
}

export async function toggleShoppingItem(itemId, userId, done) {
  if (userId === GUEST_USER_ID) {
    toggleLocalShoppingItem(itemId, userId, done);
    return;
  }
  const { error } = await supabase
    .from('shopping_list_items')
    .update({ done })
    .eq('id', itemId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function updateShoppingItem(itemId, userId, label) {
  const normalizedLabel = String(label || '').trim();
  if (!normalizedLabel) throw new Error('Escribe el nombre del ingrediente.');
  if (userId === GUEST_USER_ID) {
    return updateLocalShoppingItem(itemId, userId, normalizedLabel);
  }
  const { data, error } = await supabase
    .from('shopping_list_items')
    .update({ label: normalizedLabel })
    .eq('id', itemId)
    .eq('user_id', userId)
    .select('id,label,category,done,recipe_id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('No se encontró el ingrediente en tu lista.');
  return { ...data, recipeId: data.recipe_id };
}

export async function deleteShoppingItem(itemId, userId) {
  if (userId === GUEST_USER_ID) return deleteLocalShoppingItem(itemId, userId);
  const { data, error } = await supabase
    .from('shopping_list_items')
    .delete()
    .eq('id', itemId)
    .eq('user_id', userId)
    .select('id');
  if (error) throw error;
  return data.length > 0;
}

export async function clearShoppingList(userId) {
  if (userId === GUEST_USER_ID) {
    clearLocalShoppingList(userId);
    return;
  }
  const { error } = await supabase
    .from('shopping_list_items')
    .delete()
    .eq('user_id', userId);
  if (error) throw error;
}

export async function getPantryItems(userId) {
  if (userId === GUEST_USER_ID) return getLocalPantryItems(userId);
  const { data, error } = await supabase
    .from('pantry_items')
    .select('id,name,quantity')
    .eq('user_id', userId)
    .order('name');
  if (error) throw error;
  return data;
}

export async function addPantryItem(userId, item) {
  const payload = {
    name: String(item.name || '').trim(),
    quantity: String(item.quantity || '').trim(),
  };
  if (!payload.name) throw new Error('Escribe el nombre del ingrediente.');
  if (userId === GUEST_USER_ID) return addLocalPantryItem(userId, payload);
  const { data, error } = await supabase
    .from('pantry_items')
    .insert({ ...payload, user_id: userId })
    .select('id,name,quantity')
    .single();
  if (error) throw error;
  return data;
}

export async function updatePantryItem(userId, itemId, item) {
  const payload = {
    name: String(item.name || '').trim(),
    quantity: String(item.quantity || '').trim(),
  };
  if (!payload.name) throw new Error('Escribe el nombre del ingrediente.');
  if (userId === GUEST_USER_ID) return updateLocalPantryItem(userId, itemId, payload);
  const { data, error } = await supabase
    .from('pantry_items')
    .update(payload)
    .eq('id', itemId)
    .eq('user_id', userId)
    .select('id,name,quantity')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('No se encontró el ingrediente en tu despensa.');
  return data;
}

export async function deletePantryItem(itemId, userId) {
  if (userId === GUEST_USER_ID) return deleteLocalPantryItem(itemId, userId);
  const { data, error } = await supabase
    .from('pantry_items')
    .delete()
    .eq('id', itemId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  return !!data;
}
