import { useEffect, useRef } from 'react';

/**
 * Bandeau « … · Annuler » affiché quelques secondes après une suppression,
 * au-dessus des onglets. `offsetRem` le remonte quand le minuteur de repos
 * occupe déjà cette place.
 */
export function UndoToast({
  message,
  onUndo,
  onClose,
  durationMs = 6000,
  offsetRem = 0,
}: {
  message: string;
  onUndo: () => void;
  onClose: () => void;
  durationMs?: number;
  offsetRem?: number;
}) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const timer = window.setTimeout(() => closeRef.current(), durationMs);
    return () => window.clearTimeout(timer);
  }, [message, durationMs]);

  return (
    <div
      role="status"
      className="fixed inset-x-0 z-30 px-3"
      style={{ bottom: `calc(env(safe-area-inset-bottom) + var(--nav-offset, 4.85rem) + ${offsetRem}rem)` }}
    >
      <div className="max-w-xl mx-auto flex items-center gap-2 rounded-xl bg-ash-800 text-white pl-3 pr-1.5 py-1.5 shadow-lg">
        <span className="flex-1 text-sm">{message}</span>
        <button
          type="button"
          className="h-10 px-3 rounded-lg font-semibold text-ember-300 active:bg-white/10"
          onClick={() => {
            onUndo();
            onClose();
          }}
        >
          Annuler
        </button>
        <button
          type="button"
          aria-label="Fermer"
          className="h-10 w-10 rounded-lg active:bg-white/10"
          onClick={onClose}
        >
          ✕
        </button>
      </div>
    </div>
  );
}
