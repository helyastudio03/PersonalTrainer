// Minuteur de repos entre deux séries : la durée choisie est retenue sur
// l'appareil (réglage personnel, non synchronisé).

export const REST_SECONDS_KEY = 'personal-trainer-rest-seconds';
export const DEFAULT_REST_SECONDS = 120;
export const MIN_REST_SECONDS = 15;
export const MAX_REST_SECONDS = 600;

export function clampRestSeconds(seconds: number): number {
  return Math.min(MAX_REST_SECONDS, Math.max(MIN_REST_SECONDS, Math.round(seconds)));
}

export function loadRestSeconds(storage: Storage = localStorage): number {
  try {
    const value = Number(storage.getItem(REST_SECONDS_KEY));
    return Number.isFinite(value) && value > 0 ? clampRestSeconds(value) : DEFAULT_REST_SECONDS;
  } catch {
    return DEFAULT_REST_SECONDS;
  }
}

export function saveRestSeconds(seconds: number, storage: Storage = localStorage): void {
  try {
    storage.setItem(REST_SECONDS_KEY, String(clampRestSeconds(seconds)));
  } catch {
    // Réglage non retenu : la durée reste valable pour cette séance.
  }
}

/** Temps restant arrondi à la seconde supérieure : 90 500 ms → "1:31". */
export function formatRest(remainingMs: number): string {
  const total = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
