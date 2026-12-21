import { useEffect, useState } from 'react';
import { resolveAmbienceMode, victoryExpiresAt } from '../utils/dynamicAmbience';

export default function useAutomaticAmbience(state, characters) {
  const [, refresh] = useState(0);
  const expires = victoryExpiresAt(state);
  useEffect(() => {
    if (!expires) return;
    const delay = expires - Date.now();
    if (delay < -1000 || delay > 300000) return;
    const timer = setTimeout(() => refresh(n => n + 1), Math.max(0, delay) + 10);
    return () => clearTimeout(timer);
  }, [expires]);
  return resolveAmbienceMode(state, { characters });
}
