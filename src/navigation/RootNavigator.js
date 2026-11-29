import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { ROUTES } from './routes';
import { colors } from '../theme';
import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';
import ResetPasswordScreen from '../screens/ResetPasswordScreen';
import HomeScreen from '../screens/HomeScreen';
import SearchScreen from '../screens/SearchScreen';
import WhatCanICookScreen from '../screens/WhatCanICookScreen';
import RecipeDetailScreen from '../screens/RecipeDetailScreen';
import CookWithMeScreen from '../screens/CookWithMeScreen';
import ShoppingListScreen from '../screens/ShoppingListScreen';
import ProfileScreen from '../screens/ProfileScreen';
import MyRecipesScreen from '../screens/MyRecipesScreen';
import SettingsScreen from '../screens/SettingsScreen';
import GuestImportScreen from '../screens/GuestImportScreen';
import OnboardingScreen, { ReplayOnboardingScreen } from '../screens/OnboardingScreen';
import { getJSON, setJSON } from '../services/storage';
import { getGuestImportSnapshot, guestImportDismissedKey } from '../services/guestImport';

const Stack = createNativeStackNavigator();
const ONBOARDING_KEY = 'cozzi:onboarding:completed:v1';

// Flujo condicional: sin sesión -> Login/Registro; con sesión -> app.
export default function RootNavigator() {
  const {
    user,
    loading,
    storageError,
    passwordRecoveryStatus,
    continueAsGuest,
  } = useAuth();
  const [guestError, setGuestError] = useState('');
  const [onboardingStatus, setOnboardingStatus] = useState('loading');
  const [onboardingCompleted, setOnboardingCompleted] = useState(false);
  const [onboardingError, setOnboardingError] = useState('');
  const [guestImportCheck, setGuestImportCheck] = useState({
    userId: null,
    status: 'idle',
    shouldPrompt: false,
  });

  const loadOnboardingStatus = async () => {
    setOnboardingStatus('loading');
    setOnboardingError('');
    try {
      const completed = await getJSON(ONBOARDING_KEY, false);
      setOnboardingCompleted(completed === true);
      setOnboardingStatus('ready');
    } catch (error) {
      setOnboardingError(error.message);
      setOnboardingStatus('error');
    }
  };

  React.useEffect(() => {
    void loadOnboardingStatus();
  }, []);

  React.useEffect(() => {
    if (!user || user.isGuest || !onboardingCompleted) {
      setGuestImportCheck({ userId: user?.id || null, status: 'ready', shouldPrompt: false });
      return undefined;
    }

    let active = true;
    const userId = user.id;
    setGuestImportCheck({ userId, status: 'loading', shouldPrompt: false });
    (async () => {
      try {
        const snapshot = await getGuestImportSnapshot();
        const dismissed = snapshot.hasData
          ? await getJSON(guestImportDismissedKey(userId, snapshot.sourceId), false)
          : false;
        if (active) {
          setGuestImportCheck({
            userId,
            status: 'ready',
            shouldPrompt: snapshot.hasData && dismissed !== true,
          });
        }
      } catch {
        if (active) setGuestImportCheck({ userId, status: 'ready', shouldPrompt: true });
      }
    })();
    return () => { active = false; };
  }, [user?.id, user?.isGuest, onboardingCompleted]);

  const completeOnboarding = async () => {
    await setJSON(ONBOARDING_KEY, true);
    setOnboardingCompleted(true);
    setOnboardingStatus('ready');
  };

  if (passwordRecoveryStatus !== 'idle') {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name={ROUTES.RESET_PASSWORD} component={ResetPasswordScreen} />
      </Stack.Navigator>
    );
  }
  // Mientras se restaura la sesión guardada evitamos parpadear la pantalla de login.
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }
  if (storageError) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
        <Text style={{ color: colors.primary, textAlign: 'center' }}>{storageError}</Text>
        <Pressable
          onPress={() => continueAsGuest({ clearSavedSession: true }).catch((error) => setGuestError(error.message))}
          style={{ marginTop: 20 }}
        >
          <Text style={{ color: colors.primary, fontWeight: '700' }}>Continuar sin cuenta</Text>
        </Pressable>
        {!!guestError && <Text style={{ color: colors.primary, marginTop: 8 }}>{guestError}</Text>}
      </View>
    );
  }
  if (onboardingStatus === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }
  if (onboardingStatus === 'error') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
        <Text style={{ color: colors.primary, textAlign: 'center' }}>
          No se pudo cargar la guía inicial: {onboardingError}
        </Text>
        <Pressable onPress={() => { void loadOnboardingStatus(); }} style={{ marginTop: 20 }}>
          <Text style={{ color: colors.primary, fontWeight: '700' }}>Reintentar</Text>
        </Pressable>
      </View>
    );
  }
  if (!onboardingCompleted) {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name={ROUTES.ONBOARDING}>
          {() => <OnboardingScreen onComplete={completeOnboarding} />}
        </Stack.Screen>
      </Stack.Navigator>
    );
  }
  if (user && !user.isGuest && (
    guestImportCheck.userId !== user.id || guestImportCheck.status === 'loading'
  )) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }
  return (
    <Stack.Navigator
      key={user ? `user-${user.id}` : 'auth'}
      initialRouteName={
        user && !user.isGuest && guestImportCheck.shouldPrompt
          ? ROUTES.GUEST_IMPORT
          : user
            ? ROUTES.HOME
            : ROUTES.LOGIN
      }
      screenOptions={{ headerShown: false }}
    >
      {user ? (
        <>
          <Stack.Screen name={ROUTES.GUEST_IMPORT} component={GuestImportScreen} />
          <Stack.Screen name={ROUTES.HOME} component={HomeScreen} />
          <Stack.Screen name={ROUTES.SEARCH} component={SearchScreen} />
          <Stack.Screen name={ROUTES.PANTRY} component={WhatCanICookScreen} />
          <Stack.Screen name={ROUTES.RECIPE} component={RecipeDetailScreen} />
          <Stack.Screen name={ROUTES.COOK} component={CookWithMeScreen} />
          <Stack.Screen name={ROUTES.SHOPPING} component={ShoppingListScreen} />
          <Stack.Screen name={ROUTES.PROFILE} component={ProfileScreen} />
          <Stack.Screen name={ROUTES.MY_RECIPES} component={MyRecipesScreen} />
          <Stack.Screen name={ROUTES.SETTINGS} component={SettingsScreen} />
          <Stack.Screen name={ROUTES.GUIDE} component={ReplayOnboardingScreen} />
        </>
      ) : (
        <>
          <Stack.Screen name={ROUTES.LOGIN} component={LoginScreen} />
          <Stack.Screen name={ROUTES.REGISTER} component={RegisterScreen} />
          <Stack.Screen name={ROUTES.FORGOT_PASSWORD} component={ForgotPasswordScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}
