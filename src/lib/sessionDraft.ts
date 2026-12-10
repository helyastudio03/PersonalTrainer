import { v4 as uuid } from 'uuid';
import type { AppData, ProgramExerciseTarget, StrengthExerciseEntry, StrengthSession, StrengthSet } from '../types';
import { todayLocal } from './dates';
import { getLastPerformance, suggestNextProgramDay } from './records';
import { normalizeSupersets, supersetOf } from './supersets';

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
  // Séries pré-remplies (valeurs de la dernière fois) pas encore confirmées :
  // affichées en gris, elles ne sont enregistrées qu'une fois cochées
  // « faites » ou modifiées. Une série sautée n'est donc jamais enregistrée.
  suggestedSetIds: string[];
  // Fin du repos en cours (horodatage en ms), si un minuteur tourne.
  restEndsAt?: number;
}

export function emptyExercise(): StrengthExerciseEntry {
  return { id: uuid(), exerciseName: '', sets: [] };
}

export function exerciseFromTarget(target: ProgramExerciseTarget): StrengthExerciseEntry {
  return {
    id: uuid(),
    exerciseName: target.exerciseName,
    ...(target.supersetId ? { supersetId: target.supersetId } : {}),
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
    suggestedSetIds: [],
    ...partial,
  };
}

/** Série pré-remplie que l'utilisateur n'a encore ni cochée ni modifiée. */
export function isSuggested(draft: SessionDraft, setId: string): boolean {
  return draft.suggestedSetIds.includes(setId) && !draft.doneSetIds.includes(setId);
}

export function hasEnteredValues(draft: SessionDraft): boolean {
  return draft.exercises.some((e) =>
    e.sets.some((s) => (s.reps !== 0 || s.weightKg !== 0) && !isSuggested(draft, s.id)),
  );
}

/**
 * Pré-remplit les séries vides des exercices donnés avec les valeurs de la
 * dernière séance où l'exercice a été fait (série par série ; au-delà, la
 * dernière série). Les séries remplies sont marquées comme suggestions.
 */
export function prefillFromHistory(
  draft: SessionDraft,
  sessions: StrengthSession[],
  exerciseIds: string[] = draft.exercises.map((e) => e.id),
): SessionDraft {
  const suggested = new Set(draft.suggestedSetIds);
  const exercises = draft.exercises.map((e) => {
    if (!exerciseIds.includes(e.id) || !e.exerciseName.trim()) return e;
    const last = getLastPerformance(sessions, e.exerciseName);
    if (!last || last.sets.length === 0) return e;
    return {
      ...e,
      sets: e.sets.map((set, i) => {
        if (set.reps !== 0 || set.weightKg !== 0 || draft.doneSetIds.includes(set.id)) return set;
        const source = last.sets[i] ?? last.sets[last.sets.length - 1];
        suggested.add(set.id);
        return { ...set, reps: source.reps, weightKg: source.weightKg };
      }),
    };
  });
  return { ...draft, exercises, suggestedSetIds: [...suggested] };
}

/** Marque toutes les séries des exercices donnés comme suggestions (« Refaire » une séance). */
export function markAllSuggested(draft: SessionDraft): SessionDraft {
  const ids = draft.exercises.flatMap((e) => e.sets.filter((s) => s.reps !== 0 || s.weightKg !== 0).map((s) => s.id));
  return { ...draft, suggestedSetIds: [...new Set([...draft.suggestedSetIds, ...ids])] };
}

/** Modifie une série : elle cesse d'être une simple suggestion. */
export function updateDraftSet(
  draft: SessionDraft,
  exerciseId: string,
  setId: string,
  patch: Partial<StrengthSet>,
): SessionDraft {
  return {
    ...draft,
    exercises: draft.exercises.map((e) =>
      e.id === exerciseId ? { ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) } : e,
    ),
    suggestedSetIds: draft.suggestedSetIds.filter((id) => id !== setId),
  };
}

/**
 * Ajoute une série, proposée avec les valeurs de la série précédente (ou,
 * pour une première série, celles de la dernière fois).
 */
export function addDraftSet(draft: SessionDraft, exerciseId: string, sessions: StrengthSession[]): SessionDraft {
  const exercise = draft.exercises.find((e) => e.id === exerciseId);
  if (!exercise) return draft;
  const previous = exercise.sets[exercise.sets.length - 1];
  const fromHistory = exercise.exerciseName.trim()
    ? getLastPerformance(sessions, exercise.exerciseName)?.sets[exercise.sets.length]
    : undefined;
  const source = previous && (previous.reps !== 0 || previous.weightKg !== 0) ? previous : fromHistory;
  const set: StrengthSet = { id: uuid(), reps: source?.reps ?? 0, weightKg: source?.weightKg ?? 0 };
  return {
    ...draft,
    exercises: draft.exercises.map((e) => (e.id === exerciseId ? { ...e, sets: [...e.sets, set] } : e)),
    suggestedSetIds: source ? [...draft.suggestedSetIds, set.id] : draft.suggestedSetIds,
  };
}

