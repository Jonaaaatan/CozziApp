import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { colors, radius } from '../theme';
import { recipeIllustrationFor } from '../utils/recipeIllustrations';

export default function RecipeRow({ title, subtitle, category, onPress, right, titleStyle }) {
  const illustration = recipeIllustrationFor(title, category);
  return (
    <Pressable onPress={onPress} style={s.row} accessibilityRole="button">
      <View style={[s.thumb, { backgroundColor: illustration.backgroundColor }]}>
        <Text style={s.illustration}>{illustration.emoji}</Text>
      </View>
      <View style={s.info}>
        <Text style={[s.title, titleStyle]}>{title}</Text>
        {!!subtitle && <Text style={s.subtitle}>{subtitle}</Text>}
      </View>
      {right}
      {!right && <Text style={s.chevron}>›</Text>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: '#F0E7E4',
    borderRadius: radius.md,
    padding: 8,
    marginBottom: 8,
  },
  thumb: { width: 58, height: 58, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  illustration: { fontSize: 30 },
  info: { flex: 1, marginLeft: 12 },
  title: { color: colors.primary, fontWeight: '700', fontSize: 15 },
  subtitle: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  chevron: { color: colors.textMuted, fontSize: 25, paddingHorizontal: 4 },
});
