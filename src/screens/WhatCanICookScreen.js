import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import AppScreen from '../components/AppScreen';
import CheckRow from '../components/CheckRow';
import Button from '../components/Button';
import SectionTitle from '../components/SectionTitle';
import { addRecipeToShoppingList, getRecipes } from '../services/remoteStorage';
import { useAuth } from '../context/AuthContext';
import { ROUTES } from '../navigation/routes';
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
  const [text, setText] = useState('Pollo, arroz, jitomate');
  const [recipes, setRecipes] = useState([]);
  const [error, setError] = useState('');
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
  const available = useMemo(
    () => text.split(',').map(normalize).filter(Boolean),
    [text],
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

  return (
    <AppScreen menu>
      <View style={s.search}>
        <Text style={s.mic}>🥕</Text>
        <TextInput
          style={s.input}
          placeholder="Escribe ingredientes separados por coma"
          placeholderTextColor={colors.textMuted}
          value={text}
          onChangeText={setText}
        />
      </View>

      {!available.length && !error && (
        <Text style={s.empty}>Escribe uno o más ingredientes separados por coma para encontrar recetas.</Text>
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
