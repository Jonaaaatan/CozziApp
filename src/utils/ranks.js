// Niveles y logros de la sección 14 de la propuesta.
// Todo se calcula a partir del historial de recetas completadas.
export const LEVELS = [
  { level: 1, name: 'Principiante', min: 0 },   // 0 a 4
  { level: 2, name: 'Aprendiz', min: 5 },       // 5 a 14
  { level: 3, name: 'Cocinero', min: 15 },      // 15 a 29
  { level: 4, name: 'Chef', min: 30 },          // 30 en adelante
];

export const ACHIEVEMENTS = [
  { id: 'principiante', label: 'Cocinero principiante', desc: 'Prepara tu primera receta', icon: '👩‍🍳', goal: 1, progress: (s) => s.total },
  { id: 'casero', label: 'Chef casero', desc: 'Prepara 5 recetas', icon: '🍽️', goal: 5, progress: (s) => s.total },
  { id: 'experto', label: 'Chef experto', desc: 'Prepara 15 recetas', icon: '⭐', goal: 15, progress: (s) => s.total },
  { id: 'repostero', label: 'Repostero', desc: 'Prepara 5 postres', icon: '🧁', goal: 5, progress: (s) => s.desserts },
  { id: 'desayunador', label: 'Buen despertar', desc: 'Prepara 3 desayunos', icon: '🍳', goal: 3, progress: (s) => s.breakfasts },
  { id: 'versatil', label: 'Chef versátil', desc: 'Prepara recetas de 3 categorías', icon: '🥘', goal: 3, progress: (s) => s.categories },
  { id: 'explorador', label: 'Explorador', desc: 'Prueba 10 recetas distintas', icon: '🧭', goal: 10, progress: (s) => s.uniqueRecipes },
  { id: 'constante', label: 'Constante', desc: 'Cocina en 3 días distintos', icon: '📅', goal: 3, progress: (s) => s.activeDays },
];

export function computeStats(history = []) {
  const total = history.length;
  const desserts = history.filter((h) => h.category === 'Postre').length;
  const breakfasts = history.filter((h) => h.category === 'Desayuno').length;
  const categories = new Set(history.map((h) => h.category).filter(Boolean)).size;
  const uniqueRecipes = new Set(history.map((h) => h.recipeId).filter(Boolean)).size;
  const activeDays = new Set(history.map((h) => {
    const date = new Date(h.date);
    if (Number.isNaN(date.getTime())) return null;
    return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  }).filter(Boolean)).size;

  let current = LEVELS[0];
  for (const l of LEVELS) if (total >= l.min) current = l;
  const next = LEVELS.find((l) => l.min > current.min) ?? null;

  const progress = next ? (total - current.min) / (next.min - current.min) : 1;
  const base = { total, desserts, breakfasts, categories, uniqueRecipes, activeDays };
  return {
    total,
    desserts,
    level: current.level,
    levelName: current.name,
    nextLevelName: next?.name ?? null,
    remainingToNext: next ? next.min - total : 0,
    progress,
    achievements: ACHIEVEMENTS.map((achievement) => {
      const current = Math.min(achievement.progress(base), achievement.goal);
      return {
        ...achievement,
        current,
        unlocked: current >= achievement.goal,
      };
    }),
  };
}
