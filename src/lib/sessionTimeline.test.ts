import { describe, expect, it } from 'vitest';
import { buildTimelineWheels, dateForWheel, distinctDatesDesc } from './sessionTimeline';

const dates = distinctDatesDesc([
  '2026-12-10',
  '2026-12-08',
  '2026-12-01',
  '2026-11-30',
  '2026-11-26',
  '2026-11-26',
  '2025-06-15',
]);

describe('buildTimelineWheels', () => {
  it('dédoublonne et trie les dates de la plus récente à la plus ancienne', () => {
    expect(dates).toEqual(['2026-12-10', '2026-12-08', '2026-12-01', '2026-11-30', '2026-11-26', '2025-06-15']);
  });

  it('ne propose que les valeurs où il y a des séances, la plus récente en premier', () => {
    const w = buildTimelineWheels(dates, '2026-12-10');
    expect(w.years.map((o) => o.value)).toEqual(['2026', '2025']);
    expect(w.months.map((o) => o.label)).toEqual(['décembre', 'novembre']);
    expect(w.days.map((o) => o.label)).toEqual(['jeu. 10', 'mar. 8', 'mar. 1']);
    expect([w.year, w.month, w.day]).toEqual(['2026', '2026-12', '2026-12-10']);
  });

  it('ajoute le nom de la séance après le jour', () => {
    const w = buildTimelineWheels(dates, '2026-12-10', { '2026-12-10': 'Torso 2' });
    expect(w.days.map((o) => o.label)).toEqual(['jeu. 10 · Torso 2', 'mar. 8', 'mar. 1']);
  });

  it('les jours proposés sont ceux du mois sélectionné', () => {
    expect(buildTimelineWheels(dates, '2026-11-26').days.map((o) => o.value)).toEqual(['2026-11-30', '2026-11-26']);
  });
});

describe('dateForWheel', () => {
  it('choisit la date la plus récente de la valeur visée', () => {
    expect(dateForWheel(dates, '2026-12-10', 'year', '2025')).toBe('2025-06-15');
    expect(dateForWheel(dates, '2026-12-10', 'month', '2026-11')).toBe('2026-11-30');
    expect(dateForWheel(dates, '2026-12-10', 'day', '2026-12-08')).toBe('2026-12-08');
  });

  it('garde la sélection si la valeur est inconnue', () => {
    expect(dateForWheel(dates, '2026-12-10', 'year', '2024')).toBe('2026-12-10');
  });
});
