import { useState } from 'react';
import type { StrengthSession } from '../types';

// Filtre exercice(s) + plage de dates partagé entre les pages Progression et
// Records, pour que la sélection reste cohérente en naviguant de l'une à
// l'autre. Tant que rien n'est choisi (null), chaque page a son point de
// départ : les exercices de la dernière séance pour Progression, tous les
// exercices pour Records.
type SelectionUpdate = string[] | ((prev: string[]) => string[]);

export interface SharedExerciseFilters {
  chosenExercises: string[] | null;
  setChosenExercises: (update: (prev: string[] | null) => string[] | null) => void;
  dateFrom: string;
  setDateFrom: (value: string) => void;
  dateTo: string;
  setDateTo: (value: string) => void;
}

/** Exercices de la séance la plus récente, dans l'ordre de la séance. */
export function lastSessionExercises(sessions: StrengthSession[]): string[] {
  const last = sessions.reduce<StrengthSession | null>((best, s) => (!best || s.date >= best.date ? s : best), null);
  if (!last) return [];
  return [...new Set(last.exercises.map((e) => e.exerciseName).filter((name) => name.trim()))];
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
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  return { chosenExercises, setChosenExercises: setChosen, dateFrom, setDateFrom, dateTo, setDateTo };
}
