import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useAudioPlayer } from 'expo-audio';

const ExperienceContext = createContext(null);
const SETTINGS_KEY = 'imposter.experience-settings';
const DEFAULT_SETTINGS = { soundEnabled: false, hapticsEnabled: true, reduceMotion: false };

/** Persist optional sound, haptics, and reduced-motion preferences on this device. */
export function ExperienceProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const player = useAudioPlayer(require('../../assets/sounds/confirm.wav'));

  // Merge stored values over defaults so newly added preferences remain safe.
  useEffect(() => {
    AsyncStorage.getItem(SETTINGS_KEY).then(value => {
      if (!value) return;
      const saved = JSON.parse(value);
      setSettings(current => ({ ...current, ...saved }));
    }).catch(() => {});
  }, []);

  // Persist the whole preference object so toggles update atomically per device.
  const setPreference = useCallback((key, value) => {
    setSettings(current => {
      const next = { ...current, [key]: Boolean(value) };
      AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  /** Play a light selection haptic when the player has enabled haptics. */
  const tap = useCallback(() => {
    if (settings.hapticsEnabled) Haptics.selectionAsync().catch(() => {});
  }, [settings.hapticsEnabled]);

  const playConfirmSound = useCallback(async () => {
    if (!settings.soundEnabled) return;
    try {
      await player.seekTo(0);
      player.play();
    } catch {
      // A sound failure should never block the game.
    }
  }, [player, settings.soundEnabled]);

  /** Pair result feedback with an optional sound without blocking game state. */
  const success = useCallback(() => {
    if (settings.hapticsEnabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    playConfirmSound();
  }, [playConfirmSound, settings.hapticsEnabled]);

  const value = useMemo(() => ({ settings, setPreference, tap, success, playConfirmSound }), [settings, setPreference, tap, success, playConfirmSound]);
  return <ExperienceContext.Provider value={value}>{children}</ExperienceContext.Provider>;
}

export function useExperience() {
  const experience = useContext(ExperienceContext);
  if (!experience) throw new Error('useExperience must be used inside ExperienceProvider');
  return experience;
}
