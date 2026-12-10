import { useEffect } from 'react';

// Garde l'écran allumé tant que `enabled` est vrai (séance en cours). Le
// navigateur relâche le verrou quand la page passe en arrière-plan : on le
// redemande à son retour. Si l'appareil ou le navigateur le refuse, rien ne
// change (l'écran se met en veille comme d'habitude).
export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    async function acquire() {
      if (document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (cancelled) void lock.release();
        else sentinel = lock;
      } catch {
        // Refusé (économie d'énergie, cadre sans autorisation...) : on ignore.
      }
    }

    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      if (sentinel && !sentinel.released) void sentinel.release();
    };
  }, [enabled]);
}
