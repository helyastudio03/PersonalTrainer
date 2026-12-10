import type { StrengthExerciseEntry, StrengthSession } from '../types';

let seq = 0;
const id = () => `id-${++seq}`;

/** Entrée d'exercice à partir de couples [reps, poids]. */
export function entry(exerciseName: string, sets: [number, number][], extra: Partial<StrengthExerciseEntry> = {}) {
  return {
    id: id(),
    exerciseName,
    sets: sets.map(([reps, weightKg]) => ({ id: id(), reps, weightKg })),
    ...extra,
  } satisfies StrengthExerciseEntry;
}

export function session(date: string, exercises: StrengthExerciseEntry[], extra: Partial<StrengthSession> = {}): StrengthSession {
  return { id: id(), date, exercises, ...extra };
}
