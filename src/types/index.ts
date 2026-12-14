import type { Effort } from '../lib/effort';
// Domaine: musculation

export const MUSCLE_GROUPS = [
  'Pectoraux',
  'Dos',
  'Épaules',
  'Biceps',
  'Triceps',
  'Quadriceps',
  'Ischios',
  'Fessiers',
  'Abdominaux',
  'Mollets',
  'Avant-bras',
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export interface ProgramDay {
  id: string;
  name: string; // ex: "Jour 1 - Push"
}

export interface ProgramExerciseTarget {
  id: string;
  dayId: string;
  exerciseName: string;
  muscleGroup: MuscleGroup;
  targetSets: number;
  targetRepsMin: number;
  targetRepsMax: number;
  // Effort visé (optionnel) : BF, MF, TF, 0RIR, 1RIR, 2RIR ou 3+RIR (voir lib/effort).
  targetEffort?: Effort;
  // Ancien RIR chiffré, lu seulement pour les données d'avant (converti par effortOf).
  targetRIR?: number;
  notes?: string;
  // Exercices voisins du même jour partageant cet identifiant : superset
  // (une série de chacun en alternance). Absent pour un exercice seul.
  supersetId?: string;
}

export interface Program {
  id: string;
  name: string;
  description?: string;
  createdAt: string; // ISO
  days: ProgramDay[];
  strengthTargets: ProgramExerciseTarget[];
}

export interface StrengthSet {
  id: string;
  reps: number;
  weightKg: number;
  // Effort réalisé sur ce set (optionnel) : BF, MF, TF, 0RIR… (voir lib/effort).
  effort?: Effort;
}

export interface StrengthExerciseEntry {
  id: string;
  exerciseName: string;
  sets: StrengthSet[];
  notes?: string;
  variantOf?: string; // nom de l'exercice du programme que celui-ci remplace, si variante
  supersetId?: string; // repris du programme : exercices faits en alternance
}

export interface StrengthSession {
  id: string;
  date: string; // ISO date (yyyy-mm-dd)
  name?: string; // ex: "Upper 1"
  programId?: string;
  exercises: StrengthExerciseEntry[];
  notes?: string;
}

export interface AppData {
  programs: Program[];
  strengthSessions: StrengthSession[];
  activeProgramId?: string;
  // Groupe musculaire choisi à la main pour les exercices qu'aucun programme ne
  // permet de rattacher (clé : nom normalisé, cf. normalizeExerciseName).
  exerciseMuscleGroups?: Record<string, MuscleGroup>;
}

export const emptyAppData: AppData = {
  programs: [],
  strengthSessions: [],
};
