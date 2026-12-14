import { todayLocal, toLocalDateString } from './dates';
import type {
  AppData,
  MuscleGroup,
  Program,
  ProgramDay,
  ProgramExerciseTarget,
  StrengthSession,
  StrengthSet,
} from '../types';
import { formatDecimal, formatWeightReps } from './format';

export function formatRepRange(min: number, max: number): string {
  return min === max ? `${min}` : `${min}-${max}`;
}

// Un groupe de séries : les séries consécutives d'un exercice au même poids
// (« 67,5kg × 8-8-6 »). C'est l'unité des records et de la progression.
export interface SetGroup {
  weightKg: number;
  reps: number[];
}

export function groupSets(sets: StrengthSet[]): SetGroup[] {
  const groups: SetGroup[] = [];
  for (const s of sets) {
    const last = groups[groups.length - 1];
    if (last && last.weightKg === s.weightKg) last.reps.push(s.reps);
    else groups.push({ weightKg: s.weightKg, reps: [s.reps] });
  }
  return groups;
}

export function totalReps(reps: number[]): number {
  return reps.reduce((sum, r) => sum + r, 0);
}

// Liste les séries d'une entrée, poids d'abord, groupe par groupe
// (ex: "67,5kg × 8-8-6   70kg × 5").
export function formatSetsSummary(sets: StrengthSet[]): string {
  return groupSets(sets)
    .map((g) => formatWeightReps(g.weightKg, g.reps))
    .join('   ');
}

// Records par groupe de séries. Deux groupes se comparent s'ils ont le même
// poids et le même nombre de séries ; le meilleur est celui qui totalise le
// plus de reps (8-7-6 bat 8-7-5 au même poids).
export interface GroupRecord {
  exerciseName: string;
  weightKg: number;
  reps: number[]; // le meilleur groupe
  date: string;
  lastReps: number[]; // la dernière tentative (même poids, même nombre de séries)
  lastDate: string;
}

// Un record battu : ce jour-là, le groupe a dépassé le meilleur d'avant.
export interface GroupRecordBreak {
  exerciseName: string;
  date: string;
  weightKg: number;
  previousReps: number[];
  reps: number[];
}

type GroupOccurrence = { exerciseName: string; date: string; weightKg: number; reps: number[] };

function byDate<T extends { date: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.date.localeCompare(b.date));
}

// Tous les groupes réalisés, rangés par exercice, poids et nombre de séries,
// dans l'ordre des dates.
function groupOccurrences(sessions: StrengthSession[]): GroupOccurrence[][] {
  const byKey = new Map<string, GroupOccurrence[]>();
  for (const session of byDate(sessions)) {
    for (const entry of session.exercises) {
      for (const g of groupSets(entry.sets)) {
        const key = `${entry.exerciseName}__${g.weightKg}__${g.reps.length}`;
        const occurrence = { exerciseName: entry.exerciseName, date: session.date, ...g };
        const list = byKey.get(key);
        if (list) list.push(occurrence);
        else byKey.set(key, [occurrence]);
      }
    }
  }
  return [...byKey.values()];
}

function scanGroupRecords(sessions: StrengthSession[]) {
  const records: GroupRecord[] = [];
  const breaks: GroupRecordBreak[] = [];
  for (const occurrences of groupOccurrences(sessions)) {
    let best = occurrences[0];
    for (const o of occurrences.slice(1)) {
      if (totalReps(o.reps) > totalReps(best.reps)) {
        breaks.push({ exerciseName: o.exerciseName, date: o.date, weightKg: o.weightKg, previousReps: best.reps, reps: o.reps });
        best = o;
      }
    }
    const last = occurrences[occurrences.length - 1];
    records.push({
      exerciseName: best.exerciseName,
      weightKg: best.weightKg,
      reps: best.reps,
      date: best.date,
      lastReps: last.reps,
      lastDate: last.date,
    });
  }
  return { records, breaks };
}

export function getGroupRecords(sessions: StrengthSession[]): GroupRecord[] {
  return scanGroupRecords(sessions).records.sort(
    (a, b) =>
      a.exerciseName.localeCompare(b.exerciseName) ||
      a.weightKg - b.weightKg ||
      a.reps.length - b.reps.length,
  );
}

