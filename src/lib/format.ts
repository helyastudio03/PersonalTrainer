/** Nombre à la française : 67.5 → « 67,5 ». */
export function formatDecimal(n: number): string {
  return String(n).replace('.', ',');
}
