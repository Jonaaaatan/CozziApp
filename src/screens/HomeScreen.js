import React, { useEffect, useState } from 'react';
import { Text, View, Pressable, StyleSheet } from 'react-native';
import AppScreen from '../components/AppScreen';
import SectionBanner from '../components/SectionBanner';
import RecipeRow from '../components/RecipeRow';
import { getRecipe } from '../data/mock';
import { getCachedRecipe, getRecipes } from '../services/remoteStorage';
import { useAuth } from '../context/AuthContext';
import { useCooking, remainingSeconds, formatTime } from '../context/CookingContext';
import { ROUTES } from '../navigation/routes';
import { colors, radius } from '../theme';
import { recipeIllustrationFor } from '../utils/recipeIllustrations';

function CookingCard({ recipe, session, running, waiting, now, onPress }) {
  const total = Math.max(recipe.steps.length, 1);
  const progress = Math.min(1, (session.step + 1) / total);
  const illustration = recipeIllustrationFor(recipe.title, recipe.category);
  const timerLabel = running
    ? `Temporizador · ${formatTime(remainingSeconds(running, now))}`
    : waiting ? 'Temporizador listo' : 'Continúa cuando quieras';

  return (
    <Pressable
      style={s.cookingCard}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Retomar ${recipe.title}, paso ${session.step + 1} de ${total}`}
    >
      <View style={s.cookingTop}>
        <View style={[s.cookingThumb, { backgroundColor: illustration.backgroundColor }]}>
          <Text style={s.cookingIllustration}>{illustration.emoji}</Text>
        </View>
        <View style={s.cookingInfo}>
          <View style={s.cookingMeta}>
            <Text style={s.cookingTag}>EN CURSO</Text>
            <Text style={s.resume}>Retomar ›</Text>
          </View>
          <Text style={s.cookingTitle}>{recipe.title}</Text>
          <Text style={s.cookingSubtitle}>Paso {session.step + 1} de {total}</Text>
        </View>
      </View>
      <View style={s.progressTrack}>
        <View style={[s.progressFill, { width: `${progress * 100}%` }]} />
      </View>
      <Text style={[s.timerLabel, waiting && !running && s.timerReady]}>{timerLabel}</Text>
    </Pressable>
  );
}

export default function HomeScreen({ navigation }) {
  const { sessions, now } = useCooking();
  const { user } = useAuth();
  const [recipes, setRecipes] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getRecipes(user.id)
      .then((loadedRecipes) => { if (active) { setRecipes(loadedRecipes); setError(''); } })
      .catch((e) => { if (active) setError(`No se pudieron cargar las recetas: ${e.message}`); });
    return () => { active = false; };
  }, [user.id]);

  return (
    <AppScreen menu bottomBar>
      {/* Platillos que se están cocinando al mismo tiempo */}
      {sessions.length > 0 && (
        <>
          <SectionBanner title="Cocinando ahora" />
          {sessions.map((s) => {
            const r = getCachedRecipe(s.recipeId) || getRecipe(s.recipeId);
            const running = s.timers.filter((t) => !t.done).sort((a, b) => a.endsAt - b.endsAt)[0];
            const waiting = s.timers.some((t) => t.done);
            return (
              <CookingCard
                key={s.recipeId}
                recipe={r}
                session={s}
                running={running}
                waiting={waiting}
                now={now}
                onPress={() => navigation.navigate(ROUTES.COOK, { recipeId: s.recipeId })}
              />
            );
          })}
        </>
      )}

      <SectionBanner title="Últimas tendencias" />
      {!!error && <Text style={s.more}>{error}</Text>}
      {recipes.slice(0, 2).map((r) => (
        <RecipeRow
          key={r.id}
          title={r.title}
          category={r.category}
          subtitle={`${r.category} · ${r.time} min`}
          onPress={() => navigation.navigate(ROUTES.RECIPE, { recipeId: r.id })}
        />
      ))}
      <Pressable onPress={() => navigation.navigate(ROUTES.SEARCH)}>
        <Text style={s.more}>ver más</Text>
      </Pressable>

      <SectionBanner title="Te podrían interesar" />
      <RecipeRow
        title="Cocina conmigo"
        subtitle="Empieza a cocinar guiado por voz"
        titleStyle={{ color: colors.primary }}
        onPress={() => navigation.navigate(ROUTES.COOK, { recipeId: 'arroz-con-pollo' })}
      />
    </AppScreen>
  );
}

const s = StyleSheet.create({
  more: { color: '#D98A00', fontStyle: 'italic', fontWeight: '700', fontSize: 11, textAlign: 'right' },
  cookingCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: '#EFD2CB',
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 8,
  },
  cookingTop: { flexDirection: 'row', alignItems: 'center' },
  cookingThumb: { width: 58, height: 58, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  cookingIllustration: { fontSize: 30 },
  cookingInfo: { flex: 1, marginLeft: 12 },
  cookingMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cookingTag: { color: colors.primary, fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  resume: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  cookingTitle: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 4 },
  cookingSubtitle: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  progressTrack: { height: 6, backgroundColor: colors.peach, borderRadius: 3, overflow: 'hidden', marginTop: 12 },
  progressFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 3 },
  timerLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '600', marginTop: 7 },
  timerReady: { color: colors.success },
});
