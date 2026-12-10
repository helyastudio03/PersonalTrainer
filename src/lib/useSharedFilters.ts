import { useState } from 'react';
import type { StrengthSession } from '../types';

// Filtre exercice(s) partagé entre les pages Progression et
// Records, pour que la sélection reste cohérente en naviguant de l'une à
// l'autre. Tant que rien n'est choisi (null), chaque page a son point de
// départ : le dernier exercice enregistré pour Progression, tous les
// exercices pour Records.
type SelectionUpdate = string[] | ((prev: string[]) => string[]);

export interface SharedExerciseFilters {
  chosenExercises: string[] | null;
  setChosenExercises: (update: (prev: string[] | null) => string[] | null) => void;
}

/** Le dernier exercice enregistré (dernier de la séance la plus récente), seul. */
export function lastLoggedExercise(sessions: StrengthSession[]): string[] {
  const last = sessions.reduce<StrengthSession | null>((best, s) => (!best || s.date >= best.date ? s : best), null);
  const name = last?.exercises.findLast((e) => e.exerciseName.trim())?.exerciseName;
  return name ? [name] : [];
}

/** Sélection vue par une page, avec son point de départ tant que rien n'est choisi. */
export function selectionWithDefault(filters: SharedExerciseFilters, fallback: string[]) {
  const selectedExercises = filters.chosenExercises ?? fallback;
  const setSelectedExercises = (update: SelectionUpdate) =>
    filters.setChosenExercises((prev) => {
      const current = prev ?? fallback;
      return typeof update === 'function' ? update(current) : update;
    });
  /** Retour au point de départ de chaque page. */
  const resetSelection = () => filters.setChosenExercises(() => null);
  return { selectedExercises, setSelectedExercises, resetSelection };
}

export function useSharedExerciseFilters(): SharedExerciseFilters {
  const [chosenExercises, setChosen] = useState<string[] | null>(null);
  return { chosenExercises, setChosenExercises: setChosen };
}
