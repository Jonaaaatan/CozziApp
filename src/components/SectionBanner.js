import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, radius } from '../theme';

export default function SectionBanner({ title }) {
  return (
    <View style={s.bar}>
      <Text style={s.text}>{title}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    backgroundColor: colors.peach,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: 14,
    marginBottom: 8,
  },
  text: { color: colors.primaryDark, fontWeight: '700', fontSize: 15 },
});
