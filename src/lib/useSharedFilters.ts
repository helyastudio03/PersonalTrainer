import { useState } from 'react';
import type { StrengthSession } from '../types';

// Filtre exercice(s) + plage de dates partagé entre les pages Progression et
// Records, pour que la sélection reste cohérente en naviguant de l'une à
// l'autre.
export interface SharedExerciseFilters {
  selectedExercises: string[];
  setSelectedExercises: (update: string[] | ((prev: string[]) => string[])) => void;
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

export function useSharedExerciseFilters(sessions: StrengthSession[]): SharedExerciseFilters {
  // null : pas encore de choix, on part des exercices de la dernière séance
  // (recalculés tant que rien n'est choisi, par exemple quand les données
  // arrivent du stockage en ligne après l'ouverture).
  const [chosen, setChosen] = useState<string[] | null>(null);
  const selectedExercises = chosen ?? lastSessionExercises(sessions);
  const setSelectedExercises: SharedExerciseFilters['setSelectedExercises'] = (update) =>
    setChosen((prev) => {
      const current = prev ?? lastSessionExercises(sessions);
      return typeof update === 'function' ? update(current) : update;
    });
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  return { selectedExercises, setSelectedExercises, dateFrom, setDateFrom, dateTo, setDateTo };
}