// Records battus, par exercice et par date (« Squat__2026-01-19 »), pour
// l'étoile de l'historique des séances.
export function getRecordsByExerciseDate(sessions: StrengthSession[]): Map<string, GroupRecordBreak[]> {
  const map = new Map<string, GroupRecordBreak[]>();
  for (const r of scanGroupRecords(sessions).breaks) {
    const key = `${r.exerciseName}__${r.date}`;
    const list = map.get(key);
    if (list) list.push(r);
    else map.set(key, [r]);
  }
  return map;
}

export interface ExerciseVariantRecord {
  variantName: string;
  date: string;
  sets: StrengthSet[];
}

// Regroupe, pour chaque exercice du programme, les variantes réalisées à sa
// place (StrengthExerciseEntry.variantOf), pour l'afficher sur la page
// Programmes (popup "variantes réalisées").
export function getExerciseVariants(sessions: StrengthSession[]): Map<string, ExerciseVariantRecord[]> {
  const map = new Map<string, ExerciseVariantRecord[]>();
  for (const session of sessions) {
    for (const entry of session.exercises) {
      if (!entry.variantOf) continue;
      const record: ExerciseVariantRecord = {
        variantName: entry.exerciseName,
        date: session.date,
        sets: entry.sets,
      };
      const list = map.get(entry.variantOf);
      if (list) list.push(record);
      else map.set(entry.variantOf, [record]);
    }
  }
  for (const list of map.values()) list.sort((a, b) => b.date.localeCompare(a.date));
  return map;
}

export interface LastPerformance {
  date: string;
  sets: StrengthSet[];
}

// Dernière séance où l'exercice a été réalisé, pour servir de référence
// pendant la saisie d'une nouvelle séance ("la dernière fois: ...").
export function getLastPerformance(
  sessions: StrengthSession[],
  exerciseName: string,
): LastPerformance | null {
  const relevant = sessions
    .filter((s) => s.exercises.some((e) => e.exerciseName === exerciseName))
    .sort((a, b) => b.date.localeCompare(a.date));

  const last = relevant[0];
  if (!last) return null;

  const entry = last.exercises.find((e) => e.exerciseName === exerciseName)!;
  return { date: last.date, sets: entry.sets };
}

/**
 * Objectif de l'exercice dans le programme : de préférence celui du jour suivi
 * (même nom de jour que la séance), sinon le premier du programme.
 */
export function findProgramTarget(
  program: Program | undefined,
  dayName: string,
  exerciseName: string,
): ProgramExerciseTarget | undefined {
  if (!program) return undefined;
  const name = normalizeExerciseName(exerciseName);
  if (!name) return undefined;
  const matches = program.strengthTargets.filter((t) => normalizeExerciseName(t.exerciseName) === name);
  const day = program.days.find((d) => d.name.trim() === dayName.trim());
  return matches.find((t) => t.dayId === day?.id) ?? matches[0];
}

/**
 * Règle de progression : quand le 1er set de la dernière fois a atteint le haut
 * de la fourchette de reps, c'est le moment de monter le poids.
 */
export function isWeightIncreaseDue(lastSets: StrengthSet[], targetRepsMax: number | undefined): boolean {
  const first = lastSets.find((s) => s.reps > 0);
  return !!first && !!targetRepsMax && targetRepsMax > 0 && first.reps >= targetRepsMax;
}

// Courbes de progression, par groupe de séries : reps du groupe à chaque
// poids, poids du groupe le plus lourd, ou 1RM estimé (meilleure série).

export type ProgressionMetric = 'reps' | 'weight' | 'e1rm';
export type ProgressionPeriod = 'session' | 'week';

export const PROGRESSION_METRIC_LABELS: Record<ProgressionMetric, string> = {
  weight: 'Poids',
  reps: 'Reps',
  e1rm: '1RM',
};

/** Au-delà, l'estimation du 1RM n'est plus fiable : ces séries sont ignorées. */
export const E1RM_MAX_REPS = 12;

/**
 * 1RM estimé d'une série (formule d'Epley : poids × (1 + reps / 30)), arrondi
 * à 0,5 kg. Null pour une série non exploitable (poids nul, 0 rep, ou plus de
 * E1RM_MAX_REPS répétitions). Une série d'une seule répétition vaut son poids.
 */
