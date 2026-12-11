'use client';

import * as React from 'react';
import { useOrderNotificationStore } from '@/stores/order-notification-store';

const SOUND_ASSET_URL = '/sounds/new-order-notification.mp3';

let sharedAudioElement: HTMLAudioElement | null = null;
let sharedAudioContext: AudioContext | null = null;

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return null;
  }
  if (!sharedAudioElement) {
    sharedAudioElement = new Audio(SOUND_ASSET_URL);
    sharedAudioElement.preload = 'auto';
  }
  return sharedAudioElement;
}

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  if (!sharedAudioContext) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      sharedAudioContext = new AudioCtx();
    }
  }
  return sharedAudioContext;
}

function playFallbackChime(volume01: number): boolean {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) {
      return false;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const notes = [
      { freq: 698.46, delay: 0.0, dur: 0.35, gain: 0.22 },
      { freq: 880.0, delay: 0.11, dur: 0.4, gain: 0.26 },
      { freq: 1046.5, delay: 0.23, dur: 0.55, gain: 0.32 },
    ];

    const baseTime = ctx.currentTime + 0.01;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, baseTime + note.delay);
      const targetGain = Math.max(0.001, note.gain * volume01);
      gainNode.gain.setValueAtTime(0.001, baseTime + note.delay);
      gainNode.gain.linearRampToValueAtTime(targetGain, baseTime + note.delay + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0008, baseTime + note.delay + note.dur);
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(baseTime + note.delay);
      osc.stop(baseTime + note.delay + note.dur + 0.02);
    }
    return true;
  } catch {
    return false;
  }
}

export function useOrderNotificationSound() {
  const enabled = useOrderNotificationStore((s) => s.enabled);
  const volume = useOrderNotificationStore((s) => s.volume);
  const audioActivated = useOrderNotificationStore((s) => s.audioActivated);
  const autoplayBlocked = useOrderNotificationStore((s) => s.autoplayBlocked);
  const promptDismissed = useOrderNotificationStore((s) => s.promptDismissed);
  const hydratePreferences = useOrderNotificationStore((s) => s.hydratePreferences);
  const prefsHydrated = useOrderNotificationStore((s) => s.prefsHydrated);

  React.useEffect(() => {
    if (!prefsHydrated) {
      hydratePreferences();
    }
    const audio = getSharedAudio();
    if (audio && audio.readyState === 0) {
      try {
        audio.load();
      } catch {
        // Ignore preload error
      }
    }
  }, [prefsHydrated, hydratePreferences]);

  // Silently prime browser audio on the user's first interaction after a page reload
  React.useEffect(() => {
    if (typeof window === 'undefined' || !enabled) {
      return;
    }
    const primeAudioOnGesture = () => {
      const ctx = getSharedAudioContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
      if (useOrderNotificationStore.getState().autoplayBlocked) {
        useOrderNotificationStore.getState().setAutoplayBlocked(false);
      }
    };
    window.addEventListener('pointerdown', primeAudioOnGesture, { once: true, passive: true });
    window.addEventListener('keydown', primeAudioOnGesture, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', primeAudioOnGesture);
      window.removeEventListener('keydown', primeAudioOnGesture);
    };
  }, [enabled]);

  const playNotificationSound = React.useCallback(
    async (overrideVolume?: number): Promise<boolean> => {
      const state = useOrderNotificationStore.getState();
      if (!state.enabled && overrideVolume === undefined) {
        return false;
      }

      const effectiveVolPct = overrideVolume ?? state.volume;
      const volume01 = Math.min(1, Math.max(0, effectiveVolPct / 100));
      if (volume01 <= 0) {
        return false;
      }

      if (!state.audioActivated && state.autoplayBlocked && overrideVolume === undefined) {
        return false;
      }

      const audio = getSharedAudio();
      if (audio) {
        try {
          audio.pause();
          audio.currentTime = 0;
          audio.volume = volume01;
          await audio.play();
          useOrderNotificationStore.getState().setAutoplayBlocked(false);
          return true;
        } catch (err) {
          const domName = err instanceof DOMException ? err.name : '';
          if (domName === 'NotAllowedError') {
            useOrderNotificationStore.getState().setAutoplayBlocked(true);
            return false;
          }
          // Fall back to synthesized Web Audio chime if audio asset cannot be decoded
          const playedFallback = playFallbackChime(volume01);
          if (!playedFallback) {
            useOrderNotificationStore.getState().setAutoplayBlocked(true);
          }
          return playedFallback;
        }
      }

      return playFallbackChime(volume01);
    },
    []
  );

  const unlockAudio = React.useCallback(async (): Promise<boolean> => {
    try {
      const ctx = getSharedAudioContext();
      if (ctx && ctx.state === 'suspended') {
        await ctx.resume();
      }
    } catch {
      // Ignore AudioContext resume errors
    }

    const state = useOrderNotificationStore.getState();
    if (!state.enabled) {
      state.setEnabled(true);
    }

    const played = await playNotificationSound(Math.max(20, state.volume || 75));
    if (played) {
      useOrderNotificationStore.getState().markAudioActivated();
    }
    return played;
  }, [playNotificationSound]);

  const testSound = React.useCallback(
    async (customVolume?: number): Promise<boolean> => {
      try {
        const ctx = getSharedAudioContext();
        if (ctx && ctx.state === 'suspended') {
          await ctx.resume();
        }
      } catch {
        // Ignore AudioContext resume errors
      }
      const vol = customVolume ?? useOrderNotificationStore.getState().volume;
      const played = await playNotificationSound(vol > 0 ? vol : 65);
      if (played) {
        useOrderNotificationStore.getState().markAudioActivated();
      }
      return played;
    },
    [playNotificationSound]
  );

  return {
    enabled,
    volume,
    audioActivated,
    autoplayBlocked,
    promptDismissed,
    playNotificationSound,
    unlockAudio,
    testSound,
  };
}
