import { describe, expect, it } from 'vitest';
import { entry, session } from '../test/fixtures';
import type { AppData, Program } from '../types';
import {
  applyProposal,
  exerciseReport,
  overview,
  proposeCompleteCurrentSet,
  proposeLogSet,
  proposeStartSession,
  resolveExerciseName,
  type AssistantContext,
  type AssistantProposal,
} from './assistant';
import { exercisesToSave, newDraft, prefillFromHistory } from './sessionDraft';

const program: Program = {
  id: 'p1',
  name: 'Upper Lower',
  createdAt: '2026-01-01T00:00:00Z',
  days: [
    { id: 'd1', name: 'Upper 1' },
    { id: 'd2', name: 'Lower 1' },
  ],
  strengthTargets: [
    { id: 't1', dayId: 'd1', exerciseName: 'Développé couché', muscleGroup: 'Pectoraux', targetSets: 2, targetRepsMin: 6, targetRepsMax: 8 },
    { id: 't2', dayId: 'd1', exerciseName: 'Rowing', muscleGroup: 'Dos', targetSets: 1, targetRepsMin: 8, targetRepsMax: 10 },
    { id: 't3', dayId: 'd2', exerciseName: 'Squat', muscleGroup: 'Quadriceps', targetSets: 3, targetRepsMin: 5, targetRepsMax: 8 },
  ],
};

const data: AppData = {
  programs: [program],
  activeProgramId: 'p1',
  strengthSessions: [
    session('2026-12-01', [entry('Squat', [[5, 100], [5, 100]])], { programId: 'p1', name: 'Lower 1' }),
    session('2026-12-08', [entry('Squat', [[6, 100], [5, 102.5]]), entry('Front Squat', [[8, 60]])], {
      programId: 'p1',
      name: 'Lower 1',
    }),
  ],
  exerciseMuscleGroups: {},
};

const ctx = (draft: AssistantContext['draft'] = null): AssistantContext => ({
  data,
  draft,
  today: '2026-12-10',
  now: 1_000_000,
});

const asProposal = (p: unknown) => p as AssistantProposal;

describe('noms d’exercices dits à voix haute', () => {
  const known = ['Développé couché', 'Front Squat', 'Squat', 'Leg Curl', 'Dumbbell Lateral Raises'];
  it('retrouve le nom malgré accents, casse et pluriel', () => {
    expect(resolveExerciseName('developpe couche', known)).toBe('Développé couché');
    expect(resolveExerciseName('SQUAT', known)).toBe('Squat');
    expect(resolveExerciseName('front squats', known)).toBe('Front Squat');
    expect(resolveExerciseName('lateral raise', known)).toBe('Dumbbell Lateral Raises');
  });
  it('ne devine pas au hasard', () => {
    expect(resolveExerciseName('tractions', known)).toBeNull();
    expect(resolveExerciseName('', known)).toBeNull();
  });
});

describe('lectures', () => {
  it('résume le programme, la prochaine séance et les dernières séances', () => {
    const o = overview(ctx());
    expect(o.programme_actif?.jours[0].exercices).toEqual(['Développé couché 2\u202f×\u202f6-8', 'Rowing 1\u202f×\u202f8-10']);
    expect(o.prochaine_seance_suggeree).toBe('Upper 1');
    expect(o.dernieres_seances[0]).toMatchObject({ date: '2026-12-08', nom: 'Lower 1' });
    expect(o.seance_en_cours).toBeNull();
  });

  it('donne l’historique et les records d’un exercice', () => {
    const r = exerciseReport(ctx(), 'squat');
    expect(r).toMatchObject({ exercice: 'Squat', nombre_de_seances: 2 });
    if (!r.records_par_groupe || !r.dernieres_fois) throw new Error('attendu un rapport');
    expect(r.records_par_groupe.map((x) => [x.poids_kg, x.series])).toEqual([[100, '6'], [100, '5-5'], [102.5, '5']]);
    expect(r.dernieres_fois[0].series).toBe('100kg × 6, 102,5kg × 5');
  });

  it('indique les exercices connus si le nom est introuvable', () => {
    const r = exerciseReport(ctx(), 'tractions');
    expect(r).toHaveProperty('erreur');
    expect((r as { exercices_connus: string[] }).exercices_connus).toContain('Squat');
  });
});