export function estimateOneRepMax(weightKg: number, reps: number): number | null {
  if (weightKg <= 0 || reps < 1 || reps > E1RM_MAX_REPS) return null;
  const estimate = reps === 1 ? weightKg : weightKg * (1 + reps / 30);
  return Math.round(estimate * 2) / 2;
}

// Lundi de la semaine contenant la date donnée (yyyy-mm-dd).
export function startOfWeek(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  const day = d.getDay();
  const diffToMonday = (day === 0 ? -6 : 1) - day;
  d.setDate(d.getDate() + diffToMonday);
  return toLocalDateString(d);
}

export interface ProgressionPoint {
  label: string; // date de séance, ou date de début de semaine
  value: number;
  detail?: string; // groupe de séries correspondant (« 8-7-6 »), pour l'info-bulle
  isRecord: boolean; // nouveau maximum jamais atteint jusqu'à ce point
}

// Une courbe du graphique de progression.
export interface ProgressionLine {
  key: string; // clé unique (dataKey du graphique)
  label: string; // libellé affiché (légende, info-bulle)
  points: ProgressionPoint[];
}

type RawPoint = { date: string; value: number; detail?: string };

// Un point par séance (ou par semaine) : le meilleur de la période, puis
// marque chaque nouveau maximum comme record.
function toLine(key: string, label: string, raw: RawPoint[], period: ProgressionPeriod): ProgressionLine {
  const best = new Map<string, RawPoint>();
  for (const p of raw) {
    const k = period === 'session' ? p.date : startOfWeek(p.date);
    const current = best.get(k);
    if (!current || p.value > current.value) best.set(k, p);
  }
  let runningMax = -Infinity;
  const points = [...best.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, p]) => {
      const isRecord = p.value > runningMax;
      if (isRecord) runningMax = p.value;
      return { label, value: p.value, ...(p.detail !== undefined && { detail: p.detail }), isRecord };
    });
  return { key, label, points };
}

function entriesOf(sessions: StrengthSession[], exerciseName: string) {
  return sessions.flatMap((session) =>
    session.exercises.filter((e) => e.exerciseName === exerciseName).map((entry) => ({ date: session.date, entry })),
  );
}

// 1RM estimé de la meilleure série de chaque séance ; une séance sans série
// exploitable est ignorée.
function getOneRepMaxLine(sessions: StrengthSession[], exerciseName: string, period: ProgressionPeriod) {
  const raw: RawPoint[] = [];
  for (const { date, entry } of entriesOf(sessions, exerciseName)) {
    for (const set of entry.sets) {
      const value = estimateOneRepMax(set.weightKg, set.reps);
      if (value !== null) raw.push({ date, value });
    }
  }
  return toLine(exerciseName, exerciseName, raw, period);
}

// Poids du groupe le plus lourd de chaque séance.
function getWeightLine(sessions: StrengthSession[], exerciseName: string, period: ProgressionPeriod) {
  const raw: RawPoint[] = [];
  for (const { date, entry } of entriesOf(sessions, exerciseName)) {
    for (const g of groupSets(entry.sets)) raw.push({ date, value: g.weightKg, detail: g.reps.join('-') });
  }
  return toLine(exerciseName, exerciseName, raw, period);
}

// Une courbe par poids (et par nombre de séries) : le total de reps du
// groupe à ce poids, séance après séance.
function getRepsLines(sessions: StrengthSession[], exerciseName: string, period: ProgressionPeriod) {
  const byKey = new Map<string, { weightKg: number; sets: number; raw: RawPoint[] }>();
  for (const { date, entry } of entriesOf(sessions, exerciseName)) {
    for (const g of groupSets(entry.sets)) {
      const key = `${exerciseName}__${g.weightKg}__${g.reps.length}`;
      const point = { date, value: totalReps(g.reps), detail: g.reps.join('-') };
      const bucket = byKey.get(key);
      if (bucket) bucket.raw.push(point);
      else byKey.set(key, { weightKg: g.weightKg, sets: g.reps.length, raw: [point] });
    }
  }
  const buckets = [...byKey.entries()].sort((a, b) => a[1].weightKg - b[1].weightKg || a[1].sets - b[1].sets);
  return buckets.map(([key, { weightKg, sets, raw }]) => {
    // Le nombre de séries n'apparaît que s'il en existe plusieurs à ce poids.
    const ambiguous = buckets.filter(([, b]) => b.weightKg === weightKg).length > 1;
    const label = `${exerciseName} ${formatDecimal(weightKg)}kg${ambiguous ? ` (${sets} séries)` : ''}`;
    return toLine(key, label, raw, period);
  });
}

