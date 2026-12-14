import { describe, expect, it } from 'vitest';
import { entry, session } from '../test/fixtures';
import {
  addDraftSet,
  DRAFT_KEY,
  exercisesToSave,
  hasEnteredValues,
  isSuggested,
  markAllSuggested,
  loadDraft,
  markCurrentSetDone,
  newDraft,
  parseDecimalInput,
  parseDraft,
  prefillFromHistory,
  saveDraft,
  toggleSetDone,
  updateDraftSet,
} from './sessionDraft';
import { clampRestSeconds, formatRest, loadRestSeconds, saveRestSeconds } from './restTimer';

class MemoryStorage {
  items = new Map<string, string>();
  getItem(k: string) {
    return this.items.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.items.set(k, v);
  }
  removeItem(k: string) {
    this.items.delete(k);
  }
}
const asStorage = (m: MemoryStorage) => m as unknown as Storage;

describe('saisie des nombres au téléphone', () => {
  it('accepte la virgule et le point', () => {
    expect(parseDecimalInput('62,5')).toBe(62.5);
    expect(parseDecimalInput('62.5')).toBe(62.5);
    expect(parseDecimalInput('62,')).toBe(62);
    expect(parseDecimalInput(' 80 ')).toBe(80);
  });
  it('un champ vidé vaut 0', () => {
    expect(parseDecimalInput('')).toBe(0);
  });
  it('refuse le texte, les négatifs, et les décimales pour les répétitions', () => {
    expect(parseDecimalInput('abc')).toBeNull();
    expect(parseDecimalInput('-5')).toBeNull();
    expect(parseDecimalInput('8,5', false)).toBeNull();
    expect(parseDecimalInput('8', false)).toBe(8);
  });
});

describe('« Série faite »', () => {
  const draftWith = () => {
    const a = entry('Squat', [[0, 0], [0, 0]]);
    const b = entry('Leg Curl', [[0, 0]]);
    return { draft: newDraft({ exercises: [a, b] }), a, b };
  };

  it('coche les séries dans l’ordre puis passe à l’exercice suivant', () => {
    const { draft, a, b } = draftWith();
    const d1 = markCurrentSetDone(draft);
    expect(d1.doneSetIds).toEqual([a.sets[0].id]);
    expect(d1.activeExerciseId).toBe(a.id);
    const d2 = markCurrentSetDone(d1);
    expect(d2.doneSetIds).toEqual([a.sets[0].id, a.sets[1].id]);
    expect(d2.activeExerciseId).toBe(b.id);
    const d3 = markCurrentSetDone(d2);
    expect(d3.doneSetIds).toHaveLength(3);
    expect(d3.activeExerciseId).toBe(b.id);
  });

  it('revient à un exercice laissé de côté plus haut', () => {
    const { draft, a, b } = draftWith();
    const d = markCurrentSetDone({ ...draft, activeExerciseId: b.id });
    expect(d.activeExerciseId).toBe(a.id);
  });

  it('une série décochée redevient la série en cours', () => {
    const { draft, a } = draftWith();
    const d = toggleSetDone(markCurrentSetDone(draft), a.sets[0].id);
    expect(d.doneSetIds).toEqual([]);
    expect(markCurrentSetDone(d).doneSetIds).toEqual([a.sets[0].id]);
  });

  it('ne touche pas aux valeurs saisies', () => {
    const a = entry('Squat', [[8, 100]]);
    const d = markCurrentSetDone(newDraft({ exercises: [a] }));
    expect(d.exercises).toEqual([a]);
  });
});

describe('brouillon de séance', () => {
  it('est retrouvé après rechargement, puis effacé', () => {
    const store = new MemoryStorage();
    const draft = newDraft({ name: 'Limbs 1', exercises: [entry('Squat', [[8, 100]])], doneSetIds: ['x'] });
    saveDraft(draft, asStorage(store));
    expect(loadDraft(asStorage(store))).toEqual(draft);
    saveDraft(null, asStorage(store));
    expect(store.items.has(DRAFT_KEY)).toBe(false);
    expect(loadDraft(asStorage(store))).toBeNull();
  });

  it('ignore un brouillon illisible', () => {
    const store = new MemoryStorage();
    store.setItem(DRAFT_KEY, '{oops');
    expect(loadDraft(asStorage(store))).toBeNull();
    expect(parseDraft({ date: '2026-01-01' })).toBeNull();
  });

  it('détecte si des valeurs ont été saisies', () => {
    expect(hasEnteredValues(newDraft({ exercises: [entry('Squat', [[0, 0]])] }))).toBe(false);
    expect(hasEnteredValues(newDraft({ exercises: [entry('Squat', [[0, 20]])] }))).toBe(true);
  });
});

