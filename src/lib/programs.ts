import type { AppData, ProgramExerciseTarget } from '../types';
import { normalizeExerciseName } from './records';

/** Une plage de répétitions est valide si min ≤ max. */
export function hasValidRepRange(target: Pick<ProgramExerciseTarget, 'targetRepsMin' | 'targetRepsMax'>): boolean {
  return target.targetRepsMin <= target.targetRepsMax;
}

/** Ids des exercices d'un programme dont la plage de répétitions est invalide. */
export function getInvalidRepRangeIds(targets: ProgramExerciseTarget[]): Set<string> {
  return new Set(targets.filter((t) => !hasValidRepRange(t)).map((t) => t.id));
}

export interface ExerciseUsage {
  programTargets: number; // lignes d'exercice dans les programmes
  sessionEntries: number; // exercices enregistrés dans les séances
  variantLinks: number; // variantes qui pointent vers cet exercice
}

export function countExerciseUsage(data: AppData, name: string): ExerciseUsage {
  let programTargets = 0;
  let sessionEntries = 0;
  let variantLinks = 0;
  for (const p of data.programs) for (const t of p.strengthTargets) if (t.exerciseName === name) programTargets++;
  for (const s of data.strengthSessions) {
    for (const e of s.exercises) {
      if (e.exerciseName === name) sessionEntries++;
      if (e.variantOf === name) variantLinks++;
    }
  }
  return { programTargets, sessionEntries, variantLinks };
}

/**
 * Renomme un exercice partout (programmes, historique des séances, liens de
 * variante, groupe choisi à la main). Le nom doit correspondre exactement.
 * Si le nouveau nom existe déjà, les deux exercices sont fusionnés.
 */
export function renameExercise(data: AppData, from: string, to: string): AppData {
  const newName = to.trim();
  if (!newName || from === newName) return data;

  const programs = data.programs.map((p) =>
    p.strengthTargets.some((t) => t.exerciseName === from)
      ? { ...p, strengthTargets: p.strengthTargets.map((t) => (t.exerciseName === from ? { ...t, exerciseName: newName } : t)) }
      : p,
  );

  const strengthSessions = data.strengthSessions.map((s) =>
    s.exercises.some((e) => e.exerciseName === from || e.variantOf === from)
      ? {
          ...s,
          exercises: s.exercises.map((e) => {
            if (e.exerciseName !== from && e.variantOf !== from) return e;
            const next = { ...e };
            if (e.exerciseName === from) next.exerciseName = newName;
            if (e.variantOf === from) next.variantOf = newName;
            // Une variante renommée comme l'exercice qu'elle remplace n'est plus une variante.
            if (next.variantOf === next.exerciseName) delete next.variantOf;
            return next;
          }),
        }
      : s,
  );

  // Le groupe choisi à la main suit l'exercice, sauf si le nouveau nom en a déjà un.
  const groups = { ...data.exerciseMuscleGroups };
  const fromKey = normalizeExerciseName(from);
  const toKey = normalizeExerciseName(newName);
  if (fromKey !== toKey && groups[fromKey]) {
    if (!groups[toKey]) groups[toKey] = groups[fromKey];
    delete groups[fromKey];
  }

  return {
    ...data,
    programs,
    strengthSessions,
    ...(data.exerciseMuscleGroups ? { exerciseMuscleGroups: groups } : {}),
  };
}
