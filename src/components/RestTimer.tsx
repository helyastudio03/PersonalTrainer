import { useEffect, useRef, useState } from 'react';
import { formatRest } from '../lib/restTimer';
import { playRestAlarm } from '../lib/restAlarm';

/**
 * Barre du minuteur de repos, au-dessus des onglets. Quand le temps est
 * écoulé : son, vibration (si l'appareil le permet) et barre verte, qui se
 * referme seule après quelques secondes.
 */
export function RestTimer({
  endsAt,
  onAdjust,
  onDismiss,
}: {
  endsAt: number;
  onAdjust: (seconds: number) => void;
  onDismiss: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const remaining = endsAt - now;
  const finished = remaining <= 0;
  const alarmedFor = useRef<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!finished) return;
    if (alarmedFor.current !== endsAt) {
      alarmedFor.current = endsAt;
      // Pas d'alarme pour un repos terminé depuis longtemps (page rouverte plus tard).
      if (Date.now() - endsAt < 5000) playRestAlarm();
    }
    const close = window.setTimeout(() => dismissRef.current(), 8000);
    return () => window.clearTimeout(close);
  }, [finished, endsAt]);

  const buttonClass = 'h-10 min-w-12 px-2 rounded-lg text-sm font-semibold whitespace-nowrap active:opacity-70';

  return (
    <div
      role="timer"
      aria-live={finished ? 'assertive' : 'off'}
      className="fixed inset-x-0 z-30 px-3"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + var(--nav-offset, 4.85rem))' }}
    >
      <div
        className={`max-w-xl mx-auto flex items-center gap-2 rounded-xl px-3 py-1.5 shadow-lg border ${
          finished ? 'bg-green-600 border-green-700 text-white' : 'bg-ash-800 border-ash-900 text-white'
        }`}
      >
        {finished ? (
          <span className="flex-1 font-semibold">Repos terminé — c'est reparti !</span>
        ) : (
          <>
            <span className="hidden min-[360px]:inline text-sm text-ash-300">Repos</span>
            <span className="flex-1 text-2xl font-bold tabular-nums">{formatRest(remaining)}</span>
            <button type="button" className={`${buttonClass} bg-white/15`} onClick={() => onAdjust(-15)}>
              −15 s
            </button>
            <button type="button" className={`${buttonClass} bg-white/15`} onClick={() => onAdjust(15)}>
              +15 s
            </button>
          </>
        )}
        <button
          type="button"
          aria-label={finished ? 'Fermer' : 'Arrêter le repos'}
          className={`${buttonClass} min-w-10 bg-white/15`}
          onClick={onDismiss}
        >
          ✕
        </button>
      </div>
    </div>
  );
}
