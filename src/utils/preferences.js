export const DEFAULT_PREFERENCES = Object.freeze({
  defaultServings: null,
  readAloud: true,
  speechRate: 1,
  autoHandsFree: false,
  timerSoundEnabled: true,
  timerVibrationEnabled: true,
});

export const SPEECH_RATES = [
  { value: 0.7, label: 'Lenta' },
  { value: 1, label: 'Normal' },
  { value: 1.2, label: 'Rápida' },
  { value: 1.5, label: 'Muy rápida' },
];

export function normalizePreferences(value = {}) {
  const defaultServings = Number(value.defaultServings);
  const speechRate = Number(value.speechRate);
  return {
    defaultServings: Number.isInteger(defaultServings) && defaultServings >= 1 && defaultServings <= 100
      ? defaultServings
      : null,
    readAloud: value.readAloud !== false,
    speechRate: Number.isFinite(speechRate) && speechRate >= 0.5 && speechRate <= 2
      ? speechRate
      : DEFAULT_PREFERENCES.speechRate,
    autoHandsFree: value.autoHandsFree === true,
    timerSoundEnabled: value.timerSoundEnabled !== false,
    timerVibrationEnabled: value.timerVibrationEnabled !== false,
  };
}

export function preferencesFromProfile(row) {
  return normalizePreferences({
    defaultServings: row.default_servings,
    readAloud: row.read_aloud,
    speechRate: row.speech_rate,
    autoHandsFree: row.auto_hands_free,
    timerSoundEnabled: row.timer_sound_enabled,
    timerVibrationEnabled: row.timer_vibration_enabled,
  });
}

export function preferencesToProfile(value) {
  const preferences = normalizePreferences(value);
  return {
    default_servings: preferences.defaultServings,
    read_aloud: preferences.readAloud,
    speech_rate: preferences.speechRate,
    auto_hands_free: preferences.autoHandsFree,
    timer_sound_enabled: preferences.timerSoundEnabled,
    timer_vibration_enabled: preferences.timerVibrationEnabled,
  };
}
