import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

const channelSetups = new Map();

const channelIdFor = ({ soundEnabled, vibrationEnabled }) =>
  `cooking-timers-${soundEnabled ? 'sound' : 'silent'}-${vibrationEnabled ? 'vibrate' : 'quiet'}`;

async function ensureNotificationPermission(preferences) {
  if (Platform.OS === 'android') {
    const channelId = channelIdFor(preferences);
    if (!channelSetups.has(channelId)) {
      channelSetups.set(channelId, Notifications.setNotificationChannelAsync(channelId, {
        name: 'Temporizadores de cocina',
        importance: Notifications.AndroidImportance.HIGH,
        sound: preferences.soundEnabled ? 'default' : null,
        enableVibrate: preferences.vibrationEnabled,
        vibrationPattern: preferences.vibrationEnabled ? [0, 250, 250, 250] : [],
      }));
    }
    await channelSetups.get(channelId);
  }

  let permissions = await Notifications.getPermissionsAsync();
  if (!permissions.granted && permissions.canAskAgain) {
    permissions = await Notifications.requestPermissionsAsync();
  }
  const provisional = permissions.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  if (!permissions.granted && !provisional) {
    throw new Error('Activa las notificaciones de Cozzi en los ajustes del dispositivo.');
  }
}

export async function scheduleTimerNotification(
  timer,
  recipeTitle,
  { soundEnabled = true, vibrationEnabled = true } = {},
) {
  if (Platform.OS === 'web') return null;
  const preferences = { soundEnabled, vibrationEnabled };
  await ensureNotificationPermission(preferences);

  return Notifications.scheduleNotificationAsync({
    identifier: timer.id,
    content: {
      title: `Temporizador terminado: ${recipeTitle}`,
      body: `Terminó el temporizador de ${timer.label}.`,
      sound: soundEnabled,
      data: { timerId: timer.id, recipeId: timer.recipeId },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(timer.endsAt),
      channelId: Platform.OS === 'android' ? channelIdFor(preferences) : undefined,
      delivery: 'bestEffort',
    },
  });
}

export async function cancelTimerNotification(notificationId) {
  if (notificationId && Platform.OS !== 'web') {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  }
}
