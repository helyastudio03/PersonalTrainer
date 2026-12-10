import { describe, expect, it } from 'vitest';
import type { AppData, Program } from '../types';
import { entry, session } from '../test/fixtures';
import { applyCloud, diffForCloud, isCloudEmpty, mergeFirstSync, settingsOf } from './cloudSync';
import type { CloudState } from './cloudSync';

const program = (id: string, createdAt: string): Program => ({ id, name: id, createdAt, days: [], strengthTargets: [] });

const s1 = session('2026-07-01', [entry('Squat', [[5, 100]])]);
const s2 = session('2026-07-03', [entry('Dips', [[10, 0]])]);
const s3 = session('2026-07-02', [entry('Rowing', [[8, 60]])]);

const local: AppData = {
  programs: [program('p1', '2026-01-01')],
  strengthSessions: [s1, s2],
  activeProgramId: 'p1',
  exerciseMuscleGroups: { dips: 'Triceps' },
};

const cloudOf = (data: AppData): CloudState => ({
  settings: settingsOf(data),
  programs: new Map(data.programs.map((p) => [p.id, p])),
  sessions: new Map(data.strengthSessions.map((s) => [s.id, s])),
});

const empty: CloudState = { settings: null, programs: new Map(), sessions: new Map() };

describe('envoi vers le stockage en ligne', () => {
  it('premier envoi : réglages + un document par programme et par séance', () => {
    const ops = diffForCloud(null, local);
    expect(ops.map((o) => (o.kind === 'settings' ? 'settings' : `${o.kind} ${o.collection}/${o.id}`))).toEqual([
      'settings',
      'set programs/p1',
      `set sessions/${s1.id}`,
      `set sessions/${s2.id}`,
    ]);
  });

  it("n'écrit que ce qui a changé", () => {
    const edited = { ...s2, name: 'Push' };
    const next: AppData = { ...local, strengthSessions: [s1, edited, s3] };
    const ops = diffForCloud(local, next);
    expect(ops).toEqual([
      { kind: 'set', collection: 'sessions', id: s2.id, body: JSON.parse(JSON.stringify(edited)) },
      { kind: 'set', collection: 'sessions', id: s3.id, body: JSON.parse(JSON.stringify(s3)) },
    ]);
  });

  it('supprime les éléments retirés et suit les réglages', () => {
    const next: AppData = { ...local, strengthSessions: [s1], activeProgramId: undefined };
    expect(diffForCloud(local, next)).toEqual([
      { kind: 'settings', body: { exerciseMuscleGroups: { dips: 'Triceps' } } },
      { kind: 'delete', collection: 'sessions', id: s2.id },
    ]);
  });

  it('rien à écrire si rien ne change', () => {
    expect(diffForCloud(local, JSON.parse(JSON.stringify(local)))).toEqual([]);
  });
});

describe('réception depuis le stockage en ligne', () => {
  it("garde l'ordre local, ajoute les nouvelles séances, retire les supprimées", () => {
    const cloud = cloudOf({ ...local, strengthSessions: [s2, s3] });
    const next = applyCloud(local, cloud);
    expect(next.strengthSessions.map((s) => s.id)).toEqual([s2.id, s3.id]);
    expect(next.strengthSessions[0]).toBe(s2); // élément inchangé : même objet
  });

  it('renvoie le même objet si rien ne change (pas de rendu inutile)', () => {
    expect(applyCloud(local, cloudOf(local))).toBe(local);
  });

  it('applique les réglages en ligne', () => {
    const cloud = { ...cloudOf(local), settings: { activeProgramId: undefined, exerciseMuscleGroups: {} } };
    const next = applyCloud(local, cloud);
    expect(next.activeProgramId).toBeUndefined();
    expect(next.exerciseMuscleGroups).toEqual({});
  });
});

describe('première synchronisation d\'un appareil', () => {
  it('stockage en ligne vide', () => {
    expect(isCloudEmpty(empty)).toBe(true);
    expect(mergeFirstSync(local, empty)).toBe(local);
  });

  it('nouvel appareil sans données : récupère tout', () => {
    const blank: AppData = { programs: [], strengthSessions: [] };
    const next = mergeFirstSync(blank, cloudOf(local));
    expect(next.programs).toEqual(local.programs);
    expect(next.strengthSessions.map((s) => s.id)).toEqual([s1.id, s2.id]);
    expect(next.activeProgramId).toBe('p1');
  });

  it('appareil avec ses propres séances : réunion sans perte, version en ligne prioritaire', () => {
    const cloudS1 = { ...s1, name: 'version en ligne' };
    const cloud = cloudOf({ ...local, strengthSessions: [cloudS1, s3] });
    const next = mergeFirstSync(local, cloud);
    expect(next.strengthSessions.map((s) => s.id).sort()).toEqual([s1.id, s2.id, s3.id].sort());
    expect(next.strengthSessions.find((s) => s.id === s1.id)!.name).toBe('version en ligne');
    // ce qui manque en ligne sera envoyé
    expect(diffForCloud(applyCloud(local, cloud), next).map((o) => (o.kind === 'set' ? o.id : o.kind))).toEqual([s2.id]);
  });

  it("un appareil vide synchronisé en premier n'efface pas le programme actif ni les groupes", () => {
    const blank: AppData = { programs: [], strengthSessions: [] };
    const cloud: CloudState = { ...empty, settings: settingsOf(blank) }; // écrit par l'appareil vide
    const next = mergeFirstSync(local, cloud);
    expect(next.activeProgramId).toBe('p1');
    expect(next.exerciseMuscleGroups).toEqual({ dips: 'Triceps' });
    expect(diffForCloud(applyCloud(local, cloud), next)[0]).toEqual({
      kind: 'settings',
      body: { activeProgramId: 'p1', exerciseMuscleGroups: { dips: 'Triceps' } },
    });
  });
});
