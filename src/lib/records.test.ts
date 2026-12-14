import { describe, expect, it } from 'vitest';
import type { Program } from '../types';
import { entry, session } from '../test/fixtures';
import {
  estimateOneRepMax,
  findProgramTarget,
  isWeightIncreaseDue,
  formatMonthLabel,
  formatRepRange,
  formatSetsSummary,
  getExerciseMuscleGroups,
  getExerciseVariants,
  getLastPerformance,
  getManuallyGroupedExercises,
  getProgressionLines,
  getGroupRecords,
  getRecordsByExerciseDate,
  groupSets,
  getWeeklySetsByMuscleGroup,
  listAllExerciseNames,
  listStrengthExerciseNames,
  mergeProgressionLines,
  normalizeExerciseName,
  startOfWeek,
  suggestNextProgramDay,
} from './records';

const program: Program = {
  id: 'p1',
  name: 'Haut / Bas',
  createdAt: '2026-01-01T00:00:00.000Z',
  days: [
    { id: 'd1', name: 'Haut' },
    { id: 'd2', name: 'Bas' },
  ],
  strengthTargets: [
    { id: 't1', dayId: 'd1', exerciseName: 'Développé couché', muscleGroup: 'Pectoraux', targetSets: 3, targetRepsMin: 6, targetRepsMax: 8 },
    { id: 't2', dayId: 'd1', exerciseName: 'Rowing', muscleGroup: 'Dos', targetSets: 4, targetRepsMin: 8, targetRepsMax: 12 },
    { id: 't3', dayId: 'd2', exerciseName: 'Squat', muscleGroup: 'Quadriceps', targetSets: 3, targetRepsMin: 5, targetRepsMax: 5 },
    { id: 't4', dayId: 'd2', exerciseName: 'Leg curl', muscleGroup: 'Ischios', targetSets: 2, targetRepsMin: 10, targetRepsMax: 15 },
  ],
};

describe('formatage', () => {
  it('formatRepRange', () => {
    expect(formatRepRange(8, 8)).toBe('8');
    expect(formatRepRange(6, 8)).toBe('6-8');
  });

  it('formatSetsSummary regroupe les séries consécutives au même poids', () => {
    const e = entry('X', [[8, 67.5], [8, 67.5], [6, 67.5], [5, 70]]);
    expect(formatSetsSummary(e.sets)).toBe('67,5kg\u202f×\u202f8-8-6   70kg\u202f×\u202f5');
    expect(formatSetsSummary([])).toBe('');
  });

  it('formatMonthLabel', () => {
    expect(formatMonthLabel('2026-08-14')).toBe('Août 2026');
  });
});

describe('startOfWeek (lundi, en heure locale)', () => {
  it.each([
    ['2026-12-07', '2026-12-07'], // lundi
    ['2026-12-09', '2026-12-07'], // mercredi
    ['2026-12-13', '2026-12-07'], // dimanche
    ['2026-03-29', '2026-03-23'], // dimanche du passage à l'heure d'été
    ['2027-01-01', '2026-12-28'], // à cheval sur deux années
  ])('%s → %s', (date, monday) => {
    expect(startOfWeek(date)).toBe(monday);
  });
});

describe('records par groupe de séries', () => {
  const sessions = [
    session('2026-01-05', [entry('Squat', [[8, 100], [7, 100], [5, 100], [3, 110]])]),
    session('2026-01-12', [entry('Squat', [[8, 100], [7, 100], [6, 100]])]),
    session('2026-01-19', [entry('Squat', [[9, 100], [6, 100], [5, 100], [4, 110]])]),
    session('2026-01-26', [entry('Squat', [[8, 100], [6, 100], [6, 100], [4, 100]])]),
  ];

  it('groupSets regroupe les séries consécutives au même poids', () => {
    expect(groupSets(sessions[0].exercises[0].sets)).toEqual([
      { weightKg: 100, reps: [8, 7, 5] },
      { weightKg: 110, reps: [3] },
    ]);
  });

  it('même poids, même nombre de séries : le plus de reps au total', () => {
    const prs = getGroupRecords(sessions);
    expect(prs.map((r) => [r.weightKg, r.reps.join('-'), r.date, r.lastReps.join('-')])).toEqual([
      [100, '8-7-6', '2026-01-12', '9-6-5'], // 9-6-5 (20) ne bat pas 8-7-6 (21)
      [100, '8-6-6-4', '2026-01-26', '8-6-6-4'], // 4 séries : comparées à part
      [110, '4', '2026-01-19', '4'],
    ]);
  });

  it('records battus par exercice/date, avec le groupe précédent', () => {
    const map = getRecordsByExerciseDate(sessions);
    expect([...map.keys()]).toEqual(['Squat__2026-01-12', 'Squat__2026-01-19']);
    expect(map.get('Squat__2026-01-12')).toEqual([
      { exerciseName: 'Squat', date: '2026-01-12', weightKg: 100, previousReps: [8, 7, 5], reps: [8, 7, 6] },
    ]);
    expect(map.get('Squat__2026-01-19')![0]).toMatchObject({ weightKg: 110, previousReps: [3], reps: [4] });
  });
});

