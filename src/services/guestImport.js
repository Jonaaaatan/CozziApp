import {
  getPantryItems,
  getShoppingList,
  getUserRecipes,
} from './remoteStorage';
import {
  GUEST_DATA_KEY,
  GUEST_USER_ID,
  getJSON,
  setJSON,
} from './storage';
import { DEFAULT_PROFILE_AVATAR_ID, getProfileAvatar } from '../data/profileAvatars';
import {
  DEFAULT_PREFERENCES,
  normalizePreferences,
  preferencesToProfile,
} from '../utils/preferences';

const createSourceId = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
  const random = Math.floor(Math.random() * 16);
  return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
});

const preferencesChanged = (preferences) => {
  const current = normalizePreferences(preferences);
  return Object.keys(DEFAULT_PREFERENCES).some(
    (key) => current[key] !== DEFAULT_PREFERENCES[key],
  );
};

export const guestImportDismissedKey = (userId, sourceId) =>
  `cozzi:guest:import-dismissed:${userId}:${sourceId}`;

export async function getGuestImportSnapshot() {
  const [stored, recipes, pantryItems, shoppingList] = await Promise.all([
    getJSON(GUEST_DATA_KEY, {}),
    getUserRecipes(GUEST_USER_ID),
    getPantryItems(GUEST_USER_ID),
    getShoppingList(GUEST_USER_ID),
  ]);
  const guestData = stored && typeof stored === 'object' ? stored : {};
  const sourceId = guestData.guestImportId || createSourceId();
  if (!guestData.guestImportId) {
    await setJSON(GUEST_DATA_KEY, { ...guestData, guestImportId: sourceId });
  }

  const preferences = normalizePreferences(guestData.preferences);
  const avatarId = getProfileAvatar(guestData.avatarId || DEFAULT_PROFILE_AVATAR_ID).id;
  const favorites = Array.isArray(guestData.favorites) ? guestData.favorites : [];
  const history = Array.isArray(guestData.history) ? guestData.history : [];
  const allergies = Array.isArray(guestData.allergies) ? guestData.allergies : [];
  const counts = {
    recipes: recipes.length,
    pantryItems: pantryItems.length,
    shoppingItems: shoppingList.length,
    favorites: favorites.length,
    history: history.length,
    allergies: allergies.length,
    preferences: preferencesChanged(preferences) ? 1 : 0,
    avatar: avatarId !== DEFAULT_PROFILE_AVATAR_ID ? 1 : 0,
  };

  return {
    sourceId,
    counts,
    hasData: Object.values(counts).some((count) => count > 0),
    payload: {
      recipes,
      pantryItems,
      shoppingList,
      favorites,
      history,
      allergies,
      preferences: preferencesToProfile(preferences),
      avatarId,
    },
  };
}
