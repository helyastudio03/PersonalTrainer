import { describe, expect, it } from 'vitest';
import { entry } from '../test/fixtures';
import {
  DRAFT_KEY,
  hasEnteredValues,
  loadDraft,
  markCurrentSetDone,
  newDraft,
  parseDecimalInput,
  parseDraft,
  saveDraft,
  toggleSetDone,
} from './sessionDraft';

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
