import { describe, expect, it } from 'vitest';
import { effortOf, isEffort } from './effort';

describe('effort', () => {
  it("n'accepte que les valeurs de la liste", () => {
    expect(isEffort('BF')).toBe(true);
    expect(isEffort('MF')).toBe(true);
    expect(isEffort('3+RIR')).toBe(true);
    expect(isEffort('4RIR')).toBe(false);
    expect(isEffort(2)).toBe(false);
  });

  it('lit le nouvel effort, sinon convertit un ancien RIR chiffré', () => {
    expect(effortOf({ targetEffort: 'TF' })).toBe('TF');
    expect(effortOf({ targetEffort: 'TF', targetRIR: 2 })).toBe('TF');
    expect(effortOf({ targetRIR: 0 })).toBe('0RIR');
    expect(effortOf({ targetRIR: 2 })).toBe('2RIR');
    expect(effortOf({ targetRIR: 5 })).toBe('3+RIR');
    expect(effortOf({ targetRIR: -1 })).toBeUndefined();
    expect(effortOf({})).toBeUndefined();
  });
});
