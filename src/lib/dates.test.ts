import { describe, expect, it } from 'vitest';
import { addDays, formatShortDate, toLocalDateString } from './dates';

describe('dates locales', () => {
  it('garde le jour local juste après minuit (heure de Paris)', () => {
    expect(toLocalDateString(new Date(2026, 11, 10, 0, 30))).toBe('2026-12-10');
    expect(toLocalDateString(new Date(2026, 6, 10, 1, 30))).toBe('2026-07-10');
  });

  it('addDays traverse mois, années et changement d\'heure', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-30', -2)).toBe('2026-03-28');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
  });
});

describe('date courte', () => {
  it('affiche jour/mois/année sur deux chiffres', () => {
    expect(formatShortDate('2026-07-30')).toBe('30/07/26');
    expect(formatShortDate('pas une date')).toBe('pas une date');
  });
});
