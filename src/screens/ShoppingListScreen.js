import React, { useCallback, useEffect, useState } from 'react';
import { Text, TextInput, View, StyleSheet } from 'react-native';
import AppScreen from '../components/AppScreen';
import AnimatedListItem from '../components/AnimatedListItem';
import AnimatedPressable from '../components/AnimatedPressable';
import CheckRow from '../components/CheckRow';
import Button from '../components/Button';
import SectionTitle from '../components/SectionTitle';
import { useAuth } from '../context/AuthContext';
import {
  clearShoppingList,
  deleteShoppingItem,
  getShoppingList,
  toggleShoppingItem,
  updateShoppingItem,
} from '../services/remoteStorage';
import { colors } from '../theme';
import { animateListLayout } from '../utils/animations';
import { useReducedMotionPreference } from '../context/ReducedMotionContext';

export default function ShoppingListScreen() {
  const { user } = useAuth();
  const reduceMotion = useReducedMotionPreference();
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingLabel, setEditingLabel] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const reload = useCallback(async () => {
    const updatedItems = await getShoppingList(user.id);
    animateListLayout(reduceMotion);
    setItems(updatedItems);
    setError('');
  }, [user.id, reduceMotion]);

  useEffect(() => {
    let active = true;
    reload().catch((e) => { if (active) setError(`No se pudo cargar la lista: ${e.message}`); });
    return () => { active = false; };
  }, [reload]);

  const toggle = async (id, done) => {
    try {
      await toggleShoppingItem(id, user.id, done);
      await reload();
    } catch (e) {
      setError(`No se pudo actualizar el ingrediente: ${e.message}`);
    }
  };

  const remove = async (id) => {
    try {
      await deleteShoppingItem(id, user.id);
      await reload();
    } catch (e) {
      setError(`No se pudo eliminar el ingrediente: ${e.message}`);
    }
  };

  const beginEdit = (item) => {
    setEditingId(item.id);
    setEditingLabel(item.label);
    setError('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingLabel('');
  };

  const saveEdit = async (id) => {
    if (savingEdit) return;
    setSavingEdit(true);
    setError('');
    try {
      await updateShoppingItem(id, user.id, editingLabel);
      cancelEdit();
      await reload();
    } catch (editError) {
      setError(`No se pudo editar el ingrediente: ${editError.message}`);
    } finally {
      setSavingEdit(false);
    }
  };

  const clear = async () => {
    try {
      await clearShoppingList(user.id);
      await reload();
    } catch (e) {
      setError(`No se pudo vaciar la lista: ${e.message}`);
    }
  };

  const sections = [...new Set(items.map((item) => item.category))].map((category) => ({
    category,
    items: items.filter((item) => item.category === category),
  }));

  return (
    <AppScreen menu>
      <View style={s.heading}>
        <SectionTitle>Lista de compras</SectionTitle>
        {items.length > 0 && (
          <AnimatedPressable accessibilityRole="button" onPress={clear}>
            <Text style={s.clear}>Vaciar</Text>
          </AnimatedPressable>
        )}
      </View>
      {sections.map((section) => (
        <View key={section.category}>
          <SectionTitle>{section.category}</SectionTitle>
          {section.items.map((item) => (
            <AnimatedListItem key={item.id} style={s.itemRow}>
              {editingId === item.id ? (
                <View style={s.editRow}>
                  <TextInput
                    value={editingLabel}
                    onChangeText={setEditingLabel}
                    onSubmitEditing={() => saveEdit(item.id)}
                    placeholder="Nombre del ingrediente"
                    placeholderTextColor={colors.textMuted}
                    style={s.editInput}
                    editable={!savingEdit}
                    autoFocus
                  />
                  <AnimatedPressable
                    accessibilityRole="button"
                    accessibilityLabel={`Guardar ${item.label}`}
                    onPress={() => saveEdit(item.id)}
                    disabled={savingEdit}
                    style={s.editAction}
                  >
                    <Text style={s.editActionText}>Guardar</Text>
                  </AnimatedPressable>
                  <AnimatedPressable
                    accessibilityRole="button"
                    accessibilityLabel={`Cancelar edición de ${item.label}`}
                    onPress={cancelEdit}
                    disabled={savingEdit}
                    style={s.cancelAction}
                  >
                    <Text style={s.cancelActionText}>×</Text>
                  </AnimatedPressable>
                </View>
              ) : (
                <View style={s.itemContent}>
                  <CheckRow
                    label={item.label}
                    checked={item.done}
                    onPress={() => toggle(item.id, !item.done)}
                  />
                  <AnimatedPressable
                    accessibilityRole="button"
                    accessibilityLabel={`Editar ${item.label}`}
                    onPress={() => beginEdit(item)}
                    hitSlop={8}
                    style={s.editButton}
                  >
                    <Text style={s.editButtonText}>Editar</Text>
                  </AnimatedPressable>
                </View>
              )}
              <AnimatedPressable
                accessibilityRole="button"
                accessibilityLabel={`Eliminar ${item.label} de la lista`}
                onPress={() => remove(item.id)}
                hitSlop={8}
                style={s.remove}
                disabled={editingId === item.id}
              >
                <Text style={s.removeText}>×</Text>
              </AnimatedPressable>
            </AnimatedListItem>
          ))}
        </View>
      ))}
      {items.length === 0 && <Text style={s.empty}>Tu lista está vacía. Agrega ingredientes desde el detalle de una receta.</Text>}
      {!!error && <Text style={s.error}>{error}</Text>}
      {items.length > 0 && (
        <Button title="Vaciar lista" variant="outline" onPress={clear} style={{ marginTop: 16 }} />
      )}
    </AppScreen>
  );
}

const s = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  itemRow: { flexDirection: 'row', alignItems: 'center' },
  itemContent: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  editButton: { paddingHorizontal: 8, height: 36, justifyContent: 'center' },
  editButtonText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  editRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  editInput: { flex: 1, height: 40, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 10, color: colors.text, backgroundColor: colors.surface },
  editAction: { height: 36, justifyContent: 'center', paddingHorizontal: 8 },
  editActionText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  cancelAction: { width: 28, height: 36, alignItems: 'center', justifyContent: 'center' },
  cancelActionText: { color: colors.textMuted, fontSize: 20 },
  remove: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center' },
  removeText: { color: colors.primary, fontSize: 22, fontWeight: '600' },
  clear: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  empty: { color: colors.textMuted, fontSize: 13, marginTop: 8 },
  error: { color: colors.primary, fontSize: 12, marginTop: 8 },
});