export function getProgressionLines(
  sessions: StrengthSession[],
  exerciseNames: string[],
  metric: ProgressionMetric,
  period: ProgressionPeriod,
): ProgressionLine[] {
  return exerciseNames.flatMap((name) => {
    if (metric === 'e1rm') return [getOneRepMaxLine(sessions, name, period)];
    if (metric === 'weight') return [getWeightLine(sessions, name, period)];
    return getRepsLines(sessions, name, period);
  });
}

export interface MultiLineProgressionPoint {
  label: string;
  [key: string]: string | number | boolean;
}

// Fusionne plusieurs courbes sur un même axe (une clé par courbe), pour les
// afficher sur un seul graphique. Le record de chaque courbe à un point
// donné est stocké sous la clé "<clé>__record" pour marquer les records,
// et le groupe de séries sous "<clé>__detail".
export function mergeProgressionLines(lines: ProgressionLine[]): MultiLineProgressionPoint[] {
  const byLabel = new Map<string, MultiLineProgressionPoint>();

  for (const line of lines) {
    for (const point of line.points) {
      const existing = byLabel.get(point.label);
      if (existing) {
        existing[line.key] = point.value;
        existing[`${line.key}__record`] = point.isRecord;
        if (point.detail !== undefined) existing[`${line.key}__detail`] = point.detail;
      } else {
        byLabel.set(point.label, {
          label: point.label,
          [line.key]: point.value,
          [`${line.key}__record`]: point.isRecord,
          ...(point.detail !== undefined && { [`${line.key}__detail`]: point.detail }),
        });
      }
    }
  }

  return [...byLabel.values()].sort((a, b) => a.label.localeCompare(b.label));
}

// Nom d'exercice comparable : sans majuscules, accents ni espaces superflus
// ("Développé  Couché " et "developpe couche" désignent le même exercice).
export function normalizeExerciseName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

type MuscleGroupSources = Pick<AppData, 'programs' | 'strengthSessions' | 'exerciseMuscleGroups'>;

// Déduit le groupe musculaire de chaque exercice (nom exact tel que saisi dans
// les programmes et les séances), par ordre de priorité :
//   1. un programme contient un exercice de même nom (normalisé) ;
//   2. l'exercice est une variante d'un exercice dont le groupe est connu ;
//   3. le groupe a été choisi à la main (page Records / Progression).
// Les exercices introuvables sont absents du résultat ("Sans groupe").
export function getExerciseMuscleGroups(data: MuscleGroupSources): Record<string, MuscleGroup> {
  return resolveExerciseMuscleGroups(data).groups;
}

// Exercices dont le groupe vient uniquement d'un choix manuel (et peut donc être retiré).
export function getManuallyGroupedExercises(data: MuscleGroupSources): Set<string> {
  return resolveExerciseMuscleGroups(data).manual;
}

function resolveExerciseMuscleGroups(data: MuscleGroupSources) {
  const fromPrograms = new Map<string, MuscleGroup>();
  const names = new Set<string>();
  for (const program of data.programs) {
    for (const target of program.strengthTargets) {
      const key = normalizeExerciseName(target.exerciseName);
      if (!key) continue;
      fromPrograms.set(key, target.muscleGroup);
      names.add(target.exerciseName);
    }
  }

  const variantOf = new Map<string, string>();
  for (const session of data.strengthSessions) {
    for (const entry of session.exercises) {
      const key = normalizeExerciseName(entry.exerciseName);
      if (!key) continue;
      names.add(entry.exerciseName);
      if (entry.variantOf && !variantOf.has(key)) variantOf.set(key, normalizeExerciseName(entry.variantOf));
    }
  }

  const manualGroups = data.exerciseMuscleGroups ?? {};
  const direct = (key: string) => fromPrograms.get(key) ?? manualGroups[key];

  const groups: Record<string, MuscleGroup> = {};
  const manual = new Set<string>();
  for (const name of names) {
    const key = normalizeExerciseName(name);
    const parent = variantOf.get(key);
    const group = fromPrograms.get(key) ?? (parent ? direct(parent) : undefined) ?? manualGroups[key];
    if (!group) continue;
    groups[name] = group;
    if (!fromPrograms.has(key) && !(parent && direct(parent))) manual.add(name);
  }
  return { groups, manual };
}

