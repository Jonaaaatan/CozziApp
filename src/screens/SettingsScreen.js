import React, { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import AppScreen from '../components/AppScreen';
import AnimatedPressable from '../components/AnimatedPressable';
import Button from '../components/Button';
import SectionTitle from '../components/SectionTitle';
import { useAuth } from '../context/AuthContext';
import { ROUTES } from '../navigation/routes';
import { normalizePreferences, SPEECH_RATES } from '../utils/preferences';
import { colors, radius } from '../theme';

function ToggleRow({ label, description, value, onChange }) {
  return (
    <AnimatedPressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={s.toggleRow}
    >
      <View style={s.toggleCopy}>
        <Text style={s.label}>{label}</Text>
        {!!description && <Text style={s.description}>{description}</Text>}
      </View>
      <View style={[s.switchTrack, value && s.switchTrackOn]}>
        <View style={[s.switchThumb, value && s.switchThumbOn]} />
      </View>
    </AnimatedPressable>
  );
}

function SelectOption({ label, selected, onPress }) {
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[s.option, selected && s.optionSelected]}
    >
      <Text style={[s.optionText, selected && s.optionTextSelected]}>{label}</Text>
    </AnimatedPressable>
  );
}

export default function SettingsScreen({ navigation }) {
  const { user, updatePreferences } = useAuth();
  const [preferences, setPreferences] = useState(() => normalizePreferences(user.preferences));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const change = (patch) => {
    setPreferences((current) => ({ ...current, ...patch }));
    setError('');
    setSaved(false);
  };

  const save = async () => {
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      await updatePreferences(preferences);
      setSaved(true);
    } catch (saveError) {
      setError(`No se pudieron guardar los ajustes: ${saveError.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen menu>
      <SectionTitle>Configuración</SectionTitle>
      <Text style={s.intro}>
        {user.isGuest
          ? 'Tus preferencias se guardan en este dispositivo.'
          : 'Tus preferencias se guardan en tu cuenta y se sincronizan entre dispositivos.'}
      </Text>

      <SectionTitle>Cocina</SectionTitle>
      <Text style={s.description}>
        Elige si las recetas nuevas empiezan con sus porciones originales o con una cantidad predeterminada.
      </Text>
      <View style={s.options}>
        <SelectOption
          label="Porciones de la receta"
          selected={preferences.defaultServings === null}
          onPress={() => change({ defaultServings: null })}
        />
        <SelectOption
          label="Personalizar"
          selected={preferences.defaultServings !== null}
          onPress={() => change({ defaultServings: preferences.defaultServings ?? 2 })}
        />
      </View>
      {preferences.defaultServings !== null && (
        <View style={s.stepper}>
          <Text style={s.label}>Porciones predeterminadas</Text>
          <View style={s.stepperControls}>
            <AnimatedPressable
              accessibilityLabel="Reducir porciones predeterminadas"
              disabled={preferences.defaultServings <= 1}
              onPress={() => change({ defaultServings: preferences.defaultServings - 1 })}
              style={[s.stepperButton, preferences.defaultServings <= 1 && s.disabled]}
            >
              <Text style={s.stepperButtonText}>−</Text>
            </AnimatedPressable>
            <Text style={s.stepperValue}>{preferences.defaultServings}</Text>
            <AnimatedPressable
              accessibilityLabel="Aumentar porciones predeterminadas"
              disabled={preferences.defaultServings >= 100}
              onPress={() => change({ defaultServings: preferences.defaultServings + 1 })}
              style={[s.stepperButton, preferences.defaultServings >= 100 && s.disabled]}
            >
              <Text style={s.stepperButtonText}>+</Text>
            </AnimatedPressable>
          </View>
        </View>
      )}

      <SectionTitle>Voz</SectionTitle>
      <ToggleRow
        label="Respuestas habladas"
        description="Lee pasos, comandos y respuestas culinarias en voz alta."
        value={preferences.readAloud}
        onChange={(readAloud) => change({ readAloud })}
      />
      <Text style={s.label}>Velocidad de voz</Text>
      <View style={s.options}>
        {SPEECH_RATES.map((rate) => (
          <SelectOption
            key={rate.value}
            label={rate.label}
            selected={preferences.speechRate === rate.value}
            onPress={() => change({ speechRate: rate.value })}
          />
        ))}
      </View>
      {Platform.OS === 'android' ? (
        <ToggleRow
          label="Activar “Oye Cozzi” al abrir una receta"
          description="Android empezará a escuchar automáticamente mientras estés en Cocina conmigo. Puedes apagarlo manualmente en cualquier momento."
          value={preferences.autoHandsFree}
          onChange={(autoHandsFree) => change({ autoHandsFree })}
        />
      ) : (
        <Text style={s.note}>La activación automática de “Oye Cozzi” está disponible en Android.</Text>
      )}

      <SectionTitle>Temporizadores</SectionTitle>
      <ToggleRow
        label="Sonido"
        description="Controla el sonido del aviso en Android y iOS. La web no programa notificaciones locales."
        value={preferences.timerSoundEnabled}
        onChange={(timerSoundEnabled) => change({ timerSoundEnabled })}
      />
      <ToggleRow
        label="Vibración"
        description="Controla la vibración en Cozzi y en notificaciones Android; fuera de la app en iOS depende del sistema."
        value={preferences.timerVibrationEnabled}
        onChange={(timerVibrationEnabled) => change({ timerVibrationEnabled })}
      />
      <Text style={s.note}>
        Los avisos pendientes también se actualizan. En segundo plano, el sistema operativo puede limitar el sonido o la vibración según sus propios ajustes.
      </Text>

      <SectionTitle>Ayuda</SectionTitle>
      <Button
        title="Volver a ver la guía de Cozzi"
        variant="outline"
        onPress={() => navigation.navigate(ROUTES.GUIDE)}
        style={s.guideButton}
      />

      {!!error && <Text style={s.error}>{error}</Text>}
      {!!saved && <Text style={s.success}>Configuración guardada.</Text>}
      <Button
        title={saving ? 'Guardando…' : 'Guardar configuración'}
        onPress={save}
        disabled={saving}
        style={s.saveButton}
      />
    </AppScreen>
  );
}

const s = StyleSheet.create({
  intro: { color: colors.textMuted, fontSize: 13, marginBottom: 8 },
  label: { color: colors.text, fontSize: 13, fontWeight: '700' },
  description: { color: colors.textMuted, fontSize: 12, marginBottom: 10 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  option: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: colors.surface,
  },
  optionSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  optionText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  optionTextSelected: { color: '#fff' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepperButton: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  stepperButtonText: { color: '#fff', fontSize: 20, fontWeight: '700', lineHeight: 24 },
  stepperValue: { color: colors.text, fontSize: 16, fontWeight: '700', minWidth: 22, textAlign: 'center' },
  disabled: { opacity: 0.45 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: 8,
  },
  toggleCopy: { flex: 1, paddingRight: 12 },
  switchTrack: {
    width: 42,
    height: 24,
    borderRadius: radius.pill,
    justifyContent: 'center',
    padding: 3,
    backgroundColor: colors.border,
  },
  switchTrackOn: { backgroundColor: colors.primary },
  switchThumb: { width: 18, height: 18, borderRadius: radius.pill, backgroundColor: colors.surface },
  switchThumbOn: { alignSelf: 'flex-end' },
  note: { color: colors.textMuted, fontSize: 11, marginTop: 2, marginBottom: 8 },
  error: { color: colors.primary, fontSize: 12, marginTop: 8 },
  success: { color: colors.success, fontSize: 12, marginTop: 8, textAlign: 'center' },
  saveButton: { marginTop: 10, marginBottom: 8 },
  guideButton: { marginBottom: 8 },
});
