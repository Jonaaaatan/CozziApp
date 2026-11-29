import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import AppScreen from '../components/AppScreen';
import AnimatedListItem from '../components/AnimatedListItem';
import AnimatedPressable from '../components/AnimatedPressable';
import CheckRow from '../components/CheckRow';
import Button from '../components/Button';
import SectionTitle from '../components/SectionTitle';
import {
  addPantryItem,
  addRecipeToShoppingList,
  deletePantryItem,
  getPantryItems,
  getRecipes,
  updatePantryItem,
} from '../services/remoteStorage';
import { useAuth } from '../context/AuthContext';
import { ROUTES } from '../navigation/routes';
import { confirmChoice } from '../utils/notify';
import { animateListLayout } from '../utils/animations';
import { useReducedMotionPreference } from '../context/ReducedMotionContext';
import { colors, radius } from '../theme';

const normalize = (value) => value.trim().toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const missingKey = ({ recipe, missing }) =>
  `${recipe.id}:${missing.map((item) => normalize(item.name)).sort().join('|')}`;
const ingredientMatches = (ingredient, available) => {
  const name = normalize(ingredient);
  return available.some((item) => {
    const search = normalize(item);
    const equivalent = (name === 'jitomate' && search === 'tomate') || (name === 'tomate' && search === 'jitomate');
    return equivalent || name.includes(search) || search.includes(name);
  });
};

