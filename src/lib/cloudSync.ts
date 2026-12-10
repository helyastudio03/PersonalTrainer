// Synchronisation des données avec le stockage en ligne de l'artefact
// (claude.ai), pour les retrouver d'un appareil à l'autre.
//
// Logique pure (sans accès réseau), testée à part : le hook useCloudSync
// s'occupe des abonnements et des écritures.
//
// Modèle en ligne, privé à chaque personne (data/users/<id>/...) :
//   tracker                      réglages (programme actif, groupes choisis)
//   tracker/programs/<id>        un document par programme
//   tracker/sessions/<id>        un document par séance
// Un document par élément : une modification n'écrit que ce qui a changé, et
// deux appareils qui modifient des séances différentes ne s'écrasent pas.

import type { AppData, MuscleGroup, Program, StrengthSession } from '../types';

export interface CloudSettings {
  activeProgramId?: string;
  exerciseMuscleGroups: Record<string, MuscleGroup>;
}

/** État en ligne tel que lu (réglages null : document jamais écrit). */
export interface CloudState {
  settings: CloudSettings | null;
  programs: Map<string, Program>;
  sessions: Map<string, StrengthSession>;
}

export type CloudCollection = 'programs' | 'sessions';

export type CloudOp =
  | { kind: 'set'; collection: CloudCollection; id: string; body: Record<string, unknown> }
  | { kind: 'delete'; collection: CloudCollection; id: string }
  | { kind: 'settings'; body: Record<string, unknown> };

/** Copie JSON pure (supprime les champs undefined, refusés par le stockage). */
export function toJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Les identifiants servent de nom de document : lettres, chiffres et _ - . ~ : @ + seulement. */
export function isValidDocId(id: string): boolean {
  return /^[A-Za-z0-9_.~:@+-]{1,200}$/.test(id) && id !== '.' && id !== '..';
}

export function settingsOf(data: AppData): CloudSettings {
  return toJson({ activeProgramId: data.activeProgramId, exerciseMuscleGroups: data.exerciseMuscleGroups ?? {} });
}

export function isCloudEmpty(cloud: CloudState): boolean {
  return cloud.settings === null && cloud.programs.size === 0 && cloud.sessions.size === 0;
}

/**
 * Liste à jour d'après l'état en ligne, en gardant l'ordre local des éléments
 * déjà connus ; les nouveaux s'ajoutent à la fin (séances triées par date).
 */
function reconcile<T extends { id: string }>(local: T[], remote: Map<string, T>, sortNew: (a: T, b: T) => number): T[] {
  const kept = local.filter((item) => remote.has(item.id)).map((item) => {
    const r = remote.get(item.id)!;
    return same(r, item) ? item : r;
  });
  const known = new Set(local.map((item) => item.id));
  const added = [...remote.values()].filter((item) => !known.has(item.id)).sort(sortNew);
  return [...kept, ...added];
}

const byDate = (a: StrengthSession, b: StrengthSession) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
const byCreation = (a: Program, b: Program) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id);

/** Applique l'état en ligne (qui fait foi) aux données locales. */
export function applyCloud(local: AppData, cloud: CloudState): AppData {
  const settings = cloud.settings ?? settingsOf(local);
  const next: AppData = {
    programs: reconcile(local.programs, cloud.programs, byCreation),
    strengthSessions: reconcile(local.strengthSessions, cloud.sessions, byDate),
    activeProgramId: settings.activeProgramId,
    exerciseMuscleGroups: settings.exerciseMuscleGroups ?? {},
  };
  const unchanged =
    next.activeProgramId === local.activeProgramId &&
    same(next.exerciseMuscleGroups, local.exerciseMuscleGroups ?? {}) &&
    next.programs.length === local.programs.length &&
    next.programs.every((p, i) => p === local.programs[i]) &&
    next.strengthSessions.length === local.strengthSessions.length &&
    next.strengthSessions.every((s, i) => s === local.strengthSessions[i]);
  return unchanged ? local : next;
}

/**
 * Première synchronisation d'un appareil : réunit ses données locales et
 * celles en ligne, sans rien perdre. Pour un même élément, la version en
 * ligne l'emporte ; pour les réglages, la valeur en ligne quand elle existe.
 */
export function mergeFirstSync(local: AppData, cloud: CloudState): AppData {
  const localSettings = settingsOf(local);
  const withLocalOnly: CloudState = {
    // Réglages : la valeur en ligne si elle existe, sinon celle de l'appareil
    // (un appareil vide connecté en premier ne doit pas effacer le programme actif).
    settings: cloud.settings
      ? {
          activeProgramId: cloud.settings.activeProgramId ?? localSettings.activeProgramId,
          exerciseMuscleGroups: { ...localSettings.exerciseMuscleGroups, ...cloud.settings.exerciseMuscleGroups },
        }
      : null,
    programs: new Map([...local.programs.map((p) => [p.id, p] as const), ...cloud.programs]),
    sessions: new Map([...local.strengthSessions.map((s) => [s.id, s] as const), ...cloud.sessions]),
  };
  return applyCloud(local, withLocalOnly);
}

/** Écritures nécessaires pour passer de `prev` (déjà en ligne) à `next`. */
export function diffForCloud(prev: AppData | null, next: AppData): CloudOp[] {
  const ops: CloudOp[] = [];
  const settings = settingsOf(next);
  if (!prev || !same(settingsOf(prev), settings)) {
    ops.push({ kind: 'settings', body: settings as unknown as Record<string, unknown> });
  }
  const lists: [CloudCollection, { id: string }[], { id: string }[]][] = [
    ['programs', prev?.programs ?? [], next.programs],
    ['sessions', prev?.strengthSessions ?? [], next.strengthSessions],
  ];
  for (const [collection, before, after] of lists) {
    const old = new Map(before.map((item) => [item.id, item]));
    for (const item of after) {
      if (!isValidDocId(item.id)) continue;
      const previous = old.get(item.id);
      if (previous !== item && !same(previous, item)) {
        ops.push({ kind: 'set', collection, id: item.id, body: toJson(item) as Record<string, unknown> });
      }
      old.delete(item.id);
    }
    for (const id of old.keys()) if (isValidDocId(id)) ops.push({ kind: 'delete', collection, id });
  }
  return ops;
}

/** Données décrites par l'état en ligne seul (référence de ce qui y est déjà). */
export function cloudAsData(cloud: CloudState, order: AppData): AppData {
  return applyCloud(order, cloud);
}
