import React, { useCallback, useEffect, useState } from 'react';
import { Text, View, Pressable, StyleSheet } from 'react-native';
import AppScreen from '../components/AppScreen';
import CheckRow from '../components/CheckRow';
import Button from '../components/Button';
import SectionTitle from '../components/SectionTitle';
import { useAuth } from '../context/AuthContext';
import { clearShoppingList, deleteShoppingItem, getShoppingList, toggleShoppingItem } from '../services/remoteStorage';
import { colors } from '../theme';

export default function ShoppingListScreen() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    setItems(await getShoppingList(user.id));
    setError('');
  }, [user.id]);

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
        {items.length > 0 && <Text style={s.clear} onPress={clear}>Vaciar</Text>}
      </View>
      {sections.map((section) => (
        <View key={section.category}>
          <SectionTitle>{section.category}</SectionTitle>
          {section.items.map((item) => (
            <View key={item.id} style={s.itemRow}>
              <CheckRow
                label={item.label}
                checked={item.done}
                onPress={() => toggle(item.id, !item.done)}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Eliminar ${item.label} de la lista`}
                onPress={() => remove(item.id)}
                hitSlop={8}
                style={s.remove}
              >
                <Text style={s.removeText}>×</Text>
              </Pressable>
            </View>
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
  remove: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center' },
  removeText: { color: colors.primary, fontSize: 22, fontWeight: '600' },
  clear: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  empty: { color: colors.textMuted, fontSize: 13, marginTop: 8 },
  error: { color: colors.primary, fontSize: 12, marginTop: 8 },
});
