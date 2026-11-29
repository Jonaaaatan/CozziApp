import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { supabase } from '../services/supabase';
import { clearRecipeCache } from '../services/remoteStorage';
import {
  deleteGuestData,
  ensureGuestUser,
  getJSON,
  GUEST_DATA_KEY,
  GUEST_USER_ID,
  removeKey,
  setJSON,
} from '../services/storage';
import { cancelTimerNotification } from '../services/timerNotifications';
import { DEFAULT_PROFILE_AVATAR_ID } from '../data/profileAvatars';
import {
  DEFAULT_PREFERENCES,
  normalizePreferences,
  preferencesFromProfile,
  preferencesToProfile,
} from '../utils/preferences';

const AuthContext = createContext(null);
const GUEST_EMAIL = 'guest@cozzi.local';

const normEmail = (email) => String(email || '').trim().toLowerCase();
const cookingSessionsKey = (email) => `cozzi:sessions:${email}`;
const guestDataFor = (user, changes = {}) => ({
  name: changes.name ?? user.name,
  favorites: changes.favorites ?? user.favorites,
  history: changes.history ?? user.history,
  allergies: changes.allergies ?? user.allergies,
  avatarId: changes.avatarId ?? user.avatarId ?? DEFAULT_PROFILE_AVATAR_ID,
  preferences: changes.preferences ?? user.preferences,
  guestImportId: changes.guestImportId ?? user.guestImportId,
});

async function clearLocalCookingData(email) {
  const key = cookingSessionsKey(email);
  const warnings = [];
  let notificationIds = [];
  try {
    const sessions = await getJSON(key, {});
    notificationIds = [...new Set(Object.values(sessions || {}).flatMap((session) =>
      Array.isArray(session?.timers)
        ? session.timers.map((timer) => timer.notificationId || timer.id).filter(Boolean)
        : [],
    ))];
  } catch (error) {
    warnings.push(`No se pudieron leer los temporizadores locales: ${error.message}`);
  }

  try {
    await removeKey(key);
  } catch (error) {
    warnings.push(`No se pudieron borrar las sesiones locales: ${error.message}`);
  }

  const results = await Promise.allSettled(notificationIds.map(cancelTimerNotification));
  results.forEach((result) => {
    if (result.status === 'rejected') {
      warnings.push(`No se pudo cancelar un aviso local: ${result.reason?.message || result.reason}`);
    }
  });
  return warnings;
}

async function getFunctionErrorMessage(error) {
  const response = error.context;
  if (!response || typeof response.clone !== 'function') return error.message;

  try {
    const body = await response.clone().json();
    return body.error || body.message || error.message;
  } catch {
    const body = await response.clone().text();
    return body || error.message;
  }
}

const recoveryLinkParams = (url) => {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  const params = new URLSearchParams(parsed.search);
  new URLSearchParams(parsed.hash.replace(/^#/, '')).forEach((value, key) => {
    if (!params.has(key)) params.set(key, value);
  });
  const isRecoveryLink = parsed.hostname === 'reset-password'
    || parsed.pathname.endsWith('/reset-password')
    || params.get('reset_password') === '1'
    || params.get('type') === 'recovery';
  return isRecoveryLink ? params : null;
};

export function validateRegister({ name, email, password, confirm }) {
  if (String(name || '').trim().length < 2) return 'Escribe tu nombre completo.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())) return 'Escribe un correo válido.';
  if (String(password || '').length < 6) return 'La contraseña debe tener al menos 6 caracteres.';
  if (password !== confirm) return 'Las contraseñas no coinciden.';
  return null;
}

