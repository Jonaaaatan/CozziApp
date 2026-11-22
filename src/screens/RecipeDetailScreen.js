import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import AppScreen from '../components/AppScreen';
import Button from '../components/Button';
import Chip from '../components/Chip';
import CheckRow from '../components/CheckRow';
import SectionTitle from '../components/SectionTitle';
import { getRecipe, recipes } from '../data/mock';
import { useAuth } from '../context/AuthContext';
import { useCooking } from '../context/CookingContext';
import { ROUTES } from '../navigation/routes';
import { addRecipeToShoppingList, getRecipeById } from '../services/remoteStorage';
import { recipeIllustrationFor } from '../utils/recipeIllustrations';
import { notify } from '../utils/notify';
import { colors, radius } from '../theme';

export default function RecipeDetailScreen({ route, navigation }) {
  const { user, toggleFavorite } = useAuth();
  const recipeId = route.params?.recipeId;
  const [recipe, setRecipe] = useState(null);
  const [loadError, setLoadError] = useState('');
  const { sessionOf } = useCooking();
  const fav = recipe ? user.favorites.includes(recipe.id) : false;
  const cooking = recipe ? !!sessionOf(recipe.id) : false;
  const [checked, setChecked] = useState({});
  const [addingIngredients, setAddingIngredients] = useState(false);
  const [shoppingError, setShoppingError] = useState('');

  useEffect(() => {
    let active = true;
    setRecipe(null);
    setLoadError('');
    setChecked({});
    setShoppingError('');
    getRecipeById(recipeId, user.id)
      .then((storedRecipe) => {
        if (active) {
          setRecipe(storedRecipe || recipes.find((item) => item.id === recipeId) || null);
          setLoadError(storedRecipe ? '' : 'No se encontró esta receta.');
        }
      })
      .catch((error) => {
        if (active) {
          setRecipe(recipes.find((item) => item.id === recipeId) || null);
          setLoadError(`No se pudo cargar desde Supabase: ${error.message}`);
        }
      });
    return () => { active = false; };
  }, [recipeId, user.id]);

  const addIngredients = async () => {
    if (addingIngredients) return;
    const missingIngredients = recipe.ingredients.filter((item) => !checked[item.name]);
    if (!missingIngredients.length) {
      notify('Lista de compras', 'Ya marcaste que tienes todos los ingredientes.');
      return;
    }

    setAddingIngredients(true);
    setShoppingError('');
    try {
      await addRecipeToShoppingList(user.id, recipe, missingIngredients);
      notify('Lista de compras', `Se agregaron ${missingIngredients.length} ingredientes que te faltan.`);
    } catch (error) {
      setShoppingError(`No se pudieron agregar los ingredientes: ${error.message}`);
    } finally {
      setAddingIngredients(false);
    }
  };

  const changeFavorite = async () => {
    try {
      await toggleFavorite(recipe.id);
    } catch (error) {
      notify('No se pudo actualizar el favorito', error.message);
    }
  };

  if (!recipe) {
    return (
      <AppScreen back>
        <Text style={s.title}>{loadError || 'Cargando receta…'}</Text>
      </AppScreen>
    );
  }

  const illustration = recipeIllustrationFor(recipe.title, recipe.category);

  return (
    <AppScreen back>
      <View style={[s.photo, { backgroundColor: illustration.backgroundColor }]}>
        <Text style={s.photoIllustration}>{illustration.emoji}</Text>
        <Pressable style={s.heart} onPress={changeFavorite} accessibilityLabel="Cambiar favorito">
          <Text style={{ color: colors.primary }}>{fav ? '♥' : '♡'}</Text>
        </Pressable>
      </View>
      {!!loadError && <Text style={s.loadError}>{loadError}</Text>}
      <Text style={s.title}>{recipe.title}</Text>
      <View style={s.chips}>
        <Chip label={recipe.category === 'Postre' ? 'Postre' : 'Comida'} />
        <Chip label={recipe.difficulty} />
        <Chip label={`${recipe.time} min`} />
        <Chip label={`${recipe.servings} porciones`} />
      </View>

      <SectionTitle>Ingredientes</SectionTitle>
      <Text style={s.ingredientHint}>Marca lo que ya tienes; agregaremos a la lista solo lo que te falta.</Text>
      {recipe.ingredients.map((i) => (
        <CheckRow
          key={i.name}
          label={`${i.name} (${i.qty})`}
          checked={Boolean(checked[i.name])}
          onPress={() => setChecked((current) => ({ ...current, [i.name]: !current[i.name] }))}
          right={
            i.allergen ? <Text style={s.allergen}>⚠ {i.allergen}</Text>
            : i.substitutable ? <Text style={s.sub}>⇄ sustituible</Text> : null
          }
        />
      ))}
      <Button
        title={addingIngredients ? 'Agregando…' : 'Agregar faltantes a la lista'}
        variant="outline"
        disabled={addingIngredients}
        style={{ marginTop: 16 }}
        onPress={addIngredients}
      />
      {!!shoppingError && <Text style={s.loadError}>{shoppingError}</Text>}
      <Button
        title={cooking ? 'Continuar cocinando' : 'Cocina conmigo'}
        style={{ marginTop: 16 }}
        onPress={() => navigation.navigate(ROUTES.COOK, { recipeId: recipe.id })}
      />
    </AppScreen>
  );
}

const s = StyleSheet.create({
  photo: { height: 220, borderRadius: radius.md, marginTop: 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photoIllustration: { fontSize: 88 },
  heart: { position: 'absolute', top: 10, right: 10, width: 34, height: 34, borderRadius: 17, backgroundColor: '#fff', borderWidth: 1.5, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 14, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  allergen: { color: colors.primary, fontSize: 11, fontStyle: 'italic' },
  sub: { color: '#D98A00', fontSize: 11, fontStyle: 'italic' },
  ingredientHint: { color: colors.textMuted, fontSize: 12, marginBottom: 6 },
  loadError: { color: colors.textMuted, fontSize: 11, marginTop: 6 },
});
