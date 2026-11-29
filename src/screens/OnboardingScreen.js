import React, { useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import AppScreen from '../components/AppScreen';
import AnimatedPressable from '../components/AnimatedPressable';
import Button from '../components/Button';
import { useReducedMotionPreference } from '../context/ReducedMotionContext';
import { colors, radius } from '../theme';

const steps = [
  {
    icon: '🍲',
    title: 'Encuentra qué cocinar',
    body: 'Explora recetas o busca por ingredientes. También puedes buscar con tu voz.',
  },
  {
    icon: '🧺',
    title: 'Personaliza tu experiencia',
    body: 'Agrega tus alergias en el perfil y guarda ingredientes en tu despensa para recibir sugerencias más útiles.',
  },
  {
    icon: '👩‍🍳',
    title: 'Cocina paso a paso',
    body: 'Sigue las instrucciones, ajusta las porciones y usa temporizadores. En Android puedes activar “Oye Cozzi” desde Configuración.',
  },
  {
    icon: '🛒',
    title: 'Organiza y guarda tu progreso',
    body: 'Guarda favoritos, agrega ingredientes a tu lista de compras y consulta tu historial y logros en el perfil.',
  },
];

export default function OnboardingScreen({ onComplete }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fade = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const transitioning = useRef(false);
  const reduceMotion = useReducedMotionPreference();
  const currentStep = steps[stepIndex];
  const lastStep = stepIndex === steps.length - 1;

  const finish = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await onComplete();
    } catch (saveError) {
      setError(`No se pudo guardar el estado de la guía: ${saveError.message}`);
    } finally {
      setSaving(false);
    }
  };

  const changeStep = (nextIndex) => {
    if (transitioning.current) return;
    if (reduceMotion) {
      setStepIndex(nextIndex);
      return;
    }

    transitioning.current = true;
    const direction = nextIndex > stepIndex ? 1 : -1;
    Animated.parallel([
      Animated.timing(fade, { toValue: 0, duration: 100, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(translateX, {
        toValue: -16 * direction,
        duration: 100,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(({ finished }) => {
      if (!finished) {
        transitioning.current = false;
        return;
      }
      setStepIndex(nextIndex);
      translateX.setValue(16 * direction);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(translateX, { toValue: 0, duration: 180, useNativeDriver: Platform.OS !== 'web' }),
      ]).start(() => { transitioning.current = false; });
    });
  };

  return (
    <AppScreen contentStyle={s.content}>
      <View style={s.topRow}>
        <Text style={s.brand}>Cozzi</Text>
        <AnimatedPressable
          accessibilityRole="button"
          onPress={() => { void finish(); }}
          disabled={saving}
          hitSlop={10}
        >
          <Text style={s.skip}>Saltar</Text>
        </AnimatedPressable>
      </View>

      <Animated.View style={[s.card, {
        opacity: fade,
        transform: [{ translateX }],
      }]}>
        <View style={s.iconCircle}>
          <Text style={s.icon}>{currentStep.icon}</Text>
        </View>
        <Text style={s.counter}>{stepIndex + 1} de {steps.length}</Text>
        <Text style={s.title}>{currentStep.title}</Text>
        <Text style={s.body}>{currentStep.body}</Text>
      </Animated.View>

      <View style={s.dots} accessibilityLabel={`Paso ${stepIndex + 1} de ${steps.length}`}>
        {steps.map((step, index) => (
          <View key={step.title} style={[s.dot, index === stepIndex && s.activeDot]} />
        ))}
      </View>

      {!!error && <Text style={s.error}>{error}</Text>}
      <View style={s.actions}>
        {stepIndex > 0 && (
          <Button
            title="Atrás"
            variant="outline"
            onPress={() => changeStep(stepIndex - 1)}
            disabled={saving}
            style={s.backButton}
          />
        )}
        <Button
          title={saving ? 'Guardando…' : lastStep ? 'Empezar a usar Cozzi' : 'Continuar'}
          onPress={() => { if (lastStep) void finish(); else changeStep(stepIndex + 1); }}
          disabled={saving}
          style={s.nextButton}
        />
      </View>
      <Text style={s.footer}>Puedes volver a consultar esta guía desde Configuración.</Text>
    </AppScreen>
  );
}

export function ReplayOnboardingScreen({ navigation }) {
  return <OnboardingScreen onComplete={() => navigation.goBack()} />;
}

const s = StyleSheet.create({
  content: { justifyContent: 'center', paddingTop: 16 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { color: colors.primary, fontSize: 24, fontWeight: '800' },
  skip: { color: colors.textMuted, fontSize: 14, fontWeight: '600', padding: 8 },
  card: { alignItems: 'center', paddingHorizontal: 12, marginTop: 24 },
  iconCircle: {
    width: 112,
    height: 112,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.peach,
    marginBottom: 20,
  },
  icon: { fontSize: 52 },
  counter: { color: colors.textMuted, fontSize: 12, fontWeight: '700', marginBottom: 10 },
  title: { color: colors.primary, fontSize: 25, fontWeight: '800', textAlign: 'center' },
  body: { color: colors.text, fontSize: 15, lineHeight: 23, textAlign: 'center', marginTop: 12 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 28, marginBottom: 18 },
  dot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: colors.border },
  activeDot: { width: 22, backgroundColor: colors.primary },
  error: { color: colors.primary, fontSize: 12, textAlign: 'center', marginBottom: 8 },
  actions: { flexDirection: 'row', gap: 8 },
  backButton: { flex: 1 },
  nextButton: { flex: 2 },
  footer: { color: colors.textMuted, fontSize: 11, textAlign: 'center', marginTop: 18 },
});