describe('pré-remplissage avec la dernière fois', () => {
  const history = [
    session('2026-11-01', [entry('Squat', [[5, 90]])]),
    session('2026-11-08', [entry('Squat', [[6, 100], [5, 100]])]),
  ];
  const fresh = () => {
    const squat = entry('Squat', [[0, 0], [0, 0], [0, 0]]);
    const curl = entry('Leg Curl', [[0, 0]]);
    return { draft: newDraft({ exercises: [squat, curl] }), squat, curl };
  };

  it('reprend la dernière séance série par série, puis la dernière série', () => {
    const { draft, squat, curl } = fresh();
    const d = prefillFromHistory(draft, history);
    expect(d.exercises[0].sets.map((s) => [s.reps, s.weightKg])).toEqual([[6, 100], [5, 100], [5, 100]]);
    expect(d.exercises[1].sets[0]).toMatchObject({ reps: 0, weightKg: 0 }); // jamais fait : rien à proposer
    expect(squat.sets.every((s) => isSuggested(d, s.id))).toBe(true);
    expect(isSuggested(d, curl.sets[0].id)).toBe(false);
  });

  it("une suggestion n'est ni une saisie ni enregistrée tant qu'elle n'est pas confirmée", () => {
    const { draft } = fresh();
    const d = prefillFromHistory(draft, history);
    expect(hasEnteredValues(d)).toBe(false);
    expect(exercisesToSave(d)).toEqual([]);
  });

  it('cocher ou modifier une série la confirme ; une série sautée reste hors séance', () => {
    const { draft, squat } = fresh();
    let d = prefillFromHistory(draft, history);
    d = markCurrentSetDone(d); // série 1 faite telle quelle
    d = updateDraftSet(d, squat.id, squat.sets[1].id, { weightKg: 102.5 }); // série 2 modifiée
    expect(isSuggested(d, squat.sets[0].id)).toBe(false);
    expect(isSuggested(d, squat.sets[1].id)).toBe(false);
    expect(isSuggested(d, squat.sets[2].id)).toBe(true);
    expect(hasEnteredValues(d)).toBe(true);
    const saved = exercisesToSave(d);
    expect(saved).toHaveLength(1);
    expect(saved[0].sets.map((s) => [s.reps, s.weightKg])).toEqual([[6, 100], [5, 102.5]]);
  });

  it("l'effort d'un set est enregistré, et n'est jamais repris de la dernière fois", () => {
    const { draft, squat } = fresh();
    let d = prefillFromHistory(draft, history);
    expect(d.exercises[0].sets.every((s) => s.effort === undefined)).toBe(true);
    d = markCurrentSetDone(d);
    d = updateDraftSet(d, squat.id, squat.sets[0].id, { effort: 'MF' });
    expect(exercisesToSave(d)[0].sets[0]).toMatchObject({ reps: 6, weightKg: 100, effort: 'MF' });
  });

  it('décocher une série pré-remplie la remet en suggestion', () => {
    const { draft, squat } = fresh();
    const d = toggleSetDone(toggleSetDone(prefillFromHistory(draft, history), squat.sets[0].id), squat.sets[0].id);
    expect(isSuggested(d, squat.sets[0].id)).toBe(true);
  });

  it('ne remplace jamais une valeur saisie', () => {
    const squat = entry('Squat', [[8, 80], [0, 0]]);
    const d = prefillFromHistory(newDraft({ exercises: [squat] }), history);
    expect(d.exercises[0].sets.map((s) => [s.reps, s.weightKg])).toEqual([[8, 80], [5, 100]]);
    expect(isSuggested(d, squat.sets[0].id)).toBe(false);
  });

  it('+ Série propose les valeurs de la série précédente, ou de la dernière fois', () => {
    const squat = entry('Squat', [[7, 95]]);
    let d = addDraftSet(newDraft({ exercises: [squat] }), squat.id, history);
    expect(d.exercises[0].sets[1]).toMatchObject({ reps: 7, weightKg: 95 });
    expect(isSuggested(d, d.exercises[0].sets[1].id)).toBe(true);
    const empty = entry('Squat', []);
    d = addDraftSet(newDraft({ exercises: [empty] }), empty.id, history);
    expect(d.exercises[0].sets[0]).toMatchObject({ reps: 6, weightKg: 100 });
    const unknown = entry('Nouveau', []);
    d = addDraftSet(newDraft({ exercises: [unknown] }), unknown.id, history);
    expect(d.exercises[0].sets[0]).toMatchObject({ reps: 0, weightKg: 0 });
    expect(d.suggestedSetIds).toEqual([]);
  });

  it('« Refaire » : les valeurs reprises sont des suggestions', () => {
    const squat = entry('Squat', [[5, 100]]);
    const d = markAllSuggested(newDraft({ exercises: [squat] }));
    expect(exercisesToSave(d)).toEqual([]);
  });

  it('le brouillon garde suggestions et minuteur après rechargement', () => {
    const { draft } = fresh();
    const d = { ...prefillFromHistory(draft, history), restEndsAt: 1_800_000_000_000 };
    const parsed = parseDraft(JSON.parse(JSON.stringify(d)))!;
    expect(parsed.suggestedSetIds).toEqual(d.suggestedSetIds);
    expect(parsed.restEndsAt).toBe(1_800_000_000_000);
    expect(parseDraft({ ...JSON.parse(JSON.stringify(draft)), suggestedSetIds: undefined })!.suggestedSetIds).toEqual([]);
  });
});

describe('minuteur de repos', () => {
  it('affiche minutes:secondes en arrondissant à la seconde supérieure', () => {
    expect(formatRest(120_000)).toBe('2:00');
    expect(formatRest(90_500)).toBe('1:31');
    expect(formatRest(4_000)).toBe('0:04');
    expect(formatRest(-500)).toBe('0:00');
  });

  it('retient la durée choisie, bornée entre 15 s et 10 min', () => {
    const storage = asStorage(new MemoryStorage());
    expect(loadRestSeconds(storage)).toBe(120);
    saveRestSeconds(135, storage);
    expect(loadRestSeconds(storage)).toBe(135);
    saveRestSeconds(5, storage);
    expect(loadRestSeconds(storage)).toBe(15);
    expect(clampRestSeconds(9999)).toBe(600);
  });
});
