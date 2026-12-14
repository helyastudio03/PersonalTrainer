// Assistant : ce que l'assistant (Claude) peut lire des données de
// l'application, et les actions qu'il peut proposer. Rien n'est modifié sans
// que l'utilisateur confirme la proposition d'un toucher.

import { effortOf } from './effort';
import type { AppData, StrengthSet } from '../types';
import {
  estimateOneRepMax,
  formatSetsSummary,
  getGroupRecords,
  listAllExerciseNames,
  normalizeExerciseName,
  suggestNextProgramDay,
  totalReps,
} from './records';
import {
  activeExerciseOf,
  buildSuggestedDraft,
  currentSetId,
  isSuggested,
  markSetDone,
  supersetNextExercise,
  type SessionDraft,
} from './sessionDraft';
import { supersetBlocks, supersetOf } from './supersets';
import { v4 as uuid } from 'uuid';
import { TIMES, formatWeightReps } from './format';

export interface AssistantContext {
  data: AppData;
  draft: SessionDraft | null;
  today: string; // aaaa-mm-jj
  now: number; // horodatage (ms), pour le minuteur de repos
}

// ---------------------------------------------------------------------------
// Noms d'exercices : retrouver « squat » ou « développé couché » dans les
// noms connus, quelle que soit la façon dont ils ont été dits ou tapés.

export function knownExerciseNames(ctx: AssistantContext): string[] {
  const names = new Set(listAllExerciseNames(ctx.data.programs, ctx.data.strengthSessions));
  for (const e of ctx.draft?.exercises ?? []) if (e.exerciseName.trim()) names.add(e.exerciseName);
  return [...names].sort();
}

function words(text: string): string[] {
  return normalizeExerciseName(text)
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)); // pluriel
}

/** Nom connu le plus proche, ou null si rien ne correspond vraiment. */
export function resolveExerciseName(spoken: string, known: string[]): string | null {
  const target = normalizeExerciseName(spoken);
  if (!target) return null;
  const exact = known.find((n) => normalizeExerciseName(n) === target);
  if (exact) return exact;
  const spokenWords = words(spoken);
  let best: { name: string; score: number } | null = null;
  for (const name of known) {
    const nameWords = words(name);
    if (nameWords.length === 0) continue;
    const common = spokenWords.filter((w) => nameWords.includes(w)).length;
    if (common === 0) continue;
    // Part des mots communs, des deux côtés : « squat » ≈ « Front Squat » mais
    // « Squat » est préféré s'il existe.
    const score = common / Math.max(nameWords.length, spokenWords.length);
    if (!best || score > best.score) best = { name, score };
  }
  return best && best.score >= 0.5 ? best.name : null;
}

// ---------------------------------------------------------------------------
// Lectures pour l'assistant (données compactes, en français).

function setText(sets: StrengthSet[]): string {
  return formatSetsSummary(sets).replace(/\u202f/g, ' ').replace(/ {3}/g, ', ');
}

