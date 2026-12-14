// Navigation dans l'historique des séances par « roulettes » :
// année / mois / jour. Chaque roulette ne propose que les valeurs
// où il y a au moins une séance, la plus récente en premier.
//
// L'état de navigation se résume à une date sélectionnée (aaaa-mm-jj) : les
// trois roulettes en découlent, et tourner une roulette choisit la date la
// plus récente de la valeur visée.

export interface WheelOption {
  value: string;
  label: string;
}

const MONTHS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];
const WEEKDAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

export const yearOf = (date: string) => date.slice(0, 4);
export const monthOf = (date: string) => date.slice(0, 7);

/** Dates distinctes, de la plus récente à la plus ancienne. */
export function distinctDatesDesc(dates: string[]): string[] {
  return [...new Set(dates)].sort((a, b) => b.localeCompare(a));
}

export interface TimelineWheels {
  years: WheelOption[];
  months: WheelOption[];
  days: WheelOption[];
  // Valeur de chaque roulette pour la date sélectionnée.
  year: string;
  month: string;
  day: string;
}

function uniqueBy(dates: string[], key: (d: string) => string): string[] {
  return [...new Set(dates.map(key))];
}

/**
 * Options des trois roulettes pour la date sélectionnée. Les jours sont
 * ceux du mois sélectionné. `datesDesc` doit venir de distinctDatesDesc et contenir `selected`.
 */
export function buildTimelineWheels(
  datesDesc: string[],
  selected: string,
  // Nom de la séance de chaque date (« Torso 2 »), ajouté après le jour.
  namesByDate: Record<string, string> = {},
): TimelineWheels {
  const year = yearOf(selected);
  const month = monthOf(selected);
  const inYear = datesDesc.filter((d) => yearOf(d) === year);
  const inMonth = inYear.filter((d) => monthOf(d) === month);
  return {
    years: uniqueBy(datesDesc, yearOf).map((y) => ({ value: y, label: y })),
    months: uniqueBy(inYear, monthOf).map((m) => ({ value: m, label: MONTHS[Number(m.slice(5, 7)) - 1] })),
    days: inMonth.map((d) => ({
      value: d,
      label: `${WEEKDAYS[new Date(`${d}T00:00:00`).getDay()]} ${Number(d.slice(8, 10))}${
        namesByDate[d] ? ` · ${namesByDate[d]}` : ''
      }`,
    })),
    year,
    month,
    day: selected,
  };
}

export type TimelineWheel = 'year' | 'month' | 'day';

/**
 * Date à sélectionner quand une roulette passe sur `value` : la plus récente
 * qui correspond.
 */
export function dateForWheel(
  datesDesc: string[],
  selected: string,
  wheel: TimelineWheel,
  value: string,
): string {
  const match = datesDesc.find((d) => {
    switch (wheel) {
      case 'year':
        return yearOf(d) === value;
      case 'month':
        return monthOf(d) === value;
      case 'day':
        return d === value;
    }
  });
  return match ?? selected;
}