/**
 * Exercices à enregistrer : séries vides et suggestions non confirmées
 * retirées, puis exercices sans nom ou sans série écartés.
 */
export function exercisesToSave(draft: SessionDraft): StrengthExerciseEntry[] {
  const kept = draft.exercises
    .map((e) => ({
      ...e,
      sets: e.sets.filter((s) => (s.reps !== 0 || s.weightKg !== 0) && !isSuggested(draft, s.id)),
    }))
    .filter((e) => e.exerciseName.trim() && e.sets.length > 0);
  // Un superset dont il ne reste qu'un exercice n'en est plus un.
  return normalizeSupersets(kept);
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

// Exercice suivant du même superset qui a encore une série à faire dans ce
// tour (après `exerciseId`) ; undefined en fin de tour ou hors superset.
function nextInRound(exercises: StrengthExerciseEntry[], exerciseId: string, doneSetIds: string[]) {
  const block = supersetOf(exercises, exerciseId);
  return block.slice(block.findIndex((e) => e.id === exerciseId) + 1).find((e) => hasRemainingSets(e, doneSetIds));
}

/**
 * L'exercice du superset sur lequel on enchaîne après cette série, s'il y en
 * a un : pas de repos entre les exercices d'un superset, seulement en fin de tour.
 */
export function supersetNextExercise(
  draft: SessionDraft,
  exerciseId: string,
  setId: string,
): StrengthExerciseEntry | undefined {
  return nextInRound(draft.exercises, exerciseId, [...draft.doneSetIds, setId]);
}

/**
 * Coche une série puis déplie l'exercice qui vient : dans un superset, le
 * suivant du tour (puis retour au premier) ; sinon le même tant qu'il reste
 * des séries, puis l'exercice suivant.
 */
export function markSetDone(draft: SessionDraft, exerciseId: string, setId: string): SessionDraft {
  const doneSetIds = draft.doneSetIds.includes(setId) ? draft.doneSetIds : [...draft.doneSetIds, setId];
  const updated = { ...draft, doneSetIds, activeExerciseId: exerciseId };
  const next =
    nextInRound(updated.exercises, exerciseId, doneSetIds) ??
    supersetOf(updated.exercises, exerciseId).find((e) => hasRemainingSets(e, doneSetIds)) ??
    nextExerciseWithWork(updated);
  return next ? { ...updated, activeExerciseId: next.id } : updated;
}

// « Série faite ✓ » : coche la série en cours de l'exercice déplié, puis
// avance (cf. markSetDone).
export function markCurrentSetDone(draft: SessionDraft): SessionDraft {
  const active = activeExerciseOf(draft);
  if (!active) return draft;
  const setId = currentSetId(active, draft.doneSetIds);
  if (setId) return markSetDone(draft, active.id, setId);
  const updated = { ...draft, activeExerciseId: active.id };
  const next = nextExerciseWithWork(updated);
  return next ? { ...updated, activeExerciseId: next.id } : updated;
}

export function toggleSetDone(draft: SessionDraft, setId: string): SessionDraft {
  const doneSetIds = draft.doneSetIds.includes(setId)
    ? draft.doneSetIds.filter((id) => id !== setId)
    : [...draft.doneSetIds, setId];
  return { ...draft, doneSetIds };
}

// Séance pré-remplie avec les exercices du jour suggéré du programme actif.
export function buildSuggestedDraft(data: AppData): SessionDraft {
  const activeProgram = data.programs.find((p) => p.id === data.activeProgramId);
  if (!activeProgram) return newDraft();
  const suggestedDay = suggestNextProgramDay(activeProgram, data.strengthSessions);
  const exercises = suggestedDay
    ? activeProgram.strengthTargets.filter((t) => t.dayId === suggestedDay.id).map((t) => exerciseFromTarget(t))
    : [];
  return prefillFromHistory(
    newDraft({
      programId: activeProgram.id,
      name: suggestedDay?.name.trim() ?? '',
      ...(exercises.length > 0 ? { exercises, activeExerciseId: exercises[0].id } : {}),
    }),
    data.strengthSessions,
  );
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
    suggestedSetIds: Array.isArray(d.suggestedSetIds) ? d.suggestedSetIds.filter(isString) : [],
    restEndsAt: typeof d.restEndsAt === 'number' && Number.isFinite(d.restEndsAt) ? d.restEndsAt : undefined,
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
