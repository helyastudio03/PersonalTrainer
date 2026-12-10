import { describe, expect, it } from 'vitest';
import { entry, session } from '../test/fixtures';
import { lastSessionExercises } from './useSharedFilters';

describe('exercices de départ (Progression, Records)', () => {
  it('reprend les exercices de la séance la plus récente, sans doublon', () => {
    const sessions = [
      session('2026-12-08', [entry('Squat', [[5, 100]]), entry('Leg Curl', [[10, 40]])]),
      session('2026-12-10', [entry('Dips', [[8, 0]]), entry('Rowing', [[10, 60]]), entry('Dips', [[6, 10]])]),
      session('2026-11-30', [entry('Squat', [[5, 95]])]),
    ];
    expect(lastSessionExercises(sessions)).toEqual(['Dips', 'Rowing']);
  });

  it('aucune séance : aucun exercice', () => {
    expect(lastSessionExercises([])).toEqual([]);
  });
});
