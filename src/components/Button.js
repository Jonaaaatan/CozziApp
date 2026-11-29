import React from 'react';
import { Text, StyleSheet } from 'react-native';
import AnimatedPressable from './AnimatedPressable';
import { colors, radius } from '../theme';

export default function Button({ title, onPress, variant = 'solid', style, disabled = false }) {
  const outline = variant === 'outline';
  return (
    <AnimatedPressable
      onPress={onPress}
      disabled={disabled}
      style={[
        s.base,
        outline ? s.outline : s.solid,
        disabled && s.disabled,
        style,
      ]}
    >
      <Text style={[s.text, outline && { color: colors.primary }]}>{title}</Text>
    </AnimatedPressable>
  );
}

const s = StyleSheet.create({
  base: { height: 46, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  solid: { backgroundColor: colors.primary },
  outline: { borderWidth: 1.5, borderColor: colors.primary },
  disabled: { opacity: 0.55 },
  text: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
