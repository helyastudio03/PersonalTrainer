import { describe, expect, it } from 'vitest';
import type { AppData, ProgramExerciseTarget } from '../types';
import { entry, session } from '../test/fixtures';
import { countExerciseUsage, getInvalidRepRangeIds, hasValidRepRange, renameExercise } from './programs';

const target = (id: string, min: number, max: number): ProgramExerciseTarget => ({
  id, dayId: 'd', exerciseName: id, muscleGroup: 'Dos', targetSets: 3, targetRepsMin: min, targetRepsMax: max,
});

describe('plage de répétitions', () => {
  it('min ≤ max', () => {
    expect(hasValidRepRange(target('a', 6, 8))).toBe(true);
    expect(hasValidRepRange(target('a', 8, 8))).toBe(true);
    expect(hasValidRepRange(target('a', 10, 8))).toBe(false);
  });

  it('liste les exercices invalides', () => {
    expect([...getInvalidRepRangeIds([target('a', 6, 8), target('b', 12, 10)])]).toEqual(['b']);
  });
});

describe('renommer un exercice partout', () => {
  const data: AppData = {
    activeProgramId: 'p1',
    programs: [{
      id: 'p1', name: 'P', createdAt: '2026-01-01', days: [{ id: 'd', name: 'J1' }],
      strengthTargets: [target('Miliary Press', 6, 8), target('Dips', 8, 12)].map((t) => ({ ...t, exerciseName: t.id })),
    }],
    strengthSessions: [
      session('2026-01-05', [entry('Miliary Press', [[8, 40]]), entry('Dips', [[10, 0]])]),
      session('2026-01-12', [entry('Push press', [[6, 45]], { variantOf: 'Miliary Press' })]),
    ],
    exerciseMuscleGroups: { 'miliary press': 'Épaules' },
  };

  it('compte les usages', () => {
    expect(countExerciseUsage(data, 'Miliary Press')).toEqual({ programTargets: 1, sessionEntries: 1, variantLinks: 1 });
  });

  it('renomme programmes, séances, variantes et groupe manuel', () => {
    const next = renameExercise(data, 'Miliary Press', '  Military Press ');
    expect(next.programs[0].strengthTargets.map((t) => t.exerciseName)).toEqual(['Military Press', 'Dips']);
    expect(next.strengthSessions[0].exercises.map((e) => e.exerciseName)).toEqual(['Military Press', 'Dips']);
    expect(next.strengthSessions[1].exercises[0].variantOf).toBe('Military Press');
    expect(next.exerciseMuscleGroups).toEqual({ 'military press': 'Épaules' });
    expect(countExerciseUsage(next, 'Miliary Press')).toEqual({ programTargets: 0, sessionEntries: 0, variantLinks: 0 });
    // le reste est intact
    expect(next.strengthSessions[0].exercises[1]).toBe(data.strengthSessions[0].exercises[1]);
    expect(next.activeProgramId).toBe('p1');
    expect(data.programs[0].strengthTargets[0].exerciseName).toBe('Miliary Press'); // pas de mutation
  });

  it('fusionne avec un exercice existant ; une variante renommée comme son modèle n\'en est plus une', () => {
    const next = renameExercise(data, 'Push press', 'Miliary Press');
    const e = next.strengthSessions[1].exercises[0];
    expect(e.exerciseName).toBe('Miliary Press');
    expect(e.variantOf).toBeUndefined();
  });

  it('ignore un nom vide ou identique', () => {
    expect(renameExercise(data, 'Dips', '  ')).toBe(data);
    expect(renameExercise(data, 'Dips', 'Dips')).toBe(data);
  });
});
