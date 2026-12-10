import { describe, expect, it } from 'vitest';
import type { Program } from '../types';
import { entry, session } from '../test/fixtures';
import {
  estimateOneRepMax,
  formatMonthLabel,
  formatRepRange,
  formatSetsSummary,
  getExerciseMuscleGroups,
  getExerciseVariants,
  getLastPerformance,
  getManuallyGroupedExercises,
  getProgressionLines,
  getRecordsByDate,
  getRecordsByExerciseDate,
  getStrengthPRsByRepWeight,
  getStrengthPRsByWeightReps,
  getWeeklySetsByMuscleGroup,
  getWeeklyVolumeHistory,
  groupSessionsIntoCycleRows,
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
    expect(formatSetsSummary(e.sets)).toBe('67.5kg×8-8-6   70kg×5');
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

describe('records', () => {
  const sessions = [
    session('2026-01-05', [entry('Squat', [[5, 100], [5, 100], [3, 110]])]),
    session('2026-01-12', [entry('Squat', [[5, 105], [3, 105]])]),
    session('2026-01-19', [entry('Squat', [[5, 102.5], [6, 100]])]),
  ];

  it('par répétitions : poids max, précédent record et dernière valeur', () => {
    const prs = getStrengthPRsByRepWeight(sessions);
    expect(prs.map((r) => [r.reps, r.maxWeight, r.previousMaxWeight, r.date, r.lastWeight])).toEqual([
      [3, 110, null, '2026-01-05', 105],
      [5, 105, 100, '2026-01-12', 102.5],
      [6, 100, null, '2026-01-19', 100],
    ]);
  });

  it('par poids : répétitions max et précédent record', () => {
    const prs = getStrengthPRsByWeightReps(sessions);
    expect(prs.map((r) => [r.weightKg, r.maxReps, r.previousMaxReps, r.date])).toEqual([
      [100, 6, 5, '2026-01-19'],
      [102.5, 5, null, '2026-01-19'],
      [105, 5, null, '2026-01-12'],
      [110, 3, null, '2026-01-05'],
    ]);
  });

  it('records battus regroupés par exercice/date et par date', () => {
    expect([...getRecordsByExerciseDate(sessions).keys()]).toEqual(['Squat__2026-01-19']);
    expect([...getRecordsByDate(sessions).keys()]).toEqual(['2026-01-19']);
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
    session('2026-03-02', [entry('Squat', [[5, 100], [8, 90]])]), // lundi
    session('2026-03-04', [entry('Squat', [[5, 102.5]])]), // même semaine
    session('2026-03-09', [entry('Squat', [[5, 100], [8, 95]])]),
  ];

  it('poids × reps de la meilleure série, par séance, avec records', () => {
    const [line] = getProgressionLines(sessions, ['Squat'], 'volume', 'session');
    expect(line.points).toEqual([
      { label: '2026-03-02', value: 720, isRecord: true },
      { label: '2026-03-04', value: 512.5, isRecord: false },
      { label: '2026-03-09', value: 760, isRecord: true },
    ]);
  });

  it('par semaine, le maximum de la semaine (semaines datées du lundi)', () => {
    const [line] = getProgressionLines(sessions, ['Squat'], 'volume', 'week');
    expect(line.points.map((p) => [p.label, p.value])).toEqual([
      ['2026-03-02', 720],
      ['2026-03-09', 760],
    ]);
  });

  it('volume en séries : par séance, cumulé par semaine, avec un total', () => {
    const withCurl = [...sessions, session('2026-03-09', [entry('Leg curl', [[10, 40], [10, 40], [10, 40]])])];
    const [bySession] = getProgressionLines(withCurl, ['Squat'], 'sets', 'session');
    expect(bySession.points).toEqual([
      { label: '2026-03-02', value: 2, isRecord: false },
      { label: '2026-03-04', value: 1, isRecord: false },
      { label: '2026-03-09', value: 2, isRecord: false },
    ]);
    const byWeek = getProgressionLines(withCurl, ['Squat', 'Leg curl'], 'sets', 'week');
    expect(byWeek.map((l) => l.label)).toEqual(['Squat', 'Leg curl', 'Total']);
    expect(byWeek[0].points.map((p) => [p.label, p.value])).toEqual([['2026-03-02', 3], ['2026-03-09', 2]]);
    expect(byWeek[2].points.map((p) => [p.label, p.value])).toEqual([['2026-03-02', 3], ['2026-03-09', 5]]);
  });

  it('décomposition : une courbe de poids par nombre de reps', () => {
    const lines = getProgressionLines(sessions, ['Squat'], 'weight', 'session');
    expect(lines.map((l) => l.label)).toEqual(['Squat 5 reps', 'Squat 8 reps']);
    expect(lines[0].points.map((p) => p.value)).toEqual([100, 102.5, 100]);
  });

  it('décomposition : une courbe de reps par poids', () => {
    const lines = getProgressionLines(sessions, ['Squat'], 'reps', 'session');
    expect(lines.map((l) => l.label)).toEqual(['Squat 90kg', 'Squat 95kg', 'Squat 100kg', 'Squat 102.5kg']);
  });

  it('mergeProgressionLines aligne les courbes par libellé', () => {
    const lines = getProgressionLines(sessions, ['Squat'], 'weight', 'session');
    const merged = mergeProgressionLines(lines);
    expect(merged[0]).toEqual({
      label: '2026-03-02',
      'Squat__5': 100,
      'Squat__5__record': true,
      'Squat__8': 90,
      'Squat__8__record': true,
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

  it('groupSessionsIntoCycleRows coupe à la taille du cycle', () => {
    const s = (date: string, programId?: string) => session(date, [], { programId });
    const rows = groupSessionsIntoCycleRows(
      [s('2026-06-01', 'p1'), s('2026-06-02', 'p1'), s('2026-06-03', 'p1'), s('2026-06-04'), s('2026-06-05', 'p1')],
      [program],
    );
    expect(rows.map((r) => r.map((x) => x.date.slice(-2)))).toEqual([['01', '02'], ['03'], ['04'], ['05']]);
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

describe('volume par semaine', () => {
  const groups = { Squat: 'Quadriceps' as const, Rowing: 'Dos' as const };
  const sessions = [
    session('2026-11-30', [entry('Squat', [[5, 100], [5, 100], [5, 100]])]), // il y a 1 semaine
    session('2026-12-07', [entry('Squat', [[5, 100]]), entry('Rowing', [[10, 60], [10, 60]])]), // lundi courant
    session('2026-12-10', [entry('Dips', [[10, 0]])]), // sans groupe
    session('2026-10-01', [entry('Squat', [[5, 100]])]), // trop ancien : ignoré
  ];

  it('compte les séries par groupe et par semaine, semaine en cours en dernier', () => {
    const h = getWeeklyVolumeHistory(sessions, groups, 3, '2026-12-10');
    expect(h.weeks).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    expect(h.byGroup.get('Quadriceps')).toEqual([0, 3, 1]);
    expect(h.byGroup.get('Dos')).toEqual([0, 0, 2]);
    expect(h.ungroupedSets).toEqual([0, 0, 1]);
  });
});
