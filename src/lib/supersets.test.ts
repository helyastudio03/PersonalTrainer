import { describe, expect, it } from 'vitest';
import {
  isLinkedWithNext,
  linkWithNext,
  moveBlock,
  neighbourBlockId,
  normalizeProgramSupersets,
  supersetBlocks,
  unlinkFromNext,
} from './supersets';
import {
  markCurrentSetDone,
  markSetDone,
  newDraft,
  supersetNextExercise,
  exercisesToSave,
} from './sessionDraft';
import type { StrengthExerciseEntry } from '../types';

const t = (id: string, dayId = 'd1', supersetId?: string) => ({ id, dayId, ...(supersetId ? { supersetId } : {}) });
const ids = (list: { id: string }[]) => list.map((x) => x.id).join('');
const groups = (list: { id: string; supersetId?: string }[]) =>
  supersetBlocks(list)
    .map((b) => b.map((x) => x.id).join(''))
    .join(' ');

describe('liaison en superset', () => {
  it('lie deux exercices voisins, puis un troisième', () => {
    let list = [t('A'), t('B'), t('C'), t('D')];
    list = linkWithNext(list, 'A');
    expect(groups(list)).toBe('AB C D');
    list = linkWithNext(list, 'B');
    expect(groups(list)).toBe('ABC D');
    expect(isLinkedWithNext(list, 'B')).toBe(true);
    expect(isLinkedWithNext(list, 'C')).toBe(false);
  });

  it('fusionne deux supersets voisins', () => {
    const list = linkWithNext([t('A', 'd1', 'x'), t('B', 'd1', 'x'), t('C', 'd1', 'y'), t('D', 'd1', 'y')], 'B');
    expect(groups(list)).toBe('ABCD');
  });

  it("ne lie pas au-delà du jour", () => {
    const list = [t('A'), t('B', 'd2')];
    expect(linkWithNext(list, 'A')).toBe(list);
  });

  it('délier coupe le superset ; un exercice resté seul perd son superset', () => {
    const list = unlinkFromNext([t('A', 'd1', 'x'), t('B', 'd1', 'x'), t('C', 'd1', 'x')], 'A');
    expect(groups(list)).toBe('A BC');
    expect(list[0].supersetId).toBeUndefined();
    expect(list[1].supersetId).toBe(list[2].supersetId);
    expect(groups(unlinkFromNext(list, 'B'))).toBe('A B C');
  });

  it("retirer un exercice d'un superset de deux défait le superset", () => {
    const list = normalizeProgramSupersets([t('A', 'd1', 'x'), t('C')]);
    expect(list[0].supersetId).toBeUndefined();
  });
});

describe('déplacement', () => {
  const list = [t('A'), t('B', 'd1', 'x'), t('C', 'd1', 'x'), t('Z', 'd2'), t('D')];

  it('un superset se déplace en bloc', () => {
    expect(ids(moveBlock(list, 'C', 'A'))).toBe('BCAZD');
    expect(ids(moveBlock(list, 'B', 'D'))).toBe('ADBZC'); // Z (autre jour) garde sa place
  });

  it("un exercice passe par-dessus un superset sans le couper", () => {
    expect(ids(moveBlock(list, 'A', 'B'))).toBe('BCAZD');
    expect(ids(moveBlock(list, 'D', 'C'))).toBe('ADBZC');
  });

  it("rien ne bouge à l'intérieur d'un même superset ou vers un autre jour", () => {
    expect(moveBlock(list, 'B', 'C')).toBe(list);
    expect(moveBlock(list, 'A', 'Z')).toBe(list);
  });

  it('flèches : le bloc voisin', () => {
    expect(neighbourBlockId(list, 'A', 1)).toBe('B');
    expect(neighbourBlockId(list, 'C', 1)).toBe('D');
    expect(neighbourBlockId(list, 'D', -1)).toBe('B');
    expect(neighbourBlockId(list, 'A', -1)).toBeUndefined();
  });
});

describe('séance en superset', () => {
  const ex = (id: string, sets: number, supersetId?: string): StrengthExerciseEntry => ({
    id,
    exerciseName: id,
    sets: Array.from({ length: sets }, (_, i) => ({ id: `${id}${i + 1}`, reps: 10, weightKg: 20 })),
    ...(supersetId ? { supersetId } : {}),
  });

  it('alterne une série de chaque, repos en fin de tour seulement', () => {
    let d = newDraft({ exercises: [ex('A', 2, 's'), ex('B', 2, 's'), ex('C', 1)], activeExerciseId: 'A' });
    expect(supersetNextExercise(d, 'A', 'A1')?.id).toBe('B');
    d = markCurrentSetDone(d);
    expect(d.activeExerciseId).toBe('B');
    expect(supersetNextExercise(d, 'B', 'B1')).toBeUndefined(); // fin du tour : repos
    d = markCurrentSetDone(d);
    expect(d.activeExerciseId).toBe('A');
    d = markCurrentSetDone(d);
    expect(d.activeExerciseId).toBe('B');
    d = markCurrentSetDone(d);
    expect(d.activeExerciseId).toBe('C');
    expect(d.doneSetIds).toEqual(['A1', 'B1', 'A2', 'B2']);
  });

  it("quand un exercice du superset a moins de séries, on continue avec l'autre", () => {
    let d = newDraft({ exercises: [ex('A', 1, 's'), ex('B', 2, 's')], activeExerciseId: 'A' });
    d = markSetDone(d, 'A', 'A1');
    d = markSetDone(d, 'B', 'B1');
    expect(d.activeExerciseId).toBe('B');
    expect(supersetNextExercise(d, 'B', 'B2')).toBeUndefined();
  });

  it('hors superset : rien ne change', () => {
    let d = newDraft({ exercises: [ex('A', 2), ex('B', 1)], activeExerciseId: 'A' });
    expect(supersetNextExercise(d, 'A', 'A1')).toBeUndefined();
    d = markCurrentSetDone(d);
    expect(d.activeExerciseId).toBe('A');
    d = markCurrentSetDone(d);
    expect(d.activeExerciseId).toBe('B');
  });

  it("à l'enregistrement, un superset dont il ne reste qu'un exercice est défait", () => {
    const d = newDraft({ exercises: [ex('A', 1, 's'), { ...ex('B', 1, 's'), sets: [] }] });
    expect(exercisesToSave(d)).toEqual([{ ...ex('A', 1) }]);
  });
});
