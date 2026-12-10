// Dates « calendrier » (aaaa-mm-jj) en heure locale.
//
// Ne pas utiliser toISOString().slice(0, 10) : il convertit en UTC, ce qui
// décale d'un jour en France entre minuit et 1 h (2 h en été), et faisait
// tomber les semaines un dimanche.

export function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayLocal(): string {
  return toLocalDateString(new Date());
}

/** Date aaaa-mm-jj décalée d'un nombre de jours (négatif pour reculer). */
export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toLocalDateString(d);
}
