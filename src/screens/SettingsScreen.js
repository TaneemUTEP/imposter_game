import React from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { ThemeModeSwitch } from '../components/ThemeModeSwitch';
import { useExperience } from '../theme/ExperienceContext';
import { useTheme } from '../theme/ThemeContext';

/** App appearance and feedback preferences, kept separate from player identity. */
export function SettingsScreen({ onClose }) {
  const { palette } = useTheme();
  const { settings, setPreference, playConfirmSound } = useExperience();
  const styles = createStyles(palette);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to game" onPress={onClose} style={styles.backButton}>
          <Text style={styles.back}>‹</Text>
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.title}>Settings</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Appearance</Text>
        <Text style={styles.help}>Choose the look that feels right for your game nights.</Text>
        <View style={styles.themeRow}>
          <Text style={styles.label}>Color theme</Text>
          <ThemeModeSwitch />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Game experience</Text>
        <Text style={styles.help}>Choose the feedback and motion that feels right for you.</Text>
        <PreferenceSwitch label="Sound effects" value={settings.soundEnabled} onChange={value => setPreference('soundEnabled', value)} palette={palette} styles={styles} />
        {settings.soundEnabled ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Preview sound effect" onPress={playConfirmSound} style={styles.previewButton}>
            <Text style={styles.previewText}>Preview sound</Text>
          </TouchableOpacity>
        ) : null}
        <PreferenceSwitch label="Haptic feedback" value={settings.hapticsEnabled} onChange={value => setPreference('hapticsEnabled', value)} palette={palette} styles={styles} />
        <PreferenceSwitch label="Reduce motion" value={settings.reduceMotion} onChange={value => setPreference('reduceMotion', value)} palette={palette} styles={styles} />
      </View>
    </ScrollView>
  );
}

function PreferenceSwitch({ label, value, onChange, palette, styles }) {
  return (
    <View style={styles.preferenceRow}>
      <Text style={styles.label}>{label}</Text>
      <Switch
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{ checked: value }}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: palette.line, true: palette.mint }}
      />
    </View>
  );
}

function createStyles(palette) {
  return StyleSheet.create({
    page: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 22, paddingBottom: 48 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
    backButton: { minWidth: 44, minHeight: 44, justifyContent: 'center' },
    back: { color: palette.muted, fontSize: 32, lineHeight: 36 },
    title: { color: palette.ink, fontSize: 26, fontWeight: '900' },
    card: { backgroundColor: palette.card, borderColor: palette.line, borderWidth: 1, borderRadius: 18, padding: 18, marginBottom: 14 },
    cardTitle: { color: palette.ink, fontSize: 18, fontWeight: '900' },
    help: { color: palette.muted, fontSize: 13, lineHeight: 19, marginTop: 5, marginBottom: 10 },
    themeRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: palette.line, gap: 10 },
    preferenceRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: palette.line, gap: 12 },
    label: { color: palette.ink, fontWeight: '700', flex: 1 },
    previewButton: { minHeight: 44, justifyContent: 'center' },
    previewText: { color: palette.coral, fontWeight: '800' },
  });
}
