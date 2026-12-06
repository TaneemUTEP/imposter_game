import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

/** Two-way theme control shared by the wide app header and Settings screen. */
export function ThemeModeSwitch({ compact = false, style }) {
  const { mode, palette, toggleTheme } = useTheme();
  const selectMode = nextMode => {
    if (mode !== nextMode) toggleTheme();
  };

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Color theme"
      style={[{
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: palette.card,
        borderWidth: 1,
        borderColor: palette.line,
        borderRadius: 12,
        padding: 3,
        gap: 2,
      }, style]}
    >
      <ThemeOption
        label="Light"
        icon="☼"
        selected={mode === 'light'}
        compact={compact}
        palette={palette}
        onPress={() => selectMode('light')}
      />
      <ThemeOption
        label="Dark"
        icon="☾"
        selected={mode === 'dark'}
        compact={compact}
        palette={palette}
        onPress={() => selectMode('dark')}
      />
    </View>
  );
}

function ThemeOption({ label, icon, selected, compact, palette, onPress }) {
  return (
    <TouchableOpacity
      accessibilityRole="radio"
      accessibilityLabel={`${label} theme`}
      accessibilityState={{ selected }}
      aria-checked={selected}
      onPress={onPress}
      style={{
        minHeight: 36,
        minWidth: compact ? 42 : 66,
        paddingHorizontal: compact ? 7 : 10,
        borderRadius: 9,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        backgroundColor: selected ? palette.highlight : 'transparent',
      }}
    >
      <Text style={{ color: palette.ink, fontSize: 15, lineHeight: 18 }}>{icon}</Text>
      {!compact ? <Text style={{ color: palette.ink, fontSize: 12, fontWeight: '800' }}>{label}</Text> : null}
    </TouchableOpacity>
  );
}
