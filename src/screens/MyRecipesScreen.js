import React, { useCallback, useEffect, useState } from 'react';
import { Text, Pressable, View, StyleSheet } from 'react-native';
import AppScreen from '../components/AppScreen';
import RecipeRow from '../components/RecipeRow';
import Button from '../components/Button';
import Chip from '../components/Chip';
import Input from '../components/Input';
import SectionTitle from '../components/SectionTitle';
import { useAuth } from '../context/AuthContext';
import { allergyOptions } from '../data/mock';
import { getUserRecipes, saveUserRecipe, deleteUserRecipe } from '../services/remoteStorage';
import { ROUTES } from '../navigation/routes';
import { colors } from '../theme';

const emptyIngredient = () => ({ name: '', qty: '', allergens: [] });
const emptyForm = () => ({
  title: '',
  category: 'Comida',
  time: '30',
  difficulty: 'Fácil',
  servings: '1',
  ingredients: [emptyIngredient()],
  stepCount: 1,
  steps: [''],
});
const newId = () => `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export default function MyRecipesScreen({ navigation }) {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [allergenPickerIndex, setAllergenPickerIndex] = useState(null);

  const reload = useCallback(async () => {
    setList(await getUserRecipes(user.id));
    setError('');
  }, [user.id]);

  useEffect(() => {
    let active = true;
    reload().catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [reload]);

  const updateForm = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const updateStepCount = (delta) => setForm((current) => {
    const stepCount = Math.max(1, current.stepCount + delta);
    const steps = [...current.steps];
    while (steps.length < stepCount) steps.push('');
    return { ...current, stepCount, steps };
  });
  const updateStep = (index, value) => setForm((current) => {
    const steps = [...current.steps];
    steps[index] = value;
    return { ...current, steps };
  });
  const updateIngredient = (index, key, value) => setForm((current) => ({
    ...current,
    ingredients: current.ingredients.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [key]: value } : item,
    ),
  }));
  const toggleIngredientAllergen = (index, allergen) => setForm((current) => ({
    ...current,
    ingredients: current.ingredients.map((item, itemIndex) => {
      if (itemIndex !== index) return item;
      const allergens = item.allergens.includes(allergen)
        ? item.allergens.filter((value) => value !== allergen)
        : [...item.allergens, allergen];
      return { ...item, allergens };
    }),
  }));
  const addIngredient = () => setForm((current) => ({
    ...current,
    ingredients: [...current.ingredients, emptyIngredient()],
  }));
  const removeIngredient = (index) => {
    setForm((current) => ({
      ...current,
      ingredients: current.ingredients.length > 1
        ? current.ingredients.filter((_, itemIndex) => itemIndex !== index)
        : [emptyIngredient()],
    }));
    setAllergenPickerIndex(null);
  };

  const edit = (recipe) => {
    setEditingId(recipe.id);
    setForm({
      title: recipe.title,
      category: recipe.category === 'Postre' ? 'Postre' : 'Comida',
      time: String(recipe.time),
      difficulty: recipe.difficulty,
      servings: String(recipe.servings),
      ingredients: recipe.ingredients.length
        ? recipe.ingredients.map((item) => ({
          name: item.name,
          qty: item.qty || '',
          allergens: String(item.allergen || '').split(/[,;]/).map((value) => value.trim()).filter(Boolean),
        }))
        : [emptyIngredient()],
      stepCount: Math.max(recipe.steps.length, 1),
      steps: recipe.steps.length ? [...recipe.steps] : [''],
    });
    setAllergenPickerIndex(null);
    setShowForm(true);
    setError('');
  };

  const cancelEdit = () => {
    setForm(emptyForm());
    setEditingId(null);
    setShowForm(false);
    setAllergenPickerIndex(null);
    setError('');
  };

  const save = async () => {
    const ingredients = form.ingredients.map((item) => ({
      name: item.name.trim(),
      qty: item.qty.trim(),
      allergen: item.allergens.join(', ') || null,
    }));
    const steps = form.steps.slice(0, form.stepCount).map((step) => step.trim());
    const time = Number(form.time);
    const servings = Number(form.servings);
    if (form.title.trim().length < 2) {
      setError('Escribe el nombre de la receta.');
      return;
    }
    if (!Number.isInteger(time) || time < 1 || time > 1440) {
      setError('El tiempo debe ser un número entero entre 1 y 1440 minutos.');
      return;
    }
    if (!Number.isInteger(servings) || servings < 1 || servings > 100) {
      setError('Las porciones deben ser un número entero entre 1 y 100.');
      return;
    }
    if (!ingredients.length || ingredients.some((item) => !item.name)) {
      setError('Escribe el nombre de cada ingrediente o elimina los campos vacíos.');
      return;
    }
    if (!steps.length || steps.some((step) => !step)) {
      setError('Completa la instrucción de cada paso.');
      return;
    }

    try {
      await saveUserRecipe({
        id: editingId || newId(),
        title: form.title.trim(),
        category: form.category,
        time,
        difficulty: form.difficulty,
        servings,
        ingredients,
        steps,
      }, user.id);
      await reload();
      cancelEdit();
    } catch (e) {
      setError(`No se pudo guardar la receta: ${e.message}`);
    }
  };

  const remove = async (id) => {
    try {
      await deleteUserRecipe(id, user.id);
      await reload();
    } catch (e) {
      setError(`No se pudo eliminar la receta: ${e.message}`);
    }
  };

  return (
    <AppScreen menu>
      <SectionTitle>Mis recetas</SectionTitle>
      {list.map((recipe) => (
        <RecipeRow
          key={recipe.id}
          title={recipe.title}
          category={recipe.category}
          subtitle={`${recipe.category} · ${recipe.difficulty} · ${recipe.time} min · ${recipe.servings} porciones`}
          titleStyle={{ color: colors.text }}
          onPress={() => navigation.navigate(ROUTES.RECIPE, { recipeId: recipe.id })}
          right={
            <View style={s.actions}>
              <Pressable onPress={() => edit(recipe)} hitSlop={8}><Text style={s.edit}>✎</Text></Pressable>
              <Pressable onPress={() => remove(recipe.id)} hitSlop={8}><Text>🗑</Text></Pressable>
            </View>
          }
        />
      ))}
      {list.length === 0 && <Text style={s.empty}>Aún no tienes recetas. Crea la primera.</Text>}
      {!!error && <Text style={s.error}>{error}</Text>}
      {showForm && (
        <View style={s.form}>
          <SectionTitle>{editingId ? 'Editar receta' : 'Nueva receta'}</SectionTitle>
          <Input placeholder="Nombre de la receta" value={form.title} onChangeText={updateForm('title')} />
          <Text style={s.categoryLabel}>Tipo de receta</Text>
          <View style={s.categories}>
            {['Comida', 'Postre'].map((category) => (
              <Chip
                key={category}
                label={category}
                active={form.category === category}
                onPress={() => updateForm('category')(category)}
              />
            ))}
          </View>
          <Text style={s.categoryLabel}>Tiempo de preparación (minutos)</Text>
          <Input
            placeholder="Ejemplo: 30"
            value={form.time}
            onChangeText={updateForm('time')}
            keyboardType="number-pad"
          />
          <Text style={s.categoryLabel}>Dificultad</Text>
          <View style={s.categories}>
            {['Fácil', 'Media', 'Difícil'].map((difficulty) => (
              <Chip
                key={difficulty}
                label={difficulty}
                active={form.difficulty === difficulty}
                onPress={() => updateForm('difficulty')(difficulty)}
              />
            ))}
          </View>
          <Text style={s.categoryLabel}>Porciones</Text>
          <Input
            placeholder="Ejemplo: 4"
            value={form.servings}
            onChangeText={updateForm('servings')}
            keyboardType="number-pad"
          />
          <View style={s.ingredientHeader}>
            <View style={s.stepCountText}>
              <Text style={s.categoryLabel}>Ingredientes</Text>
              <Text style={s.stepHint}>Marca los alérgenos de cada ingrediente.</Text>
            </View>
          </View>
          {form.ingredients.map((ingredient, index) => {
            const allergens = [...new Set([...allergyOptions, ...ingredient.allergens])];
            const pickerOpen = allergenPickerIndex === index;
            return (
              <View key={`ingredient-${index}`} style={s.ingredientCard}>
                <View style={s.ingredientTitleRow}>
                  <Text style={s.stepLabel}>Ingrediente {index + 1}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Eliminar ingrediente ${index + 1}`}
                    onPress={() => removeIngredient(index)}
                    hitSlop={8}
                  >
                    <Text style={s.removeIngredient}>Eliminar</Text>
                  </Pressable>
                </View>
                <View style={s.ingredientFields}>
                  <Input
                    placeholder="Nombre"
                    value={ingredient.name}
                    onChangeText={(value) => updateIngredient(index, 'name', value)}
                    style={[s.ingredientInput, s.ingredientName]}
                  />
                  <Input
                    placeholder="Cantidad"
                    value={ingredient.qty}
                    onChangeText={(value) => updateIngredient(index, 'qty', value)}
                    style={[s.ingredientInput, s.ingredientQuantity]}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Seleccionar alérgenos para ingrediente ${index + 1}`}
                  accessibilityState={{ expanded: pickerOpen }}
                  onPress={() => setAllergenPickerIndex(pickerOpen ? null : index)}
                  style={s.allergenSelect}
                >
                  <Text style={s.allergenSelectLabel}>Alérgenos</Text>
                  <Text style={s.allergenSelectValue}>
                    {ingredient.allergens.length ? ingredient.allergens.join(', ') : 'Ninguno'}
                    <Text style={s.allergenChevron}>  {pickerOpen ? '⌃' : '⌄'}</Text>
                  </Text>
                </Pressable>
                {pickerOpen && (
                  <View style={s.allergenOptions}>
                    {allergens.map((allergen) => (
                      <Chip
                        key={allergen}
                        label={allergen}
                        active={ingredient.allergens.includes(allergen)}
                        onPress={() => toggleIngredientAllergen(index, allergen)}
                      />
                    ))}
                  </View>
                )}
              </View>
            );
          })}
          <Button
            title="+  Agregar ingrediente"
            variant="outline"
            onPress={addIngredient}
            style={s.addIngredient}
          />
          <View style={s.stepCountRow}>
            <View style={s.stepCountText}>
              <Text style={s.categoryLabel}>Pasos de preparación</Text>
              <Text style={s.stepHint}>Elige cuántos pasos tendrá la receta.</Text>
            </View>
            <View style={s.stepControls}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Quitar un paso"
                disabled={form.stepCount <= 1}
                onPress={() => updateStepCount(-1)}
                style={[s.stepButton, form.stepCount <= 1 && s.stepButtonDisabled]}
              >
                <Text style={s.stepButtonText}>−</Text>
              </Pressable>
              <Text style={s.stepCount}>{form.stepCount}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Agregar un paso"
                onPress={() => updateStepCount(1)}
                style={s.stepButton}
              >
                <Text style={s.stepButtonText}>+</Text>
              </Pressable>
            </View>
          </View>
          {Array.from({ length: form.stepCount }, (_, index) => (
            <View key={`step-${index + 1}`}>
              <Text style={s.stepLabel}>Paso {index + 1}</Text>
              <Input
                placeholder={`Escribe la instrucción del paso ${index + 1}`}
                value={form.steps[index] || ''}
                onChangeText={(value) => updateStep(index, value)}
                autoCapitalize="sentences"
                multiline
                style={s.multiline}
              />
            </View>
          ))}
          <Button title="Guardar receta" onPress={save} />
          <Button title="Cancelar" variant="outline" onPress={cancelEdit} style={{ marginTop: 8 }} />
        </View>
      )}
      {!showForm && <Button title="+  Nueva receta" onPress={() => { setForm(emptyForm()); setShowForm(true); setError(''); }} style={{ marginTop: 8 }} />}
    </AppScreen>
  );
}

const s = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 12 },
  edit: { color: colors.primary, fontSize: 16 },
  empty: { color: colors.textMuted, fontSize: 13, marginBottom: 12 },
  error: { color: colors.primary, fontSize: 12, marginBottom: 8 },
  form: { marginTop: 16 },
  categoryLabel: { color: colors.text, fontSize: 13, fontWeight: '700', marginBottom: 4 },
  categories: { flexDirection: 'row', marginBottom: 8 },
  ingredientHeader: { marginBottom: 8 },
  ingredientCard: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 10, marginBottom: 10, backgroundColor: colors.surface },
  ingredientTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  removeIngredient: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  ingredientFields: { flexDirection: 'row', gap: 8 },
  ingredientInput: { marginBottom: 8 },
  ingredientName: { flex: 1 },
  ingredientQuantity: { width: 112 },
  allergenSelect: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  allergenSelectLabel: { color: colors.textMuted, fontSize: 10, marginBottom: 2 },
  allergenSelectValue: { color: colors.text, fontSize: 12, fontWeight: '600' },
  allergenChevron: { color: colors.primary, fontWeight: '700' },
  allergenOptions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  addIngredient: { marginBottom: 12 },
  stepCountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  stepCountText: { flex: 1 },
  stepHint: { color: colors.textMuted, fontSize: 11 },
  stepControls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  stepButtonDisabled: { opacity: 0.4 },
  stepButtonText: { color: colors.surface, fontSize: 20, fontWeight: '700', lineHeight: 23 },
  stepCount: { color: colors.text, fontSize: 15, fontWeight: '700', minWidth: 18, textAlign: 'center' },
  stepLabel: { color: colors.text, fontSize: 12, fontWeight: '700', marginBottom: 4 },
  multiline: { minHeight: 84, height: 84, paddingTop: 12, textAlignVertical: 'top' },
});
