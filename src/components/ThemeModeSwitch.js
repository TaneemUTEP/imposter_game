import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import { Pressable, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

/** Sun-and-moon theme selector for the header and appearance settings. */
export function ThemeModeSwitch({ compact = false, style }) {
  const { mode, toggleTheme } = useTheme();
  const size = compact ? 22 : 40;
  const thumbSize = compact ? 34 : 68;

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Color theme"
      style={[{
        width: compact ? 108 : 200,
        height: compact ? 44 : 80,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: mode === 'dark' ? '#202020' : '#E7E7E7',
        borderWidth: 2,
        borderColor: mode === 'dark' ? '#454545' : '#D0D0D0',
        borderRadius: 48,
        padding: 3,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: mode === 'dark' ? 0.4 : 0.16,
        shadowRadius: 3,
        elevation: 2,
      }, style]}
    >
      <ThemeOption
        label="Light"
        selected={mode === 'light'}
        thumbSize={thumbSize}
        gradient={['#FFD27D', '#F2A21A']}
        onPress={() => { if (mode !== 'light') toggleTheme(); }}
      >
        <SunIcon size={size} color={mode === 'light' ? '#FFFFFF' : '#858585'} />
      </ThemeOption>
      <ThemeOption
        label="Dark"
        selected={mode === 'dark'}
        thumbSize={thumbSize}
        gradient={['#777777', '#414141']}
        onPress={() => { if (mode !== 'dark') toggleTheme(); }}
      >
        <MoonIcon size={size} color={mode === 'dark' ? '#FFFFFF' : '#858585'} />
      </ThemeOption>
    </View>
  );
}

function ThemeOption({ label, selected, thumbSize, gradient, onPress, children }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${label} theme`}
      accessibilityState={{ selected }}
      aria-checked={selected}
      onPress={onPress}
      style={{ flex: 1, minWidth: 0, height: '100%', alignItems: 'center', justifyContent: 'center' }}
    >
      {selected ? (
        <LinearGradient
          colors={gradient}
          start={{ x: 0.15, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={{ width: thumbSize, height: thumbSize, borderRadius: thumbSize / 2, alignItems: 'center', justifyContent: 'center' }}
        >
          {children}
        </LinearGradient>
      ) : (
        <View style={{ width: thumbSize, height: thumbSize, borderRadius: thumbSize / 2, alignItems: 'center', justifyContent: 'center' }}>
          {children}
        </View>
      )}
    </Pressable>
  );
}

function SunIcon({ size, color }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="4.3" stroke={color} strokeWidth="1.5" />
      <Path
        d="M12 1.8v2.4m0 15.6v2.4M1.8 12h2.4m15.6 0h2.4M4.78 4.78l1.7 1.7m11.04 11.04 1.7 1.7m0-14.44-1.7 1.7M6.48 17.52l-1.7 1.7"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </Svg>
  );
}

function MoonIcon({ size, color }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20.3 14.2A8.7 8.7 0 0 1 9.8 3.7 8.9 8.9 0 1 0 20.3 14.2Z"
        stroke={color}
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