describe('historique', () => {
  const sessions = [
    session('2026-02-01', [entry('Squat', [[5, 100]])]),
    session('2026-02-08', [entry('Hack squat', [[8, 120]], { variantOf: 'Squat' })]),
    session('2026-02-15', [entry('Squat', [[5, 105]]), entry('Leg curl', [[12, 40]])]),
  ];

  it('getLastPerformance renvoie la séance la plus récente', () => {
    expect(getLastPerformance(sessions, 'Squat')).toEqual({ date: '2026-02-15', sets: sessions[2].exercises[0].sets });
    expect(getLastPerformance(sessions, 'Inconnu')).toBeNull();
  });

  it('getExerciseVariants regroupe les variantes sous l\'exercice remplacé', () => {
    const variants = getExerciseVariants(sessions);
    expect([...variants.keys()]).toEqual(['Squat']);
    expect(variants.get('Squat')![0]).toMatchObject({ variantName: 'Hack squat', date: '2026-02-08' });
  });

  it('listes de noms triées et sans doublon', () => {
    expect(listStrengthExerciseNames(sessions)).toEqual(['Hack squat', 'Leg curl', 'Squat']);
    expect(listAllExerciseNames([program], sessions)).toEqual([
      'Développé couché', 'Hack squat', 'Leg curl', 'Rowing', 'Squat',
    ]);
  });
});

describe('progression', () => {
  const sessions = [
    session('2026-03-02', [entry('Squat', [[8, 100], [7, 100], [5, 100], [8, 90]])]), // lundi
    session('2026-03-04', [entry('Squat', [[6, 102.5], [6, 102.5]])]), // même semaine
    session('2026-03-09', [entry('Squat', [[8, 100], [7, 100], [6, 100]])]),
  ];

  it('reps : une courbe par poids, total de reps du groupe et son détail', () => {
    const lines = getProgressionLines(sessions, ['Squat'], 'reps', 'session');
    expect(lines.map((l) => l.label)).toEqual(['Squat 90kg', 'Squat 100kg', 'Squat 102,5kg']);
    expect(lines[1].points).toEqual([
      { label: '2026-03-02', value: 20, detail: '8-7-5', isRecord: true },
      { label: '2026-03-09', value: 21, detail: '8-7-6', isRecord: true },
    ]);
  });

  it('reps : le nombre de séries distingue deux courbes au même poids', () => {
    const more = [...sessions, session('2026-03-16', [entry('Squat', [[8, 100], [8, 100]])])];
    const lines = getProgressionLines(more, ['Squat'], 'reps', 'session');
    expect(lines.map((l) => l.label)).toEqual([
      'Squat 90kg',
      'Squat 100kg (2 séries)',
      'Squat 100kg (3 séries)',
      'Squat 102,5kg',
    ]);
  });

  it('poids : le groupe le plus lourd de chaque séance', () => {
    const [line] = getProgressionLines(sessions, ['Squat'], 'weight', 'session');
    expect(line.points).toEqual([
      { label: '2026-03-02', value: 100, detail: '8-7-5', isRecord: true },
      { label: '2026-03-04', value: 102.5, detail: '6-6', isRecord: true },
      { label: '2026-03-09', value: 100, detail: '8-7-6', isRecord: false },
    ]);
  });

  it('par semaine, le meilleur de la semaine (semaines datées du lundi)', () => {
    const [line] = getProgressionLines(sessions, ['Squat'], 'weight', 'week');
    expect(line.points.map((p) => [p.label, p.value, p.detail])).toEqual([
      ['2026-03-02', 102.5, '6-6'],
      ['2026-03-09', 100, '8-7-6'],
    ]);
  });

  it('mergeProgressionLines aligne les courbes par libellé, avec le détail', () => {
    const merged = mergeProgressionLines(getProgressionLines(sessions, ['Squat'], 'reps', 'session'));
    expect(merged[0]).toEqual({
      label: '2026-03-02',
      'Squat__90__1': 8,
      'Squat__90__1__record': true,
      'Squat__90__1__detail': '8',
      'Squat__100__3': 20,
      'Squat__100__3__record': true,
      'Squat__100__3__detail': '8-7-5',
    });
    expect(merged.map((m) => m.label)).toEqual(['2026-03-02', '2026-03-04', '2026-03-09']);
  });
});

