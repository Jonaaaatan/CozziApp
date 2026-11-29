import React, { useEffect, useState } from 'react';
import { View, Text, Image, Pressable, StyleSheet } from 'react-native';
import AppScreen from '../components/AppScreen';
import Button from '../components/Button';
import Chip from '../components/Chip';
import Input from '../components/Input';
import SectionTitle from '../components/SectionTitle';
import { useAuth } from '../context/AuthContext';
import { allergyOptions, getRecipe } from '../data/mock';
import { getCachedRecipe, getRecipes } from '../services/remoteStorage';
import { DEFAULT_PROFILE_AVATAR_ID, getProfileAvatar, PROFILE_AVATARS } from '../data/profileAvatars';
import { computeStats } from '../utils/ranks';
import { ROUTES } from '../navigation/routes';
import { confirmChoice, notify } from '../utils/notify';
import { colors, radius } from '../theme';

const normalizeAllergy = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLocaleLowerCase();

export default function ProfileScreen({ navigation }) {
  const { user, updateUser, deleteAccount } = useAuth();
  const [recipes, setRecipes] = useState([]);
  const [recipesError, setRecipesError] = useState('');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [avatarId, setAvatarId] = useState(getProfileAvatar(user.avatarId || DEFAULT_PROFILE_AVATAR_ID).id);
  const [allergies, setAllergies] = useState(user.allergies);
  const [customAllergy, setCustomAllergy] = useState('');
  const [profileError, setProfileError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    let active = true;
    getRecipes(user.id)
      .then((loadedRecipes) => { if (active) { setRecipes(loadedRecipes); setRecipesError(''); } })
      .catch((error) => { if (active) setRecipesError(`No se pudieron cargar las recetas: ${error.message}`); });
    return () => { active = false; };
  }, [user.id]);

  // Nivel, progreso y logros salen del historial de recetas completadas.
  const stats = computeStats(user.history);
  const avatar = getProfileAvatar(editing ? avatarId : user.avatarId);
  const recipeById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const beginEdit = () => {
    setName(user.name);
    setAvatarId(getProfileAvatar(user.avatarId || DEFAULT_PROFILE_AVATAR_ID).id);
    setAllergies(user.allergies);
    setCustomAllergy('');
    setProfileError('');
    setEditing(true);
  };
  const hasAllergy = (allergy) =>
    allergies.some((item) => normalizeAllergy(item) === normalizeAllergy(allergy));
  const toggleAllergy = (allergy) => {
    setAllergies((selected) => selected.some(
      (item) => normalizeAllergy(item) === normalizeAllergy(allergy),
    )
      ? selected.filter((item) => normalizeAllergy(item) !== normalizeAllergy(allergy))
      : [...selected, allergy]);
  };
  const addCustomAllergy = () => {
    const additions = customAllergy.split(/[,;/]/).map((item) => item.trim()).filter(Boolean);
    if (!additions.length) return;
    const nextAllergies = [...allergies];
    additions.forEach((allergy) => {
      if (!nextAllergies.some((item) => normalizeAllergy(item) === normalizeAllergy(allergy))) {
        nextAllergies.push(allergy);
      }
    });
    if (nextAllergies.length === allergies.length) {
      setProfileError('Esa alergia ya está registrada.');
      return;
    }
    setAllergies(nextAllergies);
    setCustomAllergy('');
    setProfileError('');
  };
  const removeCustomAllergy = (allergy) => {
    setAllergies((selected) => selected.filter((item) => item !== allergy));
  };
  const saveProfile = async () => {
    if (name.trim().length < 2) {
      setProfileError('Escribe un nombre de al menos 2 caracteres.');
      return;
    }
    setSaving(true);
    setProfileError('');
    try {
      await updateUser({ name: name.trim(), allergies, avatarId });
      setEditing(false);
    } catch (error) {
      setProfileError(`No se pudo guardar el perfil: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };
  const removeAccount = async () => {
    if (deleting) return;
    const guest = user.isGuest;
    const confirmed = await confirmChoice(
      guest ? 'Eliminar datos de invitado' : 'Eliminar cuenta',
      guest
        ? 'Se borrarán de este dispositivo tu perfil de invitado, recetas propias, favoritos, historial, lista de compras y sesiones de cocina. Esta acción no se puede deshacer.'
        : 'Tu cuenta y sus datos guardados en Cozzi se eliminarán permanentemente. Esta acción no se puede deshacer.',
      { cancelText: 'Cancelar', confirmText: 'Eliminar' },
    );
    if (!confirmed) return;

    setDeleting(true);
    setProfileError('');
    try {
      const result = await deleteAccount();
      if (result.warning) notify('Datos eliminados con advertencias', result.warning);
    } catch (error) {
      setProfileError(`No se pudo completar la eliminación: ${error.message}`);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppScreen menu>
      <View style={s.avatar}>
        <Image source={avatar.source} style={s.avatarImage} resizeMode="cover" />
      </View>
      <Text style={s.name}>{user.name}</Text>
      {!editing && (
        <Button
          title={user.isGuest ? 'Personalizar perfil' : 'Editar perfil'}
          variant="outline"
          onPress={beginEdit}
          style={s.editButton}
        />
      )}
      {editing && (
        <View style={s.editor}>
          <SectionTitle>Nombre</SectionTitle>
          <Input
            placeholder="Nombre"
            autoCapitalize="words"
            value={name}
            onChangeText={setName}
          />
          <SectionTitle>Avatar</SectionTitle>
          <Text style={s.allergyHint}>Elige una imagen para personalizar tu perfil.</Text>
          <View style={s.avatarOptions}>
            {PROFILE_AVATARS.map((option) => (
              <Pressable
                key={option.id}
                accessibilityRole="button"
                accessibilityLabel={`Elegir avatar ${option.label}`}
                accessibilityState={{ selected: avatarId === option.id }}
                onPress={() => setAvatarId(option.id)}
                style={[
                  s.avatarOption,
                  avatarId === option.id && s.avatarOptionSelected,
                ]}
              >
                <Image source={option.source} style={s.avatarOptionImage} resizeMode="cover" />
              </Pressable>
            ))}
          </View>
          <SectionTitle>Alergias</SectionTitle>
          <View style={s.row}>
            {allergyOptions.map((allergy) => (
              <Chip
                key={allergy}
                label={allergy}
                active={hasAllergy(allergy)}
                onPress={() => toggleAllergy(allergy)}
              />
            ))}
          </View>
          <SectionTitle>Alergias personalizadas</SectionTitle>
          <Text style={s.allergyHint}>Agrega una o varias, separadas por coma.</Text>
          <View style={s.addAllergyRow}>
            <Input
              placeholder="Ej. soya"
              value={customAllergy}
              onChangeText={setCustomAllergy}
              onSubmitEditing={addCustomAllergy}
              returnKeyType="done"
              style={s.allergyInput}
            />
            <Pressable
              accessibilityRole="button"
              onPress={addCustomAllergy}
              style={s.addAllergyButton}
            >
              <Text style={s.addAllergyText}>Agregar</Text>
            </Pressable>
          </View>
          <View style={s.row}>
            {allergies
              .filter((allergy) => !allergyOptions.some(
                (option) => normalizeAllergy(option) === normalizeAllergy(allergy),
              ))
              .map((allergy) => (
                <Pressable
                  key={allergy}
                  accessibilityRole="button"
                  accessibilityLabel={`Quitar alergia ${allergy}`}
                  onPress={() => removeCustomAllergy(allergy)}
                  style={s.customAllergy}
                >
                  <Text style={s.customAllergyText}>{allergy}  ×</Text>
                </Pressable>
              ))}
          </View>
          {!!profileError && <Text style={s.error}>{profileError}</Text>}
          <Button
            title={saving ? 'Guardando…' : 'Guardar perfil'}
            onPress={() => { if (!saving) saveProfile(); }}
            style={{ marginTop: 12, opacity: saving ? 0.6 : 1 }}
          />
          <Button
            title="Cancelar"
            variant="outline"
            onPress={() => { setEditing(false); setProfileError(''); }}
            style={{ marginTop: 8 }}
          />
        </View>
      )}
      <Text style={s.level}>Nivel {stats.level} — {stats.levelName}</Text>
      <View style={s.track}><View style={[s.fill, { width: `${stats.progress * 100}%` }]} /></View>
      <Text style={s.hint}>
        {stats.total} {stats.total === 1 ? 'receta completada' : 'recetas completadas'}
        {stats.nextLevelName ? ` · ${stats.remainingToNext} para ${stats.nextLevelName}` : ' · ¡Nivel máximo!'}
      </Text>

      <SectionTitle>Logros</SectionTitle>
      <View style={s.row}>
        {stats.achievements.map((a) => (
          <View
            key={a.id}
            style={s.badgeWrap}
            accessible
            accessibilityLabel={`${a.label}: ${a.desc}. ${a.current} de ${a.goal}.`}
          >
            <View style={[s.badge, a.unlocked && s.badgeOn]}>
              <Text style={s.badgeEmoji}>{a.icon}</Text>
            </View>
            <Text style={[s.badgeLabel, a.unlocked && { color: colors.text }]}>{a.label}</Text>
            <Text style={s.badgeProgress}>{a.current}/{a.goal}</Text>
          </View>
        ))}
      </View>

      {!editing && (
        <>
          <SectionTitle>Alergias</SectionTitle>
          <View style={s.row}>
            {user.allergies.length === 0 && <Text style={s.empty}>Sin alergias registradas.</Text>}
            {user.allergies.map((a) => <Chip key={a} label={a} active />)}
          </View>
        </>
      )}

      <SectionTitle>Favoritos</SectionTitle>
      {!!recipesError && <Text style={s.empty}>{recipesError}</Text>}
      <View style={s.row}>
        {user.favorites.length === 0 && <Text style={s.empty}>Toca el corazón de una receta para guardarla aquí.</Text>}
        {user.favorites.map((f) => (
          <Pressable key={f} style={s.fav} onPress={() => navigation.navigate(ROUTES.RECIPE, { recipeId: f })}>
            <Text style={s.favText} numberOfLines={3}>
              {(recipeById.get(f) || getCachedRecipe(f) || getRecipe(f)).title}
            </Text>
          </Pressable>
        ))}
      </View>

      <SectionTitle>Historial</SectionTitle>
      {user.history.length === 0 && <Text style={s.empty}>Aún no has completado recetas.</Text>}
      {[...user.history].reverse().slice(0, 10).map((h, i) => (
        <Text key={`${h.recipeId}-${i}`} style={s.hist}>
          ✓ {h.title} · {new Date(h.date).toLocaleDateString()}
        </Text>
      ))}
      {!user.isGuest && (
        <>
          <SectionTitle>Datos de invitado</SectionTitle>
          <Text style={s.deleteHint}>
            Si usaste Cozzi sin cuenta en este dispositivo, puedes combinar aquí esos datos con tu cuenta.
          </Text>
          <Button
            title="Importar datos de invitado"
            variant="outline"
            onPress={() => navigation.navigate(ROUTES.GUEST_IMPORT)}
            style={{ marginBottom: 16 }}
          />
        </>
      )}
      <SectionTitle>Zona de peligro</SectionTitle>
      <Text style={s.deleteHint}>
        {user.isGuest
          ? 'Borra los datos de invitado guardados en este dispositivo.'
          : 'Elimina permanentemente tu cuenta y los datos asociados.'}
      </Text>
      <Button
        title={deleting ? 'Eliminando…' : user.isGuest ? 'Eliminar datos de invitado' : 'Eliminar mi cuenta'}
        onPress={removeAccount}
        disabled={deleting}
        style={s.deleteButton}
      />
      {!!profileError && !editing && <Text style={s.error}>{profileError}</Text>}
    </AppScreen>
  );
}

const s = StyleSheet.create({
  avatar: { alignSelf: 'center', width: 90, height: 90, borderRadius: 45, borderWidth: 2, borderColor: colors.primary, overflow: 'hidden', marginTop: 16 },
  avatarImage: { width: '100%', height: '100%', borderRadius: 45 },
  name: { textAlign: 'center', fontSize: 18, fontWeight: '800', color: colors.text, marginTop: 10 },
  level: { textAlign: 'center', color: colors.primary, fontSize: 12, fontWeight: '700', marginTop: 4, marginBottom: 8 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.placeholder, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.accent },
  hint: { textAlign: 'center', color: colors.textMuted, fontSize: 11, marginTop: 6 },
  editButton: { width: '100%', marginTop: 12 },
  editor: { marginTop: 16 },
  avatarOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  avatarOption: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  avatarOptionSelected: { borderWidth: 3, borderColor: colors.primary },
  avatarOptionImage: { width: '100%', height: '100%', borderRadius: 24 },
  error: { color: colors.primary, fontSize: 12, marginTop: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  allergyHint: { color: colors.textMuted, fontSize: 11, marginBottom: 8 },
  addAllergyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  allergyInput: { flex: 1, marginBottom: 8 },
  addAllergyButton: { borderWidth: 1, borderColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 8 },
  addAllergyText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  customAllergy: { borderWidth: 1, borderColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 8 },
  customAllergyText: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  badgeWrap: { width: 70, alignItems: 'center' },
  badge: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.placeholder, alignItems: 'center', justifyContent: 'center' },
  badgeOn: { backgroundColor: colors.accent },
  badgeEmoji: { fontSize: 25 },
  badgeLabel: { color: colors.textMuted, fontSize: 9, textAlign: 'center', marginTop: 4 },
  badgeProgress: { color: colors.textMuted, fontSize: 8, textAlign: 'center', marginTop: 2 },
  fav: { width: 76, height: 60, borderRadius: radius.md, backgroundColor: colors.placeholder, padding: 6, justifyContent: 'center' },
  favText: { color: colors.text, fontSize: 10, fontWeight: '600', textAlign: 'center' },
  empty: { color: colors.textMuted, fontSize: 12 },
  hist: { color: colors.text, fontSize: 12, marginBottom: 4 },
  deleteHint: { color: colors.textMuted, fontSize: 11, marginBottom: 8 },
  deleteButton: { backgroundColor: '#7A1518', marginBottom: 16 },
});