async function loadUser(authUser) {
  const [profileResult, favoritesResult, historyResult] = await Promise.all([
    supabase.from('profiles')
      .select('name,allergies,avatar_id,default_servings,read_aloud,speech_rate,auto_hands_free,timer_sound_enabled,timer_vibration_enabled')
      .eq('id', authUser.id)
      .single(),
    supabase.from('favorites')
      .select('recipe_id')
      .eq('user_id', authUser.id),
    supabase.from('recipe_history')
      .select('recipe_id,recipe_title,category,completed_at,progress')
      .eq('user_id', authUser.id)
      .order('completed_at'),
  ]);
  if (profileResult.error) throw profileResult.error;
  if (favoritesResult.error) throw favoritesResult.error;
  if (historyResult.error) throw historyResult.error;

  return {
    id: authUser.id,
    email: authUser.email,
    isGuest: false,
    name: profileResult.data.name,
    allergies: profileResult.data.allergies || [],
    avatarId: profileResult.data.avatar_id || DEFAULT_PROFILE_AVATAR_ID,
    preferences: preferencesFromProfile(profileResult.data),
    favorites: favoritesResult.data.map((favorite) => favorite.recipe_id),
    history: historyResult.data.map((item) => ({
      recipeId: item.recipe_id,
      title: item.recipe_title,
      category: item.category,
      date: item.completed_at,
      progress: Number(item.progress),
    })),
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [storageError, setStorageError] = useState('');
  const [passwordRecoveryStatus, setPasswordRecoveryStatus] = useState('idle');
  const [passwordRecoveryError, setPasswordRecoveryError] = useState('');
  const userRef = useRef(null);
  const signUpInProgressRef = useRef(false);
  userRef.current = user;

  useEffect(() => {
    let active = true;
    let request = 0;

    const syncSession = async (session) => {
      const currentRequest = ++request;
      setStorageError('');
      if (!session?.user) {
        if (userRef.current?.isGuest) {
          setLoading(false);
          return;
        }
        clearRecipeCache();
        setUser(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const nextUser = await loadUser(session.user);
        if (active && currentRequest === request) setUser(nextUser);
      } catch (error) {
        if (active && currentRequest === request) {
          setStorageError(`No se pudo cargar tu perfil de Supabase: ${error.message}`);
        }
      } finally {
        if (active && currentRequest === request) setLoading(false);
      }
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (signUpInProgressRef.current && event !== 'SIGNED_OUT') return;
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryError('');
        setPasswordRecoveryStatus('ready');
      }
      setTimeout(() => {
        if (active) void syncSession(session);
      }, 0);
    });

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (error) throw error;
        if (active) void syncSession(data.session);
      })
      .catch((error) => {
        if (active) {
          setStorageError(`No se pudo restaurar la sesión de Supabase: ${error.message}`);
          setLoading(false);
        }
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const handledUrls = new Set();
    const handleRecoveryUrl = async (url) => {
      if (!url || handledUrls.has(url)) return;
      const params = recoveryLinkParams(url);
      if (!params) return;
      handledUrls.add(url);
      setPasswordRecoveryError('');
      setPasswordRecoveryStatus('processing');

      try {
        const linkError = params.get('error_description') || params.get('error');
        if (linkError) throw new Error(linkError);

        if (Platform.OS !== 'web') {
          const code = params.get('code');
          const accessToken = params.get('access_token');
          const refreshToken = params.get('refresh_token');
          if (code) {
            const { error } = await supabase.auth.exchangeCodeForSession(code);
            if (error) throw error;
          } else if (accessToken && refreshToken) {
            const { error } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            if (error) throw error;
          } else {
            throw new Error('El enlace de recuperación no es válido o ya venció.');
          }
        }

        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!data.session) throw new Error('El enlace de recuperación no es válido o ya venció.');

        if (active) {
          setPasswordRecoveryError('');
          setPasswordRecoveryStatus('ready');
        }
        if (Platform.OS === 'web') {
          window.history.replaceState({}, '', window.location.pathname);
        }
      } catch (error) {
        if (active) {
          setPasswordRecoveryError(error.message);
          setPasswordRecoveryStatus('error');
        }
      }
    };

    const subscription = Linking.addEventListener('url', ({ url }) => {
      void handleRecoveryUrl(url);
    });
    if (Platform.OS === 'web') {
      void handleRecoveryUrl(window.location.href);
    } else {
      Linking.getInitialURL()
        .then(handleRecoveryUrl)
        .catch((error) => {
          if (active) {
            setPasswordRecoveryError(error.message);
            setPasswordRecoveryStatus('error');
          }
        });
    }

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    storageError,
    passwordRecoveryStatus,
    passwordRecoveryError,

    async continueAsGuest({ clearSavedSession = false } = {}) {
      if (clearSavedSession) {
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) throw error;
      }
      ensureGuestUser();
      const saved = await getJSON(GUEST_DATA_KEY, {});
      const nextUser = {
        id: GUEST_USER_ID,
        email: GUEST_EMAIL,
        isGuest: true,
        name: saved.name || 'Invitado',
        allergies: Array.isArray(saved.allergies) ? saved.allergies : [],
        avatarId: saved.avatarId || DEFAULT_PROFILE_AVATAR_ID,
        preferences: normalizePreferences(saved.preferences || DEFAULT_PREFERENCES),
        favorites: Array.isArray(saved.favorites) ? saved.favorites : [],
        history: Array.isArray(saved.history) ? saved.history : [],
        guestImportId: saved.guestImportId,
      };
      clearRecipeCache();
      setStorageError('');
      userRef.current = nextUser;
      setUser(nextUser);
    },

    async signUp({ name, email, password, confirm, allergies = [] }) {
      const validationError = validateRegister({ name, email, password, confirm });
      if (validationError) return { ok: false, error: validationError };

      signUpInProgressRef.current = true;
      try {
        const { data, error } = await supabase.auth.signUp({
          email: normEmail(email),
          password,
          options: {
            data: { name: name.trim(), allergies },
          },
        });
        if (error) return { ok: false, error: error.message };
        if (!data.user) return { ok: false, error: 'No se pudo crear la cuenta.' };

        if (data.session) {
          const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
          if (signOutError) {
            return {
              ok: false,
              error: `La cuenta se creó, pero no se pudo cerrar la sesión automáticamente: ${signOutError.message}`,
            };
          }
        }
        return { ok: true, requiresEmailConfirmation: !data.session };
      } finally {
        signUpInProgressRef.current = false;
      }
    },

    async signIn({ email, password }) {
      const key = normEmail(email);
      if (!key || !password) return { ok: false, error: 'Escribe tu correo y contraseña.' };

      const { data, error } = await supabase.auth.signInWithPassword({
        email: key,
        password,
      });
      if (error) return { ok: false, error: 'Correo o contraseña incorrectos.' };
      const nextUser = await loadUser(data.user);
      userRef.current = nextUser;
      setUser(nextUser);
      return { ok: true };
    },

    async requestPasswordReset(email) {
      const key = normEmail(email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key)) {
        return { ok: false, error: 'Escribe un correo válido.' };
      }

      const redirectTo = Platform.OS === 'web'
        ? `${window.location.origin}/?reset_password=1`
        : 'cozzi://reset-password';
      const { error } = await supabase.auth.resetPasswordForEmail(key, { redirectTo });
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    },

    async updatePassword(password) {
      if (passwordRecoveryStatus !== 'ready') {
        throw new Error('Abre primero el enlace de recuperación enviado a tu correo.');
      }
      const { data, error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      return data;
    },

    dismissPasswordRecovery() {
      setPasswordRecoveryError('');
      setPasswordRecoveryStatus('idle');
      if (Platform.OS === 'web') {
        window.history.replaceState({}, '', window.location.pathname);
      }
    },

    async signOut() {
      if (!userRef.current?.isGuest) {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
      }
      clearRecipeCache();
      userRef.current = null;
      setUser(null);
      setPasswordRecoveryError('');
      setPasswordRecoveryStatus('idle');
    },

    async deleteAccount() {
      const current = userRef.current;
      if (!current) throw new Error('No hay una cuenta activa para eliminar.');

      if (current.isGuest) {
        await deleteGuestData();
      } else {
        const { error } = await supabase.functions.invoke('delete-account');
        if (error) {
          throw new Error(`No se pudo eliminar la cuenta: ${await getFunctionErrorMessage(error)}`);
        }
      }

      const warnings = await clearLocalCookingData(current.email);
      if (!current.isGuest) {
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) warnings.push(`No se pudo cerrar la sesión local: ${error.message}`);
      }
      clearRecipeCache();
      userRef.current = null;
      setUser(null);
      setPasswordRecoveryError('');
      setPasswordRecoveryStatus('idle');
      return { warning: warnings.join('\n') };
    },

    async updateUser(patch) {
      const current = userRef.current;
      if (!current) return null;
      const changes = typeof patch === 'function' ? patch(current) : patch;
      if (current.isGuest) {
        const nextUser = { ...current, ...changes };
        await setJSON(GUEST_DATA_KEY, guestDataFor(nextUser));
        userRef.current = nextUser;
        setUser(nextUser);
        return nextUser;
      }
      const profileChanges = {};
      if (Object.prototype.hasOwnProperty.call(changes, 'name')) profileChanges.name = changes.name;
      if (Object.prototype.hasOwnProperty.call(changes, 'allergies')) profileChanges.allergies = changes.allergies;
      if (Object.prototype.hasOwnProperty.call(changes, 'avatarId')) profileChanges.avatar_id = changes.avatarId;
      if (Object.keys(profileChanges).length) {
        const { error } = await supabase.from('profiles')
          .update(profileChanges)
          .eq('id', current.id);
        if (error) throw error;
      }
      const nextUser = { ...current };
      if (Object.prototype.hasOwnProperty.call(changes, 'name')) nextUser.name = changes.name;
      if (Object.prototype.hasOwnProperty.call(changes, 'allergies')) nextUser.allergies = changes.allergies;
      if (Object.prototype.hasOwnProperty.call(changes, 'avatarId')) nextUser.avatarId = changes.avatarId;
      userRef.current = nextUser;
      setUser(nextUser);
      return nextUser;
    },

    async importGuestData(snapshot) {
      const current = userRef.current;
      if (!current || current.isGuest) throw new Error('Inicia sesión con una cuenta para importar los datos.');
      if (!snapshot?.sourceId || !snapshot?.payload || !snapshot.hasData) {
        throw new Error('No hay datos de invitado válidos para importar.');
      }

      const { data, error } = await supabase.rpc('import_guest_data', {
        p_source_id: snapshot.sourceId,
        p_payload: snapshot.payload,
      });
      if (error) throw error;

      clearRecipeCache();
      const nextUser = await loadUser({ id: current.id, email: current.email });
      userRef.current = nextUser;
      setUser(nextUser);

      let cleanupWarning = '';
      try {
        await deleteGuestData();
      } catch (cleanupError) {
        cleanupWarning = `La importación se completó, pero no se pudieron borrar los datos locales de invitado: ${cleanupError.message}`;
      }
      return { ...(data || {}), cleanupWarning };
    },

    async updatePreferences(value) {
      const current = userRef.current;
      if (!current) throw new Error('No hay una cuenta activa para guardar la configuración.');
      const preferences = normalizePreferences(value);
      if (current.isGuest) {
        const nextUser = { ...current, preferences };
        await setJSON(GUEST_DATA_KEY, guestDataFor(nextUser));
        userRef.current = nextUser;
        setUser(nextUser);
        return nextUser;
      }

      const { error } = await supabase.from('profiles')
        .update(preferencesToProfile(preferences))
        .eq('id', current.id);
      if (error) throw error;

      const nextUser = { ...current, preferences };
      userRef.current = nextUser;
      setUser(nextUser);
      return nextUser;
    },

    async toggleFavorite(recipeId) {
      const current = userRef.current;
      if (!current) return null;
      const isFavorite = current.favorites.includes(recipeId);
      if (current.isGuest) {
        const favorites = isFavorite
          ? current.favorites.filter((id) => id !== recipeId)
          : [...current.favorites, recipeId];
        const nextUser = { ...current, favorites };
        await setJSON(GUEST_DATA_KEY, guestDataFor(nextUser));
        userRef.current = nextUser;
        setUser(nextUser);
        return nextUser;
      }
      const request = isFavorite
        ? supabase.from('favorites').delete().eq('user_id', current.id).eq('recipe_id', recipeId)
        : supabase.from('favorites').insert({ user_id: current.id, recipe_id: recipeId });
      const { error } = await request;
      if (error) throw error;
      const favorites = isFavorite
        ? current.favorites.filter((id) => id !== recipeId)
        : [...current.favorites, recipeId];
      const nextUser = { ...current, favorites };
      userRef.current = nextUser;
      setUser(nextUser);
      return nextUser;
    },

    async recordCompletion(recipe) {
      const current = userRef.current;
      if (!current) return null;
      if (current.isGuest) {
        const historyItem = {
          recipeId: recipe.id,
          title: recipe.title,
          category: recipe.category,
          date: new Date().toISOString(),
          progress: 1,
        };
        const history = [...current.history, historyItem];
        const nextUser = { ...current, history };
        await setJSON(GUEST_DATA_KEY, guestDataFor(nextUser));
        userRef.current = nextUser;
        setUser(nextUser);
        return nextUser;
      }
      const { data, error } = await supabase.from('recipe_history')
        .insert({
          user_id: current.id,
          recipe_id: recipe.id,
          recipe_title: recipe.title,
          category: recipe.category,
          progress: 1,
        })
        .select('recipe_id,recipe_title,category,completed_at,progress')
        .single();
      if (error) throw error;
      const historyItem = {
        recipeId: data.recipe_id,
        title: data.recipe_title,
        category: data.category,
        date: data.completed_at,
        progress: Number(data.progress),
      };
      const nextUser = { ...current, history: [...current.history, historyItem] };
      userRef.current = nextUser;
      setUser(nextUser);
      return nextUser;
    },
  }), [user, loading, storageError, passwordRecoveryStatus, passwordRecoveryError]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