export default function WhatCanICookScreen({ navigation }) {
  const { user } = useAuth();
  const reduceMotion = useReducedMotionPreference();
  const [text, setText] = useState('');
  const [recipes, setRecipes] = useState([]);
  const [pantryItems, setPantryItems] = useState([]);
  const [error, setError] = useState('');
  const [pantryError, setPantryError] = useState('');
  const [pantryLoading, setPantryLoading] = useState(true);
  const [ingredientName, setIngredientName] = useState('');
  const [ingredientQuantity, setIngredientQuantity] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [savingPantryItem, setSavingPantryItem] = useState(false);
  const [addingKeys, setAddingKeys] = useState([]);
  const [addedKeys, setAddedKeys] = useState([]);
  const [shoppingErrors, setShoppingErrors] = useState({});
  useEffect(() => {
    let active = true;
    getRecipes(user.id)
      .then((loadedRecipes) => { if (active) { setRecipes(loadedRecipes); setError(''); } })
      .catch((e) => { if (active) setError(`No se pudieron consultar las recetas: ${e.message}`); });
    return () => { active = false; };
  }, [user.id]);

  useEffect(() => {
    let active = true;
    setPantryLoading(true);
    getPantryItems(user.id)
      .then((items) => {
        if (active) {
          setPantryItems(items);
          setPantryError('');
        }
      })
      .catch((loadError) => {
        if (active) setPantryError(`No se pudo cargar la despensa: ${loadError.message}`);
      })
      .finally(() => {
        if (active) setPantryLoading(false);
      });
    return () => { active = false; };
  }, [user.id]);

  const available = useMemo(
    () => [...new Set([
      ...text.split(',').map(normalize),
      ...pantryItems.map((item) => normalize(item.name)),
    ].filter(Boolean))],
    [text, pantryItems],
  );
  const suggestions = useMemo(() => recipes.map((recipe) => {
    const have = recipe.ingredients.filter((item) => ingredientMatches(item.name, available));
    return { recipe, have, missing: recipe.ingredients.filter((item) => !have.includes(item)) };
  }).filter((result) => result.have.length > 0)
    .sort((a, b) => b.have.length - a.have.length || a.missing.length - b.missing.length),
  [recipes, available]);
  const addMissingIngredients = async ({ recipe, missing }) => {
    const key = missingKey({ recipe, missing });
    if (!missing.length || addingKeys.includes(key) || addedKeys.includes(key)) return;
    setAddingKeys((keys) => [...keys, key]);
    setShoppingErrors((errors) => ({ ...errors, [recipe.id]: '' }));
    try {
      await addRecipeToShoppingList(user.id, recipe, missing);
      setAddedKeys((keys) => [...new Set([...keys, key])]);
    } catch (addError) {
      setShoppingErrors((errors) => ({ ...errors, [recipe.id]: addError.message }));
    } finally {
      setAddingKeys((keys) => keys.filter((item) => item !== key));
    }
  };
  const resetPantryForm = () => {
    setIngredientName('');
    setIngredientQuantity('');
    setEditingId(null);
  };
  const editPantryItem = (item) => {
    setIngredientName(item.name);
    setIngredientQuantity(item.quantity || '');
    setEditingId(item.id);
    setPantryError('');
  };
  const savePantryItem = async () => {
    if (savingPantryItem) return;
    const name = ingredientName.trim();
    if (!name) {
      setPantryError('Escribe el nombre del ingrediente.');
      return;
    }
    if (pantryItems.some((item) => item.id !== editingId && normalize(item.name) === normalize(name))) {
      setPantryError('Ese ingrediente ya está en tu despensa.');
      return;
    }

    setSavingPantryItem(true);
    setPantryError('');
    try {
      const saved = editingId
        ? await updatePantryItem(user.id, editingId, { name, quantity: ingredientQuantity })
        : await addPantryItem(user.id, { name, quantity: ingredientQuantity });
      animateListLayout(reduceMotion);
      setPantryItems((items) => editingId
        ? items.map((item) => item.id === saved.id ? saved : item).sort((a, b) => a.name.localeCompare(b.name))
        : [...items, saved].sort((a, b) => a.name.localeCompare(b.name)));
      resetPantryForm();
    } catch (saveError) {
      setPantryError(`No se pudo guardar el ingrediente: ${saveError.message}`);
    } finally {
      setSavingPantryItem(false);
    }
  };
  const removePantryItem = async (item) => {
    const confirmed = await confirmChoice(
      'Eliminar ingrediente',
      `¿Quieres quitar ${item.name} de tu despensa?`,
      { cancelText: 'Cancelar', confirmText: 'Eliminar' },
    );
    if (!confirmed) return;

    setPantryError('');
    try {
      const deleted = await deletePantryItem(item.id, user.id);
      if (!deleted) throw new Error('No se encontró el ingrediente en tu despensa.');
      animateListLayout(reduceMotion);
      setPantryItems((items) => items.filter((stored) => stored.id !== item.id));
      if (editingId === item.id) resetPantryForm();
    } catch (deleteError) {
      setPantryError(`No se pudo eliminar el ingrediente: ${deleteError.message}`);
    }
  };

  return (
    <AppScreen menu>
      <SectionTitle>Buscar recetas por ingredientes</SectionTitle>
      <View style={s.search}>
        <Text style={s.mic}>🥕</Text>
        <TextInput
          style={s.input}
          placeholder="Agrega ingredientes para esta búsqueda, separados por coma"
          placeholderTextColor={colors.textMuted}
          value={text}
          onChangeText={setText}
        />
      </View>

      <SectionTitle>Mi despensa ({pantryItems.length})</SectionTitle>
      <Text style={s.hint}>Los ingredientes guardados aquí también se usarán para sugerir recetas.</Text>
      <View style={s.pantryForm}>
        <TextInput
          style={[s.pantryInput, s.pantryName]}
          placeholder="Ingrediente"
          placeholderTextColor={colors.textMuted}
          value={ingredientName}
          onChangeText={setIngredientName}
          accessibilityLabel="Nombre del ingrediente"
        />
        <TextInput
          style={[s.pantryInput, s.pantryQuantity]}
          placeholder="Cantidad (opcional)"
          placeholderTextColor={colors.textMuted}
          value={ingredientQuantity}
          onChangeText={setIngredientQuantity}
          accessibilityLabel="Cantidad del ingrediente"
        />
      </View>
      <Button
        title={savingPantryItem ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Agregar a mi despensa'}
        onPress={savePantryItem}
        disabled={savingPantryItem}
      />
      {editingId && (
        <Button
          title="Cancelar edición"
          variant="outline"
          onPress={resetPantryForm}
          style={{ marginTop: 8 }}
        />
      )}
      {pantryLoading && <Text style={s.empty}>Cargando despensa…</Text>}
      {!pantryLoading && pantryItems.length === 0 && (
        <Text style={s.empty}>Tu despensa está vacía. Agrega ingredientes para usarlos en las sugerencias.</Text>
      )}
      {pantryItems.map((item) => (
        <AnimatedListItem key={item.id} style={s.pantryRow}>
          <View style={s.pantryItemInfo}>
            <Text style={s.pantryItemName}>{item.name}</Text>
            {!!item.quantity && <Text style={s.pantryItemQuantity}>{item.quantity}</Text>}
          </View>
          <AnimatedPressable
            accessibilityRole="button"
            accessibilityLabel={`Editar ${item.name}`}
            onPress={() => editPantryItem(item)}
            hitSlop={8}
          >
            <Text style={s.pantryAction}>Editar</Text>
          </AnimatedPressable>
          <AnimatedPressable
            accessibilityRole="button"
            accessibilityLabel={`Eliminar ${item.name}`}
            onPress={() => { void removePantryItem(item); }}
            hitSlop={8}
          >
            <Text style={s.pantryAction}>Eliminar</Text>
          </AnimatedPressable>
        </AnimatedListItem>
      ))}
      {!!pantryError && <Text style={s.error}>{pantryError}</Text>}

      {!available.length && !error && (
        <Text style={s.empty}>Agrega ingredientes a tu despensa o escríbelos arriba para encontrar recetas.</Text>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
      {available.length > 0 && !error && suggestions.length === 0 && (
        <Text style={s.empty}>No encontramos recetas con esos ingredientes. Prueba con otros.</Text>
      )}
      {suggestions.map((suggestion) => {
        const key = missingKey(suggestion);
        return (
          <View key={suggestion.recipe.id} style={s.suggestion}>
            <SectionTitle>{suggestion.recipe.title}</SectionTitle>
            <Text style={s.meta}>
              {suggestion.have.length} de {suggestion.recipe.ingredients.length} ingredientes disponibles · {suggestion.recipe.time} min · {suggestion.recipe.difficulty}
            </Text>
            <View style={s.cols}>
              <View style={s.col}>
                <Text style={[s.head, { color: colors.success }]}>Tienes</Text>
                {suggestion.have.map((item) => (
                  <CheckRow key={item.name} label={`${item.qty} ${item.name}`.trim()} checked disabled />
                ))}
              </View>
              <View style={s.col}>
                <Text style={[s.head, { color: colors.primary }]}>Te falta</Text>
                {suggestion.missing.length
                  ? suggestion.missing.map((item) => (
                    <CheckRow key={item.name} label={`${item.qty} ${item.name}`.trim()} checked={false} disabled />
                  ))
                  : <Text style={s.complete}>Tienes todo para esta receta.</Text>}
              </View>
            </View>
            {!!suggestion.missing.length && (
              <Button
                title={addingKeys.includes(key)
                  ? 'Agregando…'
                  : addedKeys.includes(key)
                    ? 'Faltantes agregados'
                    : 'Agregar faltantes a compras'}
                variant="outline"
                disabled={addingKeys.includes(key) || addedKeys.includes(key)}
                style={{ marginTop: 12 }}
                onPress={() => { void addMissingIngredients(suggestion); }}
              />
            )}
            {!!shoppingErrors[suggestion.recipe.id] && (
              <Text style={s.error}>No se pudieron agregar los faltantes: {shoppingErrors[suggestion.recipe.id]}</Text>
            )}
            <Button
              title="Ver receta completa"
              style={{ marginTop: 8 }}
              onPress={() => navigation.navigate(ROUTES.RECIPE, { recipeId: suggestion.recipe.id })}
            />
          </View>
        );
      })}
    </AppScreen>
  );
}

const s = StyleSheet.create({
  search: {
    flexDirection: 'row', alignItems: 'center', height: 44, borderWidth: 1.5, borderColor: colors.primary,
    borderRadius: radius.pill, paddingHorizontal: 14, backgroundColor: colors.surface, marginTop: 16,
  },
  hint: { color: colors.textMuted, fontSize: 11, marginBottom: 8 },
  pantryForm: { flexDirection: 'row', gap: 8 },
  pantryInput: {
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    backgroundColor: colors.surface,
    color: colors.text,
    marginBottom: 8,
    fontSize: 12,
  },
  pantryName: { flex: 1 },
  pantryQuantity: { width: 130 },
  pantryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pantryItemInfo: { flex: 1 },
  pantryItemName: { color: colors.text, fontSize: 13, fontWeight: '700' },
  pantryItemQuantity: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  pantryAction: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  mic: { marginRight: 8 },
  input: { flex: 1, color: colors.text, fontSize: 13 },
  cols: { flexDirection: 'row' },
  col: { flex: 1 },
  head: { fontWeight: '700', fontSize: 12, marginBottom: 4 },
  suggestion: { marginTop: 14, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  meta: { color: colors.textMuted, fontSize: 11, marginBottom: 8 },
  complete: { color: colors.success, fontSize: 12 },
  empty: { color: colors.textMuted, fontSize: 13, marginTop: 16 },
  error: { color: colors.primary, fontSize: 12, marginTop: 8 },
});