export function overview(ctx: AssistantContext) {
  const { data, draft } = ctx;
  const program = data.programs.find((p) => p.id === data.activeProgramId);
  const nextDay = program ? suggestNextProgramDay(program, data.strengthSessions) : null;
  const recent = [...data.strengthSessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  return {
    aujourdhui: ctx.today,
    programme_actif: program
      ? {
          nom: program.name,
          jours: program.days.map((day) => ({
            nom: day.name.trim(),
            exercices: supersetBlocks(program.strengthTargets.filter((t) => t.dayId === day.id)).map((block) => {
              const text = block
                .map(
                  (t) =>
                    `${t.exerciseName.trim()} ${t.targetSets}${TIMES}${t.targetRepsMin}-${t.targetRepsMax}` +
                    (effortOf(t) ? ` effort ${effortOf(t)}` : ''),
                )
                .join(' + ');
              return block.length > 1 ? `Superset (en alternance) : ${text}` : text;
            }),
          })),
        }
      : null,
    prochaine_seance_suggeree: nextDay?.name.trim() ?? null,
    // Sans séance en cours : par quoi commencer la prochaine (valeurs de la dernière fois).
    debut_prochaine_seance: !draft && nextDay ? toDoNow(buildSuggestedDraft(data)) : null,
    seance_en_cours: draft ? draftSummary(ctx, draft) : null,
    dernieres_seances: recent.map((s) => ({
      date: s.date,
      nom: s.name?.trim() ?? '',
      exercices: s.exercises.map((e) => `${e.exerciseName.trim()} : ${setText(e.sets)}`),
    })),
  };
}

/**
 * Ce qu'il y a à faire maintenant : la série en cours et, dans un superset,
 * la série suivante de chacun des autres exercices du tour.
 */
export function toDoNow(draft: SessionDraft) {
  const active = activeExerciseOf(draft);
  if (!active) return null;
  const block = supersetOf(draft.exercises, active.id);
  const start = block.findIndex((e) => e.id === active.id);
  const round = [...block.slice(start), ...block.slice(0, start)].filter((e) => currentSetId(e, draft.doneSetIds));
  if (round.length === 0) return null;
  return {
    superset: block.length > 1,
    consigne:
      block.length > 1
        ? 'Superset : un set de chaque exercice à la suite, sans repos entre eux ; repos après le tour.'
        : null,
    series: round.map((e) => {
      const setId = currentSetId(e, draft.doneSetIds)!;
      const index = e.sets.findIndex((s) => s.id === setId);
      const set = e.sets[index];
      const known = set.reps > 0 || set.weightKg > 0;
      return {
        exercice: e.exerciseName.trim(),
        serie: index + 1,
        sur: e.sets.length,
        reps: known ? set.reps : null,
        poids_kg: known ? set.weightKg : null,
        valeurs: !known ? 'aucune' : isSuggested(draft, setId) ? 'celles de la dernière fois' : 'saisies',
      };
    }),
  };
}

function draftSummary(ctx: AssistantContext, draft: SessionDraft) {
  const active = activeExerciseOf(draft);
  const currentId = active ? currentSetId(active, draft.doneSetIds) : undefined;
  const supersetNames = new Map<string, string>();
  for (const block of supersetBlocks(draft.exercises)) {
    if (block.length > 1) {
      const names = block.map((e) => e.exerciseName.trim()).join(' + ');
      for (const e of block) supersetNames.set(e.id, names);
    }
  }
  return {
    nom: draft.name.trim(),
    a_faire_maintenant: toDoNow(draft),
    exercices: draft.exercises
      .filter((e) => e.exerciseName.trim())
      .map((e) => ({
        nom: e.exerciseName.trim(),
        ...(supersetNames.has(e.id) ? { superset_avec: supersetNames.get(e.id) } : {}),
        series: e.sets.map((s, i) => ({
          numero: i + 1,
          reps: s.reps,
          poids_kg: s.weightKg,
          ...(s.effort ? { effort: s.effort } : {}),
          etat: draft.doneSetIds.includes(s.id) ? 'faite' : isSuggested(draft, s.id) ? 'proposée (dernière fois)' : 'à faire',
        })),
      })),
    exercice_en_cours: active?.exerciseName.trim() ?? null,
    serie_en_cours: active && currentId ? active.sets.findIndex((s) => s.id === currentId) + 1 : null,
    repos_restant_s: draft.restEndsAt ? Math.max(0, Math.round((draft.restEndsAt - ctx.now) / 1000)) : null,
  };
}

export function exerciseReport(ctx: AssistantContext, spokenName: string) {
  const known = knownExerciseNames(ctx);
  const name = resolveExerciseName(spokenName, known);
  if (!name) return { erreur: `Exercice « ${spokenName} » introuvable.`, exercices_connus: known };
  const sessions = ctx.data.strengthSessions
    .filter((s) => s.exercises.some((e) => e.exerciseName === name))
    .sort((a, b) => b.date.localeCompare(a.date));
  const records = getGroupRecords(ctx.data.strengthSessions).filter((r) => r.exerciseName === name);
  let best1rm: { kg: number; date: string } | null = null;
  for (const s of sessions) {
    for (const e of s.exercises.filter((x) => x.exerciseName === name)) {
      for (const set of e.sets) {
        const est = estimateOneRepMax(set.weightKg, set.reps);
        if (est !== null && (!best1rm || est > best1rm.kg)) best1rm = { kg: est, date: s.date };
      }
    }
  }
  return {
    exercice: name,
    nombre_de_seances: sessions.length,
    dernieres_fois: sessions.slice(0, 5).map((s) => ({
      date: s.date,
      series: s.exercises
        .filter((e) => e.exerciseName === name)
        .map((e) => setText(e.sets))
        .join(' + '),
    })),
    // Records par groupe de séries : même poids, même nombre de séries, le plus de reps au total.
    records_par_groupe: records.map((r) => ({
      poids_kg: r.weightKg,
      series: r.reps.join('-'),
      date: r.date,
      derniere_tentative:
        totalReps(r.lastReps) < totalReps(r.reps) ? { series: r.lastReps.join('-'), date: r.lastDate } : null,
    })),
    meilleur_1rm_estime: best1rm,
  };
}

// ---------------------------------------------------------------------------
// Propositions d'actions, à confirmer par l'utilisateur.

export type AssistantProposal =
  | { id: string; kind: 'start_session'; label: string }
  | { id: string; kind: 'log_set'; exerciseName: string; reps: number; weightKg: number; label: string }
  | { id: string; kind: 'complete_current_set'; label: string };

/** Position de la prochaine série à remplir pour cet exercice (1 = première). */
function nextSetNumber(draft: SessionDraft | null, exerciseName: string): number {
  const exercise = draft?.exercises.find(
    (e) => normalizeExerciseName(e.exerciseName) === normalizeExerciseName(exerciseName),
  );
  if (!exercise) return 1;
  const index = exercise.sets.findIndex((s) => !draft!.doneSetIds.includes(s.id));
  return (index === -1 ? exercise.sets.length : index) + 1;
}

export function proposeStartSession(ctx: AssistantContext): AssistantProposal | { erreur: string } {
  if (ctx.draft) return { erreur: 'Une séance est déjà en cours.' };
  const draft = buildSuggestedDraft(ctx.data);
  const name = draft.name.trim();
  return { id: uuid(), kind: 'start_session', label: name ? `Démarrer la séance « ${name} »` : 'Démarrer une séance' };
}

export function proposeLogSet(
  ctx: AssistantContext,
  input: { exercice: string; repetitions: number; poids_kg: number },
): AssistantProposal | { erreur: string; exercices_connus?: string[] } {
  const reps = Math.round(Number(input.repetitions));
  const weightKg = Math.round(Number(input.poids_kg) * 100) / 100;
  if (!Number.isFinite(reps) || reps < 1 || reps > 100) return { erreur: 'Nombre de répétitions invalide.' };
  if (!Number.isFinite(weightKg) || weightKg < 0 || weightKg > 1000) return { erreur: 'Poids invalide.' };
  const known = knownExerciseNames(ctx);
  const exerciseName = resolveExerciseName(String(input.exercice ?? ''), known) ?? String(input.exercice ?? '').trim();
  if (!exerciseName) return { erreur: "Nom d'exercice manquant.", exercices_connus: known };
  const n = nextSetNumber(ctx.draft, exerciseName);
  return {
    id: uuid(),
    kind: 'log_set',
    exerciseName,
    reps,
    weightKg,
    label: `${exerciseName} — set ${n} : ${formatWeightReps(weightKg, reps)}${ctx.draft ? '' : ' (nouvelle séance)'}`,
  };
}

export function proposeCompleteCurrentSet(ctx: AssistantContext): AssistantProposal | { erreur: string } {
  const draft = ctx.draft;
  const active = draft ? activeExerciseOf(draft) : undefined;
  const setId = draft && active ? currentSetId(active, draft.doneSetIds) : undefined;
  if (!draft || !active || !setId) return { erreur: 'Aucun set en cours à valider.' };
  const index = active.sets.findIndex((s) => s.id === setId);
  const set = active.sets[index];
  if (set.reps === 0 && set.weightKg === 0) {
    return { erreur: 'Le set en cours est vide : il faut dire le poids et les répétitions.' };
  }
  return {
    id: uuid(),
    kind: 'complete_current_set',
    label: `${active.exerciseName.trim()} — set ${index + 1} fait : ${formatWeightReps(set.weightKg, set.reps)}`,
  };
}

/** Coche une série (minuteur de repos lancé) et avance comme « Série faite ✓ ». */
function markDone(draft: SessionDraft, exerciseId: string, setId: string, restEndsAt: number): SessionDraft {
  // Dans un superset, pas de repos avant la fin du tour.
  const rest = supersetNextExercise(draft, exerciseId, setId) ? {} : { restEndsAt };
  return markSetDone(
    { ...draft, suggestedSetIds: draft.suggestedSetIds.filter((id) => id !== setId), ...rest },
    exerciseId,
    setId,
  );
}

/**
 * Applique une proposition confirmée à la séance en cours (créée au besoin).
 * `restSeconds` : durée du repos lancée après une série cochée.
 */
export function applyProposal(
  draft: SessionDraft | null,
  proposal: AssistantProposal,
  data: AppData,
  now: number,
  restSeconds: number,
): SessionDraft | null {
  const restEndsAt = now + restSeconds * 1000;
  if (proposal.kind === 'start_session') return draft ?? buildSuggestedDraft(data);

  if (proposal.kind === 'complete_current_set') {
    if (!draft) return draft;
    const active = activeExerciseOf(draft);
    const setId = active ? currentSetId(active, draft.doneSetIds) : undefined;
    return active && setId ? markDone(draft, active.id, setId, restEndsAt) : draft;
  }

  // log_set : la séance suggérée si aucune n'est en cours.
  let base = draft ?? buildSuggestedDraft(data);
  // Un brouillon tout neuf n'a qu'une ligne vide : on la remplace.
  const key = normalizeExerciseName(proposal.exerciseName);
  let exercise = base.exercises.find((e) => normalizeExerciseName(e.exerciseName) === key);
  if (!exercise) {
    exercise = { id: uuid(), exerciseName: proposal.exerciseName, sets: [] };
    base = { ...base, exercises: [...base.exercises.filter((e) => e.exerciseName.trim()), exercise] };
  }
  const target = exercise.sets.find((s) => !base.doneSetIds.includes(s.id));
  const set: StrengthSet = { id: target?.id ?? uuid(), reps: proposal.reps, weightKg: proposal.weightKg };
  const exerciseId = exercise.id;
  base = {
    ...base,
    exercises: base.exercises.map((e) =>
      e.id !== exerciseId
        ? e
        : { ...e, sets: target ? e.sets.map((s) => (s.id === set.id ? set : s)) : [...e.sets, set] },
    ),
  };
  return markDone(base, exerciseId, set.id, restEndsAt);
}
