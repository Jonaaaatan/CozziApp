const recipeIllustrations = [
  { pattern: /cocina conmigo/, emoji: '👩‍🍳', backgroundColor: '#FBE6D8' },
  { pattern: /hotcake|panqueque/, emoji: '🥞', backgroundColor: '#FFF2D6' },
  { pattern: /pizza/, emoji: '🍕', backgroundColor: '#FCE8DC' },
  { pattern: /sopa|caldo/, emoji: '🍲', backgroundColor: '#FBE6D8' },
  { pattern: /espagueti|pasta/, emoji: '🍝', backgroundColor: '#FFF0D1' },
  { pattern: /ensalada/, emoji: '🥗', backgroundColor: '#E8F3DE' },
  { pattern: /quesadilla/, emoji: '🫓', backgroundColor: '#FFF0D1' },
  { pattern: /tacos?|chilaquil|enchilada/, emoji: '🌮', backgroundColor: '#FFF0D1' },
  { pattern: /arroz con leche/, emoji: '🍮', backgroundColor: '#F8E8D8' },
  { pattern: /arroz con pollo/, emoji: '🍗', backgroundColor: '#F8E8D8' },
  { pattern: /arroz/, emoji: '🍛', backgroundColor: '#F8E8D8' },
  { pattern: /flan/, emoji: '🍮', backgroundColor: '#F8E8D8' },
  { pattern: /galleta/, emoji: '🍪', backgroundColor: '#F7EAD7' },
  { pattern: /brownie|chocolate/, emoji: '🍫', backgroundColor: '#F0E3DC' },
  { pattern: /tarta|pastel|pay/, emoji: '🍰', backgroundColor: '#F7E6E9' },
  { pattern: /huevo/, emoji: '🍳', backgroundColor: '#FFF2D6' },
];

const normalize = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase();

export const recipeIllustrationFor = (title, category) => {
  const normalizedTitle = normalize(title);
  const illustration = recipeIllustrations.find(({ pattern }) => pattern.test(normalizedTitle));
  if (illustration) return illustration;
  return String(category).toLowerCase() === 'postre'
    ? { emoji: '🧁', backgroundColor: '#F7E6E9' }
    : { emoji: '🥘', backgroundColor: '#FBE6D8' };
};
