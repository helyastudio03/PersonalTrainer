import { describe, expect, it } from 'vitest';
import { buildTimelineWheels, dateForWheel, distinctDatesDesc, weekOf } from './sessionTimeline';

const dates = distinctDatesDesc([
  '2026-12-10',
  '2026-12-08',
  '2026-12-01', // mardi, semaine du lundi 30/11
  '2026-11-30',
  '2026-11-26',
  '2026-11-26',
  '2025-06-15',
]);

describe('weekOf', () => {
  it('renvoie le lundi de la semaine', () => {
    expect(weekOf('2026-12-10')).toBe('2026-12-07'); // jeudi
    expect(weekOf('2026-12-07')).toBe('2026-12-07'); // lundi
    expect(weekOf('2026-12-13')).toBe('2026-12-07'); // dimanche
    expect(weekOf('2026-12-01')).toBe('2026-11-30'); // à cheval sur deux mois
  });
});

describe('buildTimelineWheels', () => {
  it('dédoublonne et trie les dates de la plus récente à la plus ancienne', () => {
    expect(dates).toEqual(['2026-12-10', '2026-12-08', '2026-12-01', '2026-11-30', '2026-11-26', '2025-06-15']);
  });

  it('ne propose que les valeurs où il y a des séances, la plus récente en premier', () => {
    const w = buildTimelineWheels(dates, '2026-12-10');
    expect(w.years.map((o) => o.value)).toEqual(['2026', '2025']);
    expect(w.months.map((o) => o.label)).toEqual(['décembre', 'novembre']);
    expect(w.weeks.map((o) => o.label)).toEqual(['sem. 07/12', 'sem. 30/11']);
    expect(w.days.map((o) => o.label)).toEqual(['jeu. 10', 'mar. 8']);
    expect([w.year, w.month, w.week, w.day]).toEqual(['2026', '2026-12', '2026-12-07', '2026-12-10']);
  });

  it("limite les jours d'une semaine à cheval au mois sélectionné", () => {
    expect(buildTimelineWheels(dates, '2026-12-01').days.map((o) => o.value)).toEqual(['2026-12-01']);
    expect(buildTimelineWheels(dates, '2026-11-30').days.map((o) => o.value)).toEqual(['2026-11-30']);
  });
});

describe('dateForWheel', () => {
  it('choisit la date la plus récente de la valeur visée', () => {
    expect(dateForWheel(dates, '2026-12-10', 'year', '2025')).toBe('2025-06-15');
    expect(dateForWheel(dates, '2026-12-10', 'month', '2026-11')).toBe('2026-11-30');
    expect(dateForWheel(dates, '2026-12-10', 'week', '2026-11-30')).toBe('2026-12-01');
    expect(dateForWheel(dates, '2026-11-26', 'week', '2026-11-30')).toBe('2026-11-30');
    expect(dateForWheel(dates, '2026-12-10', 'day', '2026-12-08')).toBe('2026-12-08');
  });

  it('garde la sélection si la valeur est inconnue', () => {
    expect(dateForWheel(dates, '2026-12-10', 'year', '2024')).toBe('2026-12-10');
  });
});