// Volume hebdomadaire par groupe musculaire, déduit du programme (chaque jour
// du programme est supposé réalisé une fois par semaine).

export interface MuscleGroupVolume {
  muscleGroup: MuscleGroup;
  weeklySets: number;
}

export function getWeeklySetsByMuscleGroup(
  strengthTargets: Program['strengthTargets'],
): MuscleGroupVolume[] {
  const totals = new Map<MuscleGroup, number>();
  for (const target of strengthTargets) {
    totals.set(target.muscleGroup, (totals.get(target.muscleGroup) ?? 0) + target.targetSets);
  }
  return [...totals.entries()]
    .map(([muscleGroup, weeklySets]) => ({ muscleGroup, weeklySets }))
    .sort((a, b) => b.weeklySets - a.weeklySets);
}

// Suggère le prochain jour de programme à réaliser, en comparant les
// exercices de la dernière séance liée à ce programme avec ceux de chaque
// jour, puis en proposant le jour suivant dans l'ordre du programme.
export function suggestNextProgramDay(
  program: Program,
  sessions: StrengthSession[],
): ProgramDay | null {
  if (program.days.length === 0) return null;

  const programSessions = sessions
    .filter((s) => s.programId === program.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  const lastSession = programSessions[0];
  if (!lastSession) return program.days[0];

  const sessionExerciseNames = new Set(lastSession.exercises.map((e) => e.exerciseName));

  let bestDay = program.days[0];
  let bestScore = -1;
  for (const day of program.days) {
    const dayExerciseNames = program.strengthTargets
      .filter((t) => t.dayId === day.id)
      .map((t) => t.exerciseName);
    const score = dayExerciseNames.filter((name) => sessionExerciseNames.has(name)).length;
    if (score > bestScore) {
      bestScore = score;
      bestDay = day;
    }
  }

  const idx = program.days.findIndex((d) => d.id === bestDay.id);
  return program.days[(idx + 1) % program.days.length];
}

// Volume réellement réalisé cette semaine (depuis lundi) par groupe
// musculaire, à comparer à la cible du programme.
export function getActualWeeklySetsByMuscleGroup(
  sessions: StrengthSession[],
  exerciseMuscleGroups: Record<string, MuscleGroup>,
): MuscleGroupVolume[] {
  const currentWeek = startOfWeek(todayLocal());
  const totals = new Map<MuscleGroup, number>();

  for (const session of sessions) {
    if (startOfWeek(session.date) !== currentWeek) continue;
    for (const entry of session.exercises) {
      const muscleGroup = exerciseMuscleGroups[entry.exerciseName];
      if (!muscleGroup) continue;
      totals.set(muscleGroup, (totals.get(muscleGroup) ?? 0) + entry.sets.length);
    }
  }

  return [...totals.entries()]
    .map(([muscleGroup, weeklySets]) => ({ muscleGroup, weeklySets }))
    .sort((a, b) => b.weeklySets - a.weeklySets);
}

// Clé "aaaa-mm" pour grouper des séances par mois.
export function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

// Libellé "Mois aaaa" en français, capitalisé (ex: "Août 2026").
export function formatMonthLabel(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  const label = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function listStrengthExerciseNames(sessions: StrengthSession[]): string[] {
  const names = new Set<string>();
  for (const session of sessions) {
    for (const entry of session.exercises) {
      names.add(entry.exerciseName);
    }
  }
  return [...names].sort();
}

// Combine les noms d'exercices utilisés dans les programmes et dans les
// séances enregistrées, pour alimenter les suggestions de saisie.
export function listAllExerciseNames(programs: Program[], sessions: StrengthSession[]): string[] {
  const names = new Set<string>(listStrengthExerciseNames(sessions));
  for (const program of programs) {
    for (const target of program.strengthTargets) {
      if (target.exerciseName.trim()) names.add(target.exerciseName);
    }
  }
  return [...names].sort();
}
