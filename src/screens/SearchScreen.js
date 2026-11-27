import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import AppScreen from '../components/AppScreen';
import Chip from '../components/Chip';
import RecipeRow from '../components/RecipeRow';
import SectionTitle from '../components/SectionTitle';
import { searchRecipes } from '../services/remoteStorage';
import { createRecognizer, isRecognitionSupported } from '../services/voice';
import { useAuth } from '../context/AuthContext';
import { ROUTES } from '../navigation/routes';
import { colors, radius } from '../theme';

const TIME_RANGES = [
  { label: 'Cualquiera', value: 'all' },
  { label: '≤ 30 min', value: 'quick' },
  { label: '31–60 min', value: 'medium' },
  { label: '> 60 min', value: 'long' },
];
const DIFFICULTIES = ['Todas', 'Fácil', 'Media', 'Difícil'];
const normalize = (value) => value.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

export default function SearchScreen({ navigation }) {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [timeRange, setTimeRange] = useState('all');
  const [difficulty, setDifficulty] = useState('Todas');
  const [category, setCategory] = useState('Todas');
  const [minServings, setMinServings] = useState('');
  const [excludeAllergies, setExcludeAllergies] = useState(false);
  const [results, setResults] = useState([]);
  const [error, setError] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [listening, setListening] = useState(false);
  const recognizerRef = useRef(null);

  useEffect(() => {
    let active = true;
    searchRecipes(query, user.id)
      .then((loadedResults) => {
        if (active) {
          setResults(loadedResults);
          setError('');
        }
      })
      .catch((searchError) => {
        if (active) setError(`No se pudieron cargar las recetas: ${searchError.message}`);
      });
    return () => { active = false; };
  }, [query, user.id]);

  useEffect(() => () => {
    const recognizer = recognizerRef.current;
    recognizerRef.current = null;
    if (recognizer) {
      recognizer.abort().catch((abortError) => {
        console.error('No se pudo cerrar el micrófono de búsqueda:', abortError);
      });
    }
  }, []);

  const categories = useMemo(
    () => ['Todas', ...new Set(results.map((recipe) => recipe.category).filter(Boolean).sort())],
    [results],
  );
  const visibleResults = useMemo(() => {
    let list = [...results];
    if (timeRange === 'quick') list = list.filter((recipe) => recipe.time <= 30);
    if (timeRange === 'medium') list = list.filter((recipe) => recipe.time > 30 && recipe.time <= 60);
    if (timeRange === 'long') list = list.filter((recipe) => recipe.time > 60);
    if (difficulty !== 'Todas') list = list.filter((recipe) => recipe.difficulty === difficulty);
    if (category !== 'Todas') list = list.filter((recipe) => recipe.category === category);

    const servings = Number(minServings);
    if (Number.isInteger(servings) && servings > 0) {
      list = list.filter((recipe) => Number(recipe.servings) >= servings);
    }

    if (excludeAllergies && user.allergies.length) {
      const allergies = new Set(user.allergies.map(normalize));
      list = list.filter((recipe) => !recipe.ingredients.some((ingredient) =>
        String(ingredient.allergen || '')
          .split(/[,;/]/)
          .some((allergen) => allergies.has(normalize(allergen))),
      ));
    }

    return list.sort((a, b) => a.time - b.time || a.title.localeCompare(b.title));
  }, [results, timeRange, difficulty, category, minServings, excludeAllergies, user.allergies]);

  const startVoiceSearch = async () => {
    if (listening) {
      try {
        await recognizerRef.current?.stop();
      } catch (stopError) {
        setVoiceError(`No se pudo detener el micrófono: ${stopError.message}`);
      }
      return;
    }
    if (!isRecognitionSupported()) {
      setVoiceError('El reconocimiento de voz no está disponible en este dispositivo.');
      return;
    }

    setVoiceError('');
    let currentRecognizer;
    currentRecognizer = createRecognizer({
      onResult: (text) => setQuery(text),
      onEnd: () => {
        if (recognizerRef.current === currentRecognizer) recognizerRef.current = null;
        setListening(false);
      },
      onError: (recognitionError) => {
        if (recognizerRef.current === currentRecognizer) recognizerRef.current = null;
        setListening(false);
        setVoiceError(`No se pudo reconocer la búsqueda: ${recognitionError}`);
      },
    });
    if (!currentRecognizer) {
      setVoiceError('No se pudo iniciar el reconocimiento de voz.');
      return;
    }

    recognizerRef.current = currentRecognizer;
    setListening(true);
    try {
      await currentRecognizer.start();
    } catch (startError) {
      if (recognizerRef.current === currentRecognizer) recognizerRef.current = null;
      setListening(false);
      setVoiceError(`No se pudo iniciar el reconocimiento: ${startError.message}`);
    }
  };

  const clearFilters = () => {
    setTimeRange('all');
    setDifficulty('Todas');
    setCategory('Todas');
    setMinServings('');
    setExcludeAllergies(false);
  };

  return (
    <AppScreen menu bottomBar>
      <View style={s.search}>
        <View style={s.dot} />
        <TextInput
          style={s.input}
          placeholder="Buscar receta o ingrediente"
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={listening ? 'Detener búsqueda por voz' : 'Buscar por voz'}
          onPress={startVoiceSearch}
          style={[s.voiceButton, listening && s.voiceButtonOn]}
        >
          <Text style={s.voiceText}>{listening ? '■' : '🎤'}</Text>
        </Pressable>
      </View>
      {!!voiceError && <Text style={s.error}>{voiceError}</Text>}

      <SectionTitle style={s.filterTitle}>Tiempo máximo</SectionTitle>
      <View style={s.chips}>
        {TIME_RANGES.map((item) => (
          <Chip key={item.value} label={item.label} active={timeRange === item.value} onPress={() => setTimeRange(item.value)} />
        ))}
      </View>

      <SectionTitle style={s.filterTitle}>Dificultad</SectionTitle>
      <View style={s.chips}>
        {DIFFICULTIES.map((item) => (
          <Chip key={item} label={item} active={difficulty === item} onPress={() => setDifficulty(item)} />
        ))}
      </View>

      <SectionTitle style={s.filterTitle}>Tipo de comida</SectionTitle>
      <View style={s.chips}>
        {categories.map((item) => (
          <Chip key={item} label={item} active={category === item} onPress={() => setCategory(item)} />
        ))}
      </View>

      <View style={s.servingsRow}>
        <Text style={s.servingsLabel}>Porciones para al menos</Text>
        <TextInput
          style={s.servingsInput}
          value={minServings}
          onChangeText={(value) => setMinServings(value.replace(/[^\d]/g, ''))}
          keyboardType="number-pad"
          placeholder="cualquiera"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Cantidad mínima de porciones"
        />
      </View>

      {user.allergies.length > 0 && (
        <Chip
          label="Excluir mis alérgenos"
          active={excludeAllergies}
          onPress={() => setExcludeAllergies((active) => !active)}
        />
      )}
      <Pressable onPress={clearFilters} accessibilityRole="button">
        <Text style={s.clearFilters}>Limpiar filtros</Text>
      </Pressable>

      <SectionTitle style={{ marginTop: 4 }}>
        Resultados ({visibleResults.length})
      </SectionTitle>
      {visibleResults.map((recipe) => (
        <RecipeRow
          key={recipe.id}
          title={recipe.title}
          category={recipe.category}
          subtitle={`${recipe.category} · ${recipe.difficulty} · ${recipe.time} min · ${recipe.servings} porciones`}
          onPress={() => navigation.navigate(ROUTES.RECIPE, { recipeId: recipe.id })}
        />
      ))}
      {!!error && <Text style={s.empty}>{error}</Text>}
      {!error && visibleResults.length === 0 && (
        <Text style={s.empty}>No hay recetas con esos criterios. Prueba quitando algún filtro.</Text>
      )}
    </AppScreen>
  );
}

const s = StyleSheet.create({
  search: {
    flexDirection: 'row', alignItems: 'center', height: 44, borderWidth: 1.5, borderColor: colors.primary,
    borderRadius: radius.pill, paddingHorizontal: 14, backgroundColor: colors.surface, marginTop: 16, marginBottom: 8,
  },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: colors.primary, marginRight: 10 },
  input: { flex: 1, color: colors.text, fontSize: 13 },
  voiceButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  voiceButtonOn: { backgroundColor: colors.peach },
  voiceText: { fontSize: 16, color: colors.primary },
  filterTitle: { marginTop: 8, marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  servingsRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 6 },
  servingsLabel: { color: colors.text, fontSize: 12, marginRight: 8 },
  servingsInput: { minWidth: 90, borderBottomWidth: 1, borderColor: colors.border, paddingVertical: 4, color: colors.text, fontSize: 12 },
  clearFilters: { alignSelf: 'flex-end', color: colors.primary, fontSize: 12, marginVertical: 4 },
  error: { color: colors.primary, fontSize: 12, marginBottom: 6 },
  empty: { color: colors.textMuted, fontSize: 13 },
});
