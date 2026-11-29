import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import AppScreen from '../components/AppScreen';
import Button from '../components/Button';
import SectionTitle from '../components/SectionTitle';
import { useAuth } from '../context/AuthContext';
import { guestImportDismissedKey, getGuestImportSnapshot } from '../services/guestImport';
import { getJSON, setJSON } from '../services/storage';
import { ROUTES } from '../navigation/routes';
import { colors } from '../theme';

const COUNT_LABELS = [
  ['recipes', 'Recetas propias'],
  ['pantryItems', 'Ingredientes en despensa'],
  ['shoppingItems', 'Artículos de compras'],
  ['favorites', 'Favoritos'],
  ['history', 'Historial'],
  ['allergies', 'Alergias'],
  ['preferences', 'Preferencias personalizadas'],
  ['avatar', 'Avatar personalizado'],
];

const countImported = (counts = {}) => COUNT_LABELS
  .filter(([key]) => counts[key] > 0)
  .map(([key, label]) => `${label}: ${counts[key]}`)
  .join('\n');

export default function GuestImportScreen({ navigation }) {
  const { user, importGuestData } = useAuth();
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const loadSnapshot = async () => {
    setLoading(true);
    setError('');
    try {
      setSnapshot(await getGuestImportSnapshot());
    } catch (loadError) {
      setError(`No se pudieron leer los datos locales de invitado: ${loadError.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSnapshot();
  }, []);

  const leaveScreen = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace(ROUTES.HOME);
  };

  const postpone = async () => {
    if (snapshot?.sourceId && user?.id) {
      try {
        await setJSON(guestImportDismissedKey(user.id, snapshot.sourceId), true);
      } catch (dismissError) {
        setError(`No se pudo guardar la decisión para más tarde: ${dismissError.message}`);
        return;
      }
    }
    leaveScreen();
  };

  const importNow = async () => {
    if (!snapshot?.hasData || importing) return;
    setImporting(true);
    setError('');
    try {
      setResult(await importGuestData(snapshot));
    } catch (importError) {
      setError(`No se pudo importar la información. No se borraron los datos locales. ${importError.message}`);
    } finally {
      setImporting(false);
    }
  };

  return (
    <AppScreen>
      <Text style={styles.title}>Importa tus datos de invitado</Text>
      <Text style={styles.description}>
        Combina la información guardada en este dispositivo con tu cuenta. Los datos locales
        se conservan hasta que Supabase confirme la importación.
      </Text>

      {loading && <ActivityIndicator size="large" color={colors.primary} />}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

      {!loading && !error && !snapshot?.hasData && !result && (
        <Text style={styles.description}>No hay datos de invitado para importar en este dispositivo.</Text>
      )}

      {!loading && !result && snapshot?.hasData && (
        <>
          <SectionTitle>Se combinarán</SectionTitle>
          <View style={styles.summary}>
            {COUNT_LABELS.filter(([key]) => snapshot.counts[key] > 0).map(([key, label]) => (
              <Text key={key} style={styles.count}>
                {label}: {snapshot.counts[key]}
              </Text>
            ))}
          </View>
          <Text style={styles.note}>
            Se conservan el nombre y los datos existentes de tu cuenta. Las alergias se combinan;
            las preferencias y el avatar de invitado solo se aplican si tu cuenta aún usa los valores iniciales.
            Las sesiones y temporizadores no se transfieren.
          </Text>
        </>
      )}

      {!!result && (
        <View style={styles.summary}>
          <Text style={styles.successTitle}>
            {result.alreadyImported ? 'Estos datos ya se habían importado.' : 'Importación completada.'}
          </Text>
          {!!countImported(result.counts) && (
            <Text style={styles.count}>{countImported(result.counts)}</Text>
          )}
          {!!result.cleanupWarning && <Text style={styles.error}>{result.cleanupWarning}</Text>}
        </View>
      )}

      {!loading && (
        <View style={styles.actions}>
          {!!result || (!error && !snapshot?.hasData) ? (
            <Button title="Volver" onPress={leaveScreen} />
          ) : (
            <>
              {snapshot?.hasData && (
                <Button
                  title={importing ? 'Importando…' : 'Importar datos'}
                  onPress={importNow}
                  disabled={importing}
                  style={{ opacity: importing ? 0.6 : 1 }}
                />
              )}
              <Button
                title={snapshot?.hasData ? 'Ahora no' : 'Volver'}
                variant="outline"
                onPress={snapshot?.hasData ? postpone : leaveScreen}
                disabled={importing}
                style={styles.secondaryButton}
              />
            </>
          )}
          {!!error && !snapshot && (
            <Button title="Reintentar" variant="outline" onPress={() => { void loadSnapshot(); }} />
          )}
        </View>
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontSize: 22, fontWeight: '800', marginTop: 16 },
  description: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginTop: 10 },
  summary: { backgroundColor: colors.placeholder, borderRadius: 16, padding: 14, marginTop: 12, gap: 6 },
  count: { color: colors.text, fontSize: 14, lineHeight: 20 },
  note: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 12 },
  error: { color: colors.primary, fontSize: 13, lineHeight: 19, marginTop: 12 },
  successTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  actions: { gap: 8, marginTop: 20, marginBottom: 16 },
  secondaryButton: { marginTop: 2 },
});
