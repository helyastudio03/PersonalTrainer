import type { AppData } from '../types';
import { emptyAppData } from '../types';

export const STORAGE_KEY = 'personal-trainer-data-v1';
/** Copie des données illisibles, gardée pour ne pas les écraser (récupération à la main). */
export const CORRUPT_BACKUP_KEY = `${STORAGE_KEY}-illisible`;

/**
 * Valide et complète un objet de données (lu dans le stockage ou importé).
 * Renvoie null si ce n'est pas un export de l'application.
 */
export function parseAppData(value: unknown): AppData | null {
  if (!value || typeof value !== 'object') return null;
  const obj = value as Record<string, unknown>;
  if (obj.programs !== undefined && !Array.isArray(obj.programs)) return null;
  if (obj.strengthSessions !== undefined && !Array.isArray(obj.strengthSessions)) return null;
  const groups = obj.exerciseMuscleGroups;
  return {
    programs: (obj.programs as AppData['programs']) ?? [],
    strengthSessions: (obj.strengthSessions as AppData['strengthSessions']) ?? [],
    activeProgramId: typeof obj.activeProgramId === 'string' ? obj.activeProgramId : undefined,
    exerciseMuscleGroups:
      groups && typeof groups === 'object' && !Array.isArray(groups)
        ? (groups as AppData['exerciseMuscleGroups'])
        : {},
  };
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // accès refusé (navigateur en mode restreint)
  }
}

export function loadData(): AppData {
  const store = storage();
  let raw: string | null = null;
  try {
    raw = store?.getItem(STORAGE_KEY) ?? null;
  } catch {
    raw = null;
  }
  if (!raw) return structuredClone(emptyAppData);

  let parsed: AppData | null = null;
  try {
    parsed = parseAppData(JSON.parse(raw));
  } catch {
    parsed = null;
  }
  if (parsed) return parsed;

  // Données présentes mais illisibles : on les met de côté avant que la
  // prochaine sauvegarde ne les remplace par des données vides.
  try {
    store?.setItem(CORRUPT_BACKUP_KEY, raw);
  } catch {
    // tant pis : rien de plus à faire sans stockage
  }
  return structuredClone(emptyAppData);
}

/** Enregistre les données ; renvoie false si le navigateur a refusé (stockage plein ou bloqué). */
export function saveData(data: AppData): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
