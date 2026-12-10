/** Nombre à la française : 67.5 → « 67,5 ». */
export function formatDecimal(n: number): string {
  return String(n).replace('.', ',');
}

/** Croix entre poids et reps (ou sets et reps), entourée d'espaces fines insécables. */
export const TIMES = ' × ';

/** Un poids et ses reps, partout dans l'app : « 67,5kg × 8 » ou « 67,5kg × 8-8-6 ». */
export function formatWeightReps(weightKg: number, reps: number | number[]): string {
  return `${formatDecimal(weightKg)}kg${TIMES}${Array.isArray(reps) ? reps.join('-') : reps}`;
}
