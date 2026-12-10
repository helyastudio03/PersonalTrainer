import { useCallback, useEffect, useState } from 'react';
import { v4 as uuid } from 'uuid';
import type { AppData, MuscleGroup, Program, StrengthSession } from '../types';
import { normalizeExerciseName } from './records';
import { renameExercise as renameExerciseInData } from './programs';
import { useCloudSync } from './useCloudSync';
import { loadData, saveData } from './storage';

export function useAppData() {
  const [data, setData] = useState<AppData>(() => loadData());
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    setSaveFailed(!saveData(data));
  }, [data]);

  // Copie en ligne (claude.ai) pour retrouver ses données sur un autre appareil.
  const cloud = useCloudSync(data, setData);

  const addProgram = useCallback((program: Omit<Program, 'id' | 'createdAt'>) => {
    setData((d) => ({
      ...d,
      programs: [
        ...d.programs,
        { ...program, id: uuid(), createdAt: new Date().toISOString() },
      ],
    }));
  }, []);

  const updateProgram = useCallback((program: Program) => {
    setData((d) => ({
      ...d,
      programs: d.programs.map((p) => (p.id === program.id ? program : p)),
    }));
  }, []);

  const deleteProgram = useCallback((id: string) => {
    setData((d) => ({
      ...d,
      programs: d.programs.filter((p) => p.id !== id),
      activeProgramId: d.activeProgramId === id ? undefined : d.activeProgramId,
    }));
  }, []);

  const setActiveProgram = useCallback((id: string | undefined) => {
    setData((d) => ({ ...d, activeProgramId: id }));
  }, []);

  const addStrengthSession = useCallback((session: Omit<StrengthSession, 'id'>) => {
    setData((d) => ({
      ...d,
      strengthSessions: [...d.strengthSessions, { ...session, id: uuid() }],
    }));
  }, []);

  const updateStrengthSession = useCallback((session: StrengthSession) => {
    setData((d) => ({
      ...d,
      strengthSessions: d.strengthSessions.map((s) => (s.id === session.id ? session : s)),
    }));
  }, []);

  const deleteStrengthSession = useCallback((id: string) => {
    setData((d) => ({
      ...d,
      strengthSessions: d.strengthSessions.filter((s) => s.id !== id),
    }));
  }, []);

  /** Remet une séance telle qu'elle était (même identifiant) : « Annuler » après une suppression. */
  const restoreStrengthSession = useCallback((session: StrengthSession) => {
    setData((d) => ({
      ...d,
      strengthSessions: d.strengthSessions.some((s) => s.id === session.id)
        ? d.strengthSessions.map((s) => (s.id === session.id ? session : s))
        : [...d.strengthSessions, session],
    }));
  }, []);

  const clearStrengthSessions = useCallback(() => {
    setData((d) => ({ ...d, strengthSessions: [] }));
  }, []);

  /** Choisit (ou retire, avec undefined) le groupe musculaire d'un exercice hors programme. */
  const setExerciseMuscleGroup = useCallback((exerciseName: string, muscleGroup: MuscleGroup | undefined) => {
    const key = normalizeExerciseName(exerciseName);
    if (!key) return;
    setData((d) => {
      const next = { ...d.exerciseMuscleGroups };
      if (muscleGroup) next[key] = muscleGroup;
      else delete next[key];
      return { ...d, exerciseMuscleGroups: next };
    });
  }, []);

  /** Renomme un exercice partout (programmes, séances, variantes, groupe choisi). */
  const renameExercise = useCallback((from: string, to: string) => {
    setData((d) => renameExerciseInData(d, from, to));
  }, []);

  const replaceData = useCallback((newData: AppData) => {
    setData(newData);
  }, []);

  return {
    data,
    saveFailed,
    cloud,
    addProgram,
    updateProgram,
    deleteProgram,
    setActiveProgram,
    addStrengthSession,
    updateStrengthSession,
    deleteStrengthSession,
    restoreStrengthSession,
    clearStrengthSessions,
    setExerciseMuscleGroup,
    renameExercise,
    replaceData,
  };
}

export type UseAppData = ReturnType<typeof useAppData>;
