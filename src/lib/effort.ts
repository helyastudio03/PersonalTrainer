// Niveau d'effort visé sur un exercice du programme :
// BF (beyond failure) : au-delà de l'échec (reps partielles, forcées, dégressives…) ;
// MF (muscular failure) : la dernière rep ne passe pas ;
// TF (technical failure) : la rep passe, mais la technique se dégrade ;
// 0 à 3+ RIR : reps gardées en réserve.
export const EFFORTS = ['BF', 'MF', 'TF', '0RIR', '1RIR', '2RIR', '3+RIR'] as const;
export type Effort = (typeof EFFORTS)[number];

export function isEffort(value: unknown): value is Effort {
  return typeof value === 'string' && (EFFORTS as readonly string[]).includes(value);
}

/**
 * Effort d'un objectif de programme. Un ancien RIR chiffré (avant la liste
 * fermée) est converti : 0, 1, 2, puis 3 et plus en « 3+RIR ».
 */
export function effortOf(target: { targetEffort?: unknown; targetRIR?: unknown }): Effort | undefined {
  if (isEffort(target.targetEffort)) return target.targetEffort;
  const rir = target.targetRIR;
  if (typeof rir !== 'number' || !Number.isFinite(rir) || rir < 0) return undefined;
  if (rir >= 3) return '3+RIR';
  return `${Math.floor(rir)}RIR` as Effort;
}
