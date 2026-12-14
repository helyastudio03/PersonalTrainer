import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CORRUPT_BACKUP_KEY, STORAGE_KEY, loadData, parseAppData, saveData } from './storage';

class MemoryStorage {
  items = new Map<string, string>();
  failWrites = false;
  getItem(k: string) {
    return this.items.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.failWrites) throw new DOMException('quota', 'QuotaExceededError');
    this.items.set(k, v);
  }
}

let store: MemoryStorage;
beforeEach(() => {
  store = new MemoryStorage();
  (globalThis as { localStorage?: unknown }).localStorage = store;
});
afterEach(() => {
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

describe('stockage', () => {
  it('données vides au premier lancement', () => {
    expect(loadData()).toEqual({ programs: [], strengthSessions: [] });
  });

  it('relit ce qui a été enregistré', () => {
    const data = { programs: [], strengthSessions: [], activeProgramId: 'p1', exerciseMuscleGroups: { dips: 'Triceps' as const } };
    expect(saveData(data)).toBe(true);
    expect(loadData()).toEqual(data);
  });

  it('charge un ancien enregistrement sans groupes manuels', () => {
    store.items.set(STORAGE_KEY, JSON.stringify({ programs: [], strengthSessions: [] }));
    expect(loadData().exerciseMuscleGroups).toEqual({});
  });

  it('met de côté des données illisibles au lieu de les perdre', () => {
    store.items.set(STORAGE_KEY, '{ cassé');
    expect(loadData()).toEqual({ programs: [], strengthSessions: [] });
    expect(store.items.get(CORRUPT_BACKUP_KEY)).toBe('{ cassé');
  });

  it('signale un échec d\'enregistrement sans planter', () => {
    store.failWrites = true;
    expect(saveData({ programs: [], strengthSessions: [] })).toBe(false);
  });

  it('fonctionne sans localStorage', () => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
    expect(loadData()).toEqual({ programs: [], strengthSessions: [] });
    expect(saveData({ programs: [], strengthSessions: [] })).toBe(false);
  });
});

describe('parseAppData (import)', () => {
  it('refuse ce qui n\'est pas un export', () => {
    expect(parseAppData(null)).toBeNull();
    expect(parseAppData('texte')).toBeNull();
    expect(parseAppData({ programs: 'x' })).toBeNull();
  });

  it('accepte l\'export réel du dépôt (programme.json)', () => {
    const raw = JSON.parse(readFileSync('programme.json', 'utf8'));
    const data = parseAppData(raw)!;
    expect(data.programs).toHaveLength(1);
    expect(data.strengthSessions).toHaveLength(raw.strengthSessions.length);
    expect(data.activeProgramId).toBe(raw.activeProgramId);
  });
});
