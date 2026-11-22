import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ROUTES } from '../navigation/routes';
import { colors } from '../theme';

export default function BottomBar() {
  const nav = useNavigation();
  return (
    <View style={s.bar}>
      <Pressable
        style={s.action}
        onPress={() => nav.navigate(ROUTES.HOME)}
        accessibilityRole="button"
        accessibilityLabel="Ir al inicio"
      >
        <View style={s.circle}><Text>🏠</Text></View>
        <Text style={s.actionLabel}>Inicio</Text>
      </Pressable>
      <Pressable
        style={s.pill}
        onPress={() => nav.navigate(ROUTES.SEARCH)}
        accessibilityRole="button"
        accessibilityLabel="Buscar recetas"
      >
        <Text style={s.hint}>Buscar recetas…</Text>
      </Pressable>
      <Pressable
        style={s.action}
        onPress={() => nav.navigate(ROUTES.PANTRY)}
        accessibilityRole="button"
        accessibilityLabel="Buscar por ingredientes disponibles"
      >
        <View style={s.circle}><Text>🧺</Text></View>
        <Text style={s.actionLabel}>Ingredientes</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.bg },
  action: { width: 58, alignItems: 'center' },
  circle: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  actionLabel: { color: colors.textMuted, fontSize: 10, marginTop: 3 },
  pill: { flex: 1, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: colors.primary, marginHorizontal: 8, justifyContent: 'center', paddingHorizontal: 12, backgroundColor: colors.surface },
  hint: { color: colors.textMuted, fontSize: 11 },
});
