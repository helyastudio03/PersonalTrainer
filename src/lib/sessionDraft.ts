import { v4 as uuid } from 'uuid';
import type { ProgramExerciseTarget, StrengthExerciseEntry } from '../types';
import { todayLocal } from './dates';

// Séance en cours de saisie. Elle est gardée dans le navigateur à chaque
// modification pour ne rien perdre si la page se recharge (verrouillage du
// téléphone, appel, onglet fermé...). Elle n'est pas synchronisée en ligne.
export const DRAFT_KEY = 'personal-trainer-draft-v1';

export interface SessionDraft {
  date: string;
  name: string;
  notes: string;
  programId: string;
  exercises: StrengthExerciseEntry[];
  // Séries cochées « faites » : simple aide à la saisie, non enregistrée.
  doneSetIds: string[];
  // Exercice déplié (un seul à la fois).
  activeExerciseId?: string;
}

export function emptyExercise(): StrengthExerciseEntry {
  return { id: uuid(), exerciseName: '', sets: [] };
}

export function exerciseFromTarget(target: ProgramExerciseTarget): StrengthExerciseEntry {
  return {
    id: uuid(),
    exerciseName: target.exerciseName,
    sets: Array.from({ length: Math.max(target.targetSets, 1) }, () => ({
      id: uuid(),
      reps: 0,
      weightKg: 0,
    })),
  };
}

export function newDraft(partial: Partial<SessionDraft> = {}): SessionDraft {
  return {
    date: todayLocal(),
    name: '',
    notes: '',
    programId: '',
    exercises: [emptyExercise()],
    doneSetIds: [],
    ...partial,
  };
}

export function hasEnteredValues(draft: SessionDraft): boolean {
  return draft.exercises.some((e) => e.sets.some((s) => s.reps !== 0 || s.weightKg !== 0));
}

export function activeExerciseOf(draft: SessionDraft): StrengthExerciseEntry | undefined {
  return draft.exercises.find((e) => e.id === draft.activeExerciseId) ?? draft.exercises[0];
}

// Prochaine série à faire d'un exercice (la première non cochée).
export function currentSetId(exercise: StrengthExerciseEntry, doneSetIds: string[]): string | undefined {
  return exercise.sets.find((s) => !doneSetIds.includes(s.id))?.id;
}

function hasRemainingSets(exercise: StrengthExerciseEntry, doneSetIds: string[]): boolean {
  return currentSetId(exercise, doneSetIds) !== undefined;
}

// Exercice suivant qui a encore des séries à faire (d'abord après l'exercice
// courant, puis en reprenant depuis le début).
export function nextExerciseWithWork(draft: SessionDraft): StrengthExerciseEntry | undefined {
  const active = activeExerciseOf(draft);
  const index = active ? draft.exercises.indexOf(active) : -1;
  const after = draft.exercises.slice(index + 1);
  const before = draft.exercises.slice(0, Math.max(index, 0));
  return [...after, ...before].find((e) => hasRemainingSets(e, draft.doneSetIds));
}

// « Série faite ✓ » : coche la série en cours de l'exercice déplié ; quand
// toutes ses séries sont faites, déplie l'exercice suivant.
export function markCurrentSetDone(draft: SessionDraft): SessionDraft {
  const active = activeExerciseOf(draft);
  if (!active) return draft;
  const setId = currentSetId(active, draft.doneSetIds);
  const doneSetIds = setId ? [...draft.doneSetIds, setId] : draft.doneSetIds;
  const updated = { ...draft, doneSetIds, activeExerciseId: active.id };
  if (hasRemainingSets(active, doneSetIds)) return updated;
  const next = nextExerciseWithWork(updated);
  return next ? { ...updated, activeExerciseId: next.id } : updated;
}

export function toggleSetDone(draft: SessionDraft, setId: string): SessionDraft {
  const doneSetIds = draft.doneSetIds.includes(setId)
    ? draft.doneSetIds.filter((id) => id !== setId)
    : [...draft.doneSetIds, setId];
  return { ...draft, doneSetIds };
}

/**
 * Lit un nombre tapé au clavier du téléphone : accepte la virgule (clavier
 * français) comme le point. Renvoie null si le texte n'est pas (encore) un
 * nombre positif valide ; une chaîne vide vaut 0 (champ vidé).
 */
export function parseDecimalInput(text: string, allowDecimals = true): number | null {
  const t = text.trim().replace(',', '.');
  if (t === '') return 0;
  const pattern = allowDecimals ? /^\d+(\.\d*)?$|^\.\d+$/ : /^\d+$/;
  if (!pattern.test(t)) return null;
  const value = Number(t);
  return Number.isFinite(value) ? value : null;
}

function isString(v: unknown): v is string {
  return typeof v === 'string';
}

function isValidExercise(e: unknown): e is StrengthExerciseEntry {
  if (!e || typeof e !== 'object') return false;
  const ex = e as Record<string, unknown>;
  return (
    isString(ex.id) &&
    isString(ex.exerciseName) &&
    Array.isArray(ex.sets) &&
    ex.sets.every(
      (s) =>
        s &&
        typeof s === 'object' &&
        isString((s as Record<string, unknown>).id) &&
        typeof (s as Record<string, unknown>).reps === 'number' &&
        typeof (s as Record<string, unknown>).weightKg === 'number',
    )
  );
}

export function parseDraft(value: unknown): SessionDraft | null {
  if (!value || typeof value !== 'object') return null;
  const d = value as Record<string, unknown>;
  if (
    !isString(d.date) ||
    !isString(d.name) ||
    !isString(d.notes) ||
    !isString(d.programId) ||
    !Array.isArray(d.exercises) ||
    !d.exercises.every(isValidExercise)
  ) {
    return null;
  }
  return {
    date: d.date,
    name: d.name,
    notes: d.notes,
    programId: d.programId,
    exercises: d.exercises,
    doneSetIds: Array.isArray(d.doneSetIds) ? d.doneSetIds.filter(isString) : [],
    activeExerciseId: isString(d.activeExerciseId) ? d.activeExerciseId : undefined,
  };
}

export function loadDraft(storage: Storage = localStorage): SessionDraft | null {
  try {
    const raw = storage.getItem(DRAFT_KEY);
    return raw ? parseDraft(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveDraft(draft: SessionDraft | null, storage: Storage = localStorage): void {
  try {
    if (draft) storage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else storage.removeItem(DRAFT_KEY);
  } catch {
    // Brouillon non sauvegardé : la saisie continue en mémoire.
  }
}