describe('groupes musculaires', () => {
  it('normalizeExerciseName ignore casse, accents et espaces', () => {
    expect(normalizeExerciseName('  Développé   Couché ')).toBe('developpe couche');
  });

  it('priorité : programme, puis variante, puis choix manuel', () => {
    const data = {
      programs: [program],
      strengthSessions: [
        session('2026-04-01', [
          entry('squat ', [[5, 100]]),
          entry('Hack squat', [[8, 120]], { variantOf: 'Squat' }),
          entry('Curl marteau', [[10, 16]]),
          entry('Dips', [[10, 0]]),
        ]),
      ],
      exerciseMuscleGroups: { 'curl marteau': 'Biceps' as const, squat: 'Mollets' as const },
    };
    const groups = getExerciseMuscleGroups(data);
    expect(groups['squat ']).toBe('Quadriceps');
    expect(groups['Hack squat']).toBe('Quadriceps');
    expect(groups['Curl marteau']).toBe('Biceps');
    expect(groups['Dips']).toBeUndefined();
    expect([...getManuallyGroupedExercises(data)]).toEqual(['Curl marteau']);
  });
});

describe('programme', () => {
  it('volume hebdomadaire prévu par groupe', () => {
    expect(getWeeklySetsByMuscleGroup(program.strengthTargets)).toEqual([
      { muscleGroup: 'Dos', weeklySets: 4 },
      { muscleGroup: 'Pectoraux', weeklySets: 3 },
      { muscleGroup: 'Quadriceps', weeklySets: 3 },
      { muscleGroup: 'Ischios', weeklySets: 2 },
    ]);
  });

  it('suggestNextProgramDay propose le jour suivant la dernière séance', () => {
    expect(suggestNextProgramDay(program, [])!.id).toBe('d1');
    const last = session('2026-05-01', [entry('Squat', [[5, 100]])], { programId: 'p1' });
    expect(suggestNextProgramDay(program, [last])!.id).toBe('d1');
    const haut = session('2026-05-03', [entry('Rowing', [[10, 60]])], { programId: 'p1' });
    expect(suggestNextProgramDay(program, [last, haut])!.id).toBe('d2');
  });
});

describe('1RM estimé', () => {
  it('formule d\'Epley arrondie à 0,5 kg', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(100, 5)).toBe(116.5); // 116,67
    expect(estimateOneRepMax(80, 10)).toBe(106.5); // 106,67
    expect(estimateOneRepMax(60, 12)).toBe(84);
  });

  it('ignore les séries non exploitables', () => {
    expect(estimateOneRepMax(60, 13)).toBeNull();
    expect(estimateOneRepMax(0, 10)).toBeNull();
    expect(estimateOneRepMax(50, 0)).toBeNull();
  });

  it('courbe : meilleure série de chaque séance, séances sans série exploitable ignorées', () => {
    const sessions = [
      session('2026-03-02', [entry('Squat', [[5, 100], [8, 90]])]), // 116,5 / 114
      session('2026-03-04', [entry('Squat', [[15, 60]])]), // ignorée
      session('2026-03-09', [entry('Squat', [[3, 110]])]), // 121
    ];
    const [line] = getProgressionLines(sessions, ['Squat'], 'e1rm', 'session');
    expect(line.points).toEqual([
      { label: '2026-03-02', value: 116.5, isRecord: true },
      { label: '2026-03-09', value: 121, isRecord: true },
    ]);
  });
});

describe('monter le poids', () => {
  const program: Program = {
    id: 'p',
    name: 'P',
    createdAt: '2026-01-01',
    days: [
      { id: 'd1', name: 'Torso 1' },
      { id: 'd2', name: 'Torso 2' },
    ],
    strengthTargets: [
      { id: 't1', dayId: 'd1', exerciseName: 'Dips', muscleGroup: 'Pectoraux', targetSets: 3, targetRepsMin: 5, targetRepsMax: 8 },
      { id: 't2', dayId: 'd2', exerciseName: 'Dips', muscleGroup: 'Pectoraux', targetSets: 3, targetRepsMin: 8, targetRepsMax: 12 },
    ],
  };

  it("prend l'objectif du jour suivi, sinon le premier du programme", () => {
    expect(findProgramTarget(program, 'Torso 2', 'dips')?.id).toBe('t2');
    expect(findProgramTarget(program, '', 'Dips')?.id).toBe('t1');
    expect(findProgramTarget(program, 'Torso 1', 'Squat')).toBeUndefined();
    expect(findProgramTarget(undefined, 'Torso 1', 'Dips')).toBeUndefined();
  });

  it('se déclenche quand le 1er set atteint le haut de la fourchette', () => {
    const sets = (...reps: number[]) => reps.map((r, i) => ({ id: String(i), reps: r, weightKg: 20 }));
    expect(isWeightIncreaseDue(sets(8, 7, 6), 8)).toBe(true);
    expect(isWeightIncreaseDue(sets(9, 8, 8), 8)).toBe(true);
    expect(isWeightIncreaseDue(sets(7, 7, 7), 8)).toBe(false);
    expect(isWeightIncreaseDue(sets(0, 8), 8)).toBe(true);
    expect(isWeightIncreaseDue([], 8)).toBe(false);
    expect(isWeightIncreaseDue(sets(8), undefined)).toBe(false);
  });
});