describe('propositions puis application après confirmation', () => {
  it('démarre la séance suggérée', () => {
    const p = asProposal(proposeStartSession(ctx()));
    expect(p.label).toBe('Démarrer la séance « Upper 1 »');
    const d = applyProposal(null, p, data, 0, 120)!;
    expect(d.exercises.map((e) => e.exerciseName)).toEqual(['Développé couché', 'Rowing']);
    expect(proposeStartSession(ctx(d))).toHaveProperty('erreur');
  });

  it('note une série dans la séance en cours : remplit la série à faire, la coche, lance le repos', () => {
    const draft = prefillFromHistory(applyProposal(null, asProposal(proposeStartSession(ctx())), data, 0, 120)!, data.strengthSessions);
    const p = asProposal(proposeLogSet(ctx(draft), { exercice: 'developpe couche', repetitions: 8, poids_kg: 80 }));
    expect(p.label).toBe('Développé couché — set 1 : 80kg\u202f×\u202f8');
    const d = applyProposal(draft, p, data, 1_000, 90)!;
    const bench = d.exercises[0];
    expect(bench.sets[0]).toMatchObject({ reps: 8, weightKg: 80 });
    expect(d.doneSetIds).toEqual([bench.sets[0].id]);
    expect(d.restEndsAt).toBe(1_000 + 90_000);
    expect(exercisesToSave(d)).toHaveLength(1);
    // Deuxième série, puis l'exercice est terminé : on passe au suivant.
    const p2 = asProposal(proposeLogSet(ctx(d), { exercice: 'Développé couché', repetitions: 7, poids_kg: 80 }));
    expect(p2.label).toContain('set 2');
    const d2 = applyProposal(d, p2, data, 2_000, 90)!;
    expect(d2.activeExerciseId).toBe(d2.exercises[1].id);
    // Une série de plus que prévu : ajoutée.
    const d3 = applyProposal(d2, asProposal(proposeLogSet(ctx(d2), { exercice: 'Développé couché', repetitions: 6, poids_kg: 80 })), data, 3_000, 90)!;
    expect(d3.exercises[0].sets).toHaveLength(3);
  });

  it('ajoute un exercice hors séance, et crée la séance si besoin', () => {
    const p = asProposal(proposeLogSet(ctx(), { exercice: 'Dips', repetitions: 10, poids_kg: 0 }));
    expect(p.label).toBe('Dips — set 1 : 0kg\u202f×\u202f10 (nouvelle séance)');
    const d = applyProposal(null, p, data, 0, 120)!;
    expect(d.exercises.map((e) => e.exerciseName)).toEqual(['Développé couché', 'Rowing', 'Dips']);
    expect(d.exercises[2].sets).toEqual([expect.objectContaining({ reps: 10, weightKg: 0 })]);
    // Comme « Série faite ✓ » : on revient au prochain exercice qui a du travail.
    expect(d.activeExerciseId).toBe(d.exercises[0].id);
    const blank = applyProposal(newDraft(), p, data, 0, 120)!;
    expect(blank.exercises.map((e) => e.exerciseName)).toEqual(['Dips']);
  });

  it('refuse les valeurs absurdes', () => {
    expect(proposeLogSet(ctx(), { exercice: 'Squat', repetitions: 0, poids_kg: 100 })).toHaveProperty('erreur');
    expect(proposeLogSet(ctx(), { exercice: 'Squat', repetitions: 5, poids_kg: -5 })).toHaveProperty('erreur');
    expect(proposeLogSet(ctx(), { exercice: '', repetitions: 5, poids_kg: 50 })).toHaveProperty('erreur');
  });

  it('« série faite » valide la série en cours avec ses valeurs proposées', () => {
    const draft = prefillFromHistory(
      newDraft({ exercises: [entry('Squat', [[0, 0], [0, 0]])] }),
      data.strengthSessions,
    );
    const p = asProposal(proposeCompleteCurrentSet(ctx(draft)));
    expect(p.label).toBe('Squat — set 1 fait : 100kg\u202f×\u202f6');
    const d = applyProposal(draft, p, data, 0, 60)!;
    expect(exercisesToSave(d)[0].sets).toEqual([expect.objectContaining({ reps: 6, weightKg: 100 })]);
    expect(proposeCompleteCurrentSet(ctx(null))).toHaveProperty('erreur');
    expect(proposeCompleteCurrentSet(ctx(newDraft({ exercises: [entry('Squat', [[0, 0]])] })))).toHaveProperty('erreur');
  });
});

describe('supersets', () => {
  const ss: Program = {
    ...program,
    strengthTargets: program.strengthTargets.map((t) => (t.dayId === 'd1' ? { ...t, supersetId: 's1' } : t)),
  };
  const ssData: AppData = {
    ...data,
    programs: [ss],
    strengthSessions: [
      session('2026-12-05', [entry('Développé couché', [[10, 10], [9, 10]]), entry('Rowing', [[15, 20]])], {
        programId: 'p1',
        name: 'Upper 1',
      }),
      ...data.strengthSessions,
    ],
  };
  const c = (draft: AssistantContext['draft'] = null): AssistantContext => ({ ...ctx(draft), data: ssData });

  it('le programme annonce le superset', () => {
    const o = overview(c());
    expect(o.programme_actif?.jours[0].exercices).toEqual([
      'Superset (en alternance) : Développé couché 2\u202f×\u202f6-8 + Rowing 1\u202f×\u202f8-10',
    ]);
  });

  it('« que dois-je faire » : les deux exercices du tour, avec les valeurs de la dernière fois', () => {
    const o = overview(c());
    expect(o.prochaine_seance_suggeree).toBe('Upper 1');
    expect(o.debut_prochaine_seance?.superset).toBe(true);
    expect(o.debut_prochaine_seance?.series).toEqual([
      { exercice: 'Développé couché', serie: 1, sur: 2, reps: 10, poids_kg: 10, valeurs: 'celles de la dernière fois' },
      { exercice: 'Rowing', serie: 1, sur: 1, reps: 15, poids_kg: 20, valeurs: 'celles de la dernière fois' },
    ]);
  });

  it('série notée à la voix dans un superset : pas de repos avant la fin du tour', () => {
    const p1 = asProposal(proposeLogSet(c(), { exercice: 'développé couché', repetitions: 10, poids_kg: 10 }));
    const d1 = applyProposal(null, p1, ssData, 0, 120)!;
    expect(d1.restEndsAt).toBeUndefined();
    expect(d1.exercises.find((e) => e.id === d1.activeExerciseId)?.exerciseName).toBe('Rowing');
    const p2 = asProposal(proposeLogSet(c(d1), { exercice: 'rowing', repetitions: 15, poids_kg: 20 }));
    const d2 = applyProposal(d1, p2, ssData, 0, 120)!;
    expect(d2.restEndsAt).toBe(120_000);
    expect(d2.exercises.find((e) => e.id === d2.activeExerciseId)?.exerciseName).toBe('Développé couché');
  });
});
