import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppData, StrengthExerciseEntry, StrengthSet } from '../types';
import { Button, Card, Input, Label } from './ui';
import { StepperInput } from './StepperInput';
import { UndoToast } from './UndoToast';
import { RestTimer } from './RestTimer';
import { primeRestAlarm } from '../lib/restAlarm';
import { findProgramTarget, formatRepRange, formatSetsSummary, getLastPerformance, isWeightIncreaseDue } from '../lib/records';
import { formatShortDate } from '../lib/dates';
import { clampRestSeconds, loadRestSeconds, saveRestSeconds } from '../lib/restTimer';
import { useWakeLock } from '../lib/useWakeLock';
import { supersetBlocks } from '../lib/supersets';
import {
  activeExerciseOf,
  addDraftSet,
  currentSetId,
  emptyExercise,
  exerciseFromTarget,
  hasEnteredValues,
  isSuggested,
  markCurrentSetDone,
  nextExerciseWithWork,
  supersetNextExercise,
  prefillFromHistory,
  toggleSetDone,
  updateDraftSet,
  type SessionDraft,
} from '../lib/sessionDraft';
import { formatDecimal } from '../lib/format';

// Normalise un nom d'exercice pour comparaison (casse, espaces multiples,
// espaces en bord) afin d'éviter de traiter "développé couché" et
// "Développé  couché" comme deux exercices différents.
function normalizeExerciseName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}


type Update = (updater: (draft: SessionDraft) => SessionDraft) => void;

export function SessionForm({
  data,
  draft,
  onChange,
  onSubmit,
  onCancel,
}: {
  data: AppData;
  draft: SessionDraft;
  onChange: Update;
  onSubmit: () => boolean;
  onCancel: () => void;
}) {
  const selectedProgram = data.programs.find((p) => p.id === draft.programId);
  const [showDays, setShowDays] = useState(() => !draft.exercises.some((e) => e.exerciseName.trim()));
  // En-tête déplié d'office pour une séance encore vide (rien à faire d'autre que la régler).
  const [showDetails, setShowDetails] = useState(() => !draft.exercises.some((e) => e.exerciseName.trim()));
  const [pendingDayId, setPendingDayId] = useState<string | null>(null);
  // Exercice dont le menu « ⋯ » (séries, ressenti, dernière fois, retirer) est ouvert.
  const [moreOpenId, setMoreOpenId] = useState<string | null>(null);
  const [nothingToSave, setNothingToSave] = useState(false);
  const [variantPromptId, setVariantPromptId] = useState<string | null>(null);
  const [variantSelectDraft, setVariantSelectDraft] = useState('');
  const cardRefs = useRef(new Map<string, HTMLDivElement>());
  const scrollToActive = useRef(false);
  const doneButtonRef = useRef<HTMLButtonElement>(null);

  const active = activeExerciseOf(draft);
  const activeId = active?.id;
  const sessions = data.strengthSessions;

  // Séance en cours : l'écran reste allumé (si l'appareil l'autorise).
  useWakeLock(true);

  useEffect(() => {
    if (!scrollToActive.current || !activeId) return;
    scrollToActive.current = false;
    cardRefs.current.get(activeId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [activeId]);

  function updateExercises(fn: (exercises: StrengthExerciseEntry[]) => StrengthExerciseEntry[]) {
    onChange((d) => ({ ...d, exercises: fn(d.exercises) }));
  }

  function patchExercise(id: string, patch: Partial<StrengthExerciseEntry>) {
    updateExercises((ex) => ex.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  function updateSet(exerciseId: string, setId: string, patch: Partial<StrengthSet>) {
    onChange((d) => updateDraftSet(d, exerciseId, setId, patch));
  }

  function addSet(exerciseId: string) {
    onChange((d) => addDraftSet(d, exerciseId, sessions));
  }

  // Minuteur de repos : lancé à chaque série cochée.
  function startRest() {
    primeRestAlarm();
    const seconds = loadRestSeconds();
    onChange((d) => ({ ...d, restEndsAt: Date.now() + seconds * 1000 }));
  }

  function adjustRest(delta: number) {
    saveRestSeconds(loadRestSeconds() + delta);
    onChange((d) => {
      if (!d.restEndsAt) return d;
      const remaining = Math.max(0, d.restEndsAt - Date.now()) / 1000;
      return { ...d, restEndsAt: Date.now() + clampRestSeconds(remaining + delta) * 1000 };
    });
  }

  const stopRest = useCallback(() => onChange((d) => ({ ...d, restEndsAt: undefined })), [onChange]);

  function removeLastSet(exerciseId: string) {
    updateExercises((ex) => ex.map((e) => (e.id === exerciseId ? { ...e, sets: e.sets.slice(0, -1) } : e)));
  }

  // Exercice retiré, récupérable quelques secondes (« Annuler »).
  const [removed, setRemoved] = useState<{ exercise: StrengthExerciseEntry; index: number } | null>(null);

  function removeExercise(id: string) {
    const index = draft.exercises.findIndex((e) => e.id === id);
    if (index === -1) return;
    setRemoved({ exercise: draft.exercises[index], index });
    onChange((d) => ({
      ...d,
      exercises: d.exercises.filter((e) => e.id !== id),
      activeExerciseId: d.activeExerciseId === id ? undefined : d.activeExerciseId,
    }));
  }

  function restoreExercise() {
    if (!removed) return;
    const { exercise, index } = removed;
    onChange((d) => {
      if (d.exercises.some((e) => e.id === exercise.id)) return d;
      const exercises = [...d.exercises];
      exercises.splice(Math.min(index, exercises.length), 0, exercise);
      return { ...d, exercises, activeExerciseId: exercise.id };
    });
  }

  function addExercise(exercise: StrengthExerciseEntry) {
    onChange((d) =>
      prefillFromHistory(
        {
          ...d,
          exercises: [...d.exercises.filter((e) => e.exerciseName.trim() !== ''), exercise],
          activeExerciseId: exercise.id,
        },
        sessions,
        [exercise.id],
      ),
    );
    scrollToActive.current = true;
  }

  function loadDay(dayId: string) {
    if (!selectedProgram) return;
    const day = selectedProgram.days.find((d) => d.id === dayId);
    const targets = selectedProgram.strengthTargets.filter((t) => t.dayId === dayId);
    if (!day || targets.length === 0) return;
    const exercises = targets.map(exerciseFromTarget);
    onChange((d) =>
      prefillFromHistory(
        { ...d, name: day.name, exercises, doneSetIds: [], suggestedSetIds: [], activeExerciseId: exercises[0].id },
        sessions,
      ),
    );
    setPendingDayId(null);
    setShowDays(false);
    setShowDetails(false);
  }

  function requestDay(dayId: string) {
    if (hasEnteredValues(draft)) setPendingDayId(dayId);
    else loadDay(dayId);
  }

  function setDone() {
    scrollToActive.current = true;
    const setId = active ? currentSetId(active, draft.doneSetIds) : undefined;
    onChange(markCurrentSetDone);
    if (active && setId) {
      // Dans un superset, on enchaîne sur l'exercice suivant : repos en fin de tour seulement.
      if (!supersetNextExercise(draft, active.id, setId)) startRest();
      // Le minuteur s'affiche en bas : on garde le prochain bouton au-dessus.
      requestAnimationFrame(() => doneButtonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    }
  }

  const activeCurrentSetId = active ? currentSetId(active, draft.doneSetIds) : undefined;
  const nextExercise = nextExerciseWithWork(draft);
  const supersetNext =
    active && activeCurrentSetId ? supersetNextExercise(draft, active.id, activeCurrentSetId) : undefined;

  function wrapBlock(block: StrengthExerciseEntry[], nodes: ReactNode[]) {
    if (block.length < 2) return nodes;
    return (
      <div
        key={`superset-${block[0].id}`}
        role="group"
        aria-label="Superset"
        className="-mx-2 rounded-xl border-2 border-dashed border-ember-300 p-0.5 space-y-1.5"
      >
        {nodes}
      </div>
    );
  }
  const activeSetIndex = active && activeCurrentSetId ? active.sets.findIndex((s) => s.id === activeCurrentSetId) : -1;

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2 min-h-11">
        {/* Date, nom, programme et choix du jour repliés sur une ligne : les exercices d'abord. */}
        <h2 className="min-w-0">
        <button
          type="button"
          aria-expanded={showDetails}
          aria-label={`Séance ${draft.name.trim() || 'sans nom'} du ${formatShortDate(draft.date)} : modifier date, nom, programme ou jour`}
          onClick={() => setShowDetails((v) => !v)}
          className="min-w-0 min-h-11 flex items-center gap-1.5 text-left"
        >
          <span className="text-base font-semibold truncate">{draft.name.trim() || 'Nouvelle séance'}</span>
          <span className="shrink-0 text-sm text-ash-500">· {formatShortDate(draft.date)}</span>
          <span aria-hidden className="shrink-0 text-ember-600">
            {showDetails ? '▴' : '✎'}
          </span>
        </button>
        </h2>
        <button
          type="button"
          className="h-11 px-3 -mr-1 shrink-0 rounded-lg text-sm font-medium text-ash-600 active:bg-ash-100"
          onClick={onCancel}
        >
          Annuler
        </button>
      </div>

      {showDetails && (
      <>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label>Date</Label>
          <Input
            type="date"
            className="h-11 text-base"
            value={draft.date}
            onChange={(e) => onChange((d) => ({ ...d, date: e.target.value }))}
          />
        </div>
        <div>
          <Label>Nom</Label>
          <Input
            className="h-11 text-base"
            value={draft.name}
            onChange={(e) => onChange((d) => ({ ...d, name: e.target.value }))}
            placeholder="ex: Upper 1"
          />
        </div>
      </div>
      <div>
        <Label>Programme</Label>
        <select
          className="w-full h-11 px-3 rounded-lg border border-ash-300 bg-white text-base"
          value={draft.programId}
          onChange={(e) => onChange((d) => ({ ...d, programId: e.target.value }))}
        >
          <option value="">Aucun</option>
          {data.programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {selectedProgram && selectedProgram.strengthTargets.length > 0 && (
        <div className="border border-ember-200 bg-ember-50 rounded-lg">
          <button
            type="button"
            aria-expanded={showDays}
            onClick={() => setShowDays((v) => !v)}
            className="w-full min-h-11 px-3 flex items-center justify-between text-sm font-semibold text-ember-700"
          >
            <span>{showDays ? 'Choisir un jour ou un exercice' : 'Changer de jour / ajouter un exercice'}</span>
            <span aria-hidden>{showDays ? '▴' : '▾'}</span>
          </button>
          {showDays && (
            <div className="px-3 pb-3 space-y-3">
              {pendingDayId && (
                <div role="alert" className="bg-white border border-red-200 rounded-lg p-2 space-y-2">
                  <p className="text-sm text-red-700">
                    Remplacer les exercices de la séance ? Les valeurs saisies seront perdues.
                  </p>
                  <div className="flex gap-2">
                    <Button variant="danger" className="h-11 flex-1" onClick={() => loadDay(pendingDayId)}>
                      Remplacer
                    </Button>
                    <Button variant="secondary" className="h-11 flex-1" onClick={() => setPendingDayId(null)}>
                      Garder
                    </Button>
                  </div>
                </div>
              )}
              {selectedProgram.days.map((day) => {
                const dayTargets = selectedProgram.strengthTargets.filter((t) => t.dayId === day.id);
                if (dayTargets.length === 0) return null;
                return (
                  <div key={day.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-ember-800">{day.name}</p>
                      <button
                        type="button"
                        className="min-h-11 px-3 rounded-lg bg-ember-600 text-ash-100 text-sm font-medium"
                        onClick={() => requestDay(day.id)}
                      >
                        Faire ce jour
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {dayTargets.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => addExercise(exerciseFromTarget(t))}
                          className="min-h-9 text-sm px-3 rounded-full border border-ember-300 bg-white text-ember-700 active:bg-ember-100"
                        >
                          + {t.exerciseName}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      </>
      )}

      <div className="space-y-2">
        {supersetBlocks(draft.exercises).map((block) => wrapBlock(block, block.map((ex) => {
          const isActive = ex.id === activeId;
          const doneCount = ex.sets.filter((s) => draft.doneSetIds.includes(s.id)).length;
          const allDone = ex.sets.length > 0 && doneCount === ex.sets.length;
          const lastPerformance = ex.exerciseName ? getLastPerformance(data.strengthSessions, ex.exerciseName) : null;
          // Règle de progression : 1er set de la dernière fois au haut de la fourchette → monter le poids.
          const target = findProgramTarget(selectedProgram, draft.name, ex.exerciseName);
          const increaseDue = !!lastPerformance && isWeightIncreaseDue(lastPerformance.sets, target?.targetRepsMax);

          if (!isActive) {
            return (
              <div key={ex.id} ref={(el) => void (el ? cardRefs.current.set(ex.id, el) : cardRefs.current.delete(ex.id))}>
                <button
                  type="button"
                  onClick={() => onChange((d) => ({ ...d, activeExerciseId: ex.id }))}
                  className={`w-full min-h-12 px-3 flex items-center justify-between gap-2 rounded-lg border text-left ${
                    allDone ? 'border-green-200 bg-green-50' : 'border-ash-200 bg-white'
                  }`}
                >
                  <span className="font-medium truncate">{ex.exerciseName.trim() || 'Exercice sans nom'}</span>
                  {increaseDue && doneCount === 0 && (
                    <span className="shrink-0 ml-auto text-xs font-semibold text-ember-700">↑ poids</span>
                  )}
                  <span className={`shrink-0 text-sm ${allDone ? 'text-green-700 font-semibold' : 'text-ash-500'}`}>
                    {allDone ? '✓ ' : ''}
                    {doneCount}/{ex.sets.length} sets
                  </span>
                </button>
              </div>
            );
          }

          const otherNames = [
            ...new Set(
              draft.exercises
                .filter((other) => other.id !== ex.id && other.exerciseName.trim())
                .map((other) => other.exerciseName),
            ),
          ];
          const moreOpen = moreOpenId === ex.id;
          const notesInput = (
            <Input
              aria-label={`Notes ${ex.exerciseName.trim() || "de l'exercice"}`}
              className="h-11 text-base placeholder:text-ash-400"
              value={ex.notes ?? ''}
              onChange={(e) => patchExercise(ex.id, { notes: e.target.value })}
              placeholder="Notes"
            />
          );
          const trimmedName = ex.exerciseName.trim();
          const normalizedName = normalizeExerciseName(ex.exerciseName);
          const isOffProgram =
            !!selectedProgram &&
            !!trimmedName &&
            !selectedProgram.strengthTargets.some((t) => normalizeExerciseName(t.exerciseName) === normalizedName);

          return (
            <div
              key={ex.id}
              ref={(el) => void (el ? cardRefs.current.set(ex.id, el) : cardRefs.current.delete(ex.id))}
              className="border border-ember-400 bg-white rounded-xl p-2.5 space-y-2 scroll-mt-3"
            >
              {/* En-tête : nom (modifiable), options ⋯, et ✕ pour retirer l'exercice. */}
              <div className="flex gap-1 items-center">
                <input
                  aria-label="Nom de l'exercice"
                  className="flex-1 min-w-0 h-10 px-1.5 -ml-1 rounded-lg bg-transparent text-base font-semibold border border-transparent focus:border-ash-300 focus:bg-white focus:outline-none placeholder:text-ash-400 placeholder:font-normal"
                  placeholder="Nom de l'exercice"
                  value={ex.exerciseName}
                  onChange={(e) => patchExercise(ex.id, { exerciseName: e.target.value })}
                />
                <button
                  type="button"
                  aria-label="Plus d'options pour l'exercice"
                  aria-expanded={moreOpen}
                  className={`w-10 h-10 shrink-0 rounded-lg text-xl font-bold ${
                    moreOpen ? 'bg-ash-200 text-ash-800' : 'text-ash-500 active:bg-ash-100'
                  }`}
                  onClick={() => setMoreOpenId(moreOpen ? null : ex.id)}
                >
                  ⋯
                </button>
                <button
                  type="button"
                  aria-label={`Retirer ${ex.exerciseName.trim() || "l'exercice"}`}
                  className="w-10 h-10 -mr-1 shrink-0 flex items-center justify-center rounded-full active:bg-red-50"
                  onClick={() => {
                    setMoreOpenId(null);
                    removeExercise(ex.id);
                  }}
                >
                  <span aria-hidden className="text-red-600 text-xl font-bold leading-none">
                    ✕
                  </span>
                </button>
              </div>

              {increaseDue && target && lastPerformance && (
                <p className="-mt-1 px-0.5 text-sm text-ember-700">
                  <span className="font-semibold">↑ Monte le poids</span> : {lastPerformance.sets.find((s) => s.reps > 0)?.reps}{' '}
                  reps au 1er set la dernière fois ({formatRepRange(target.targetRepsMin, target.targetRepsMax)})
                </p>
              )}

              {isOffProgram && otherNames.length > 0 && (
                <div className="text-sm">
                  {ex.variantOf ? (
                    <div className="flex items-center gap-2 text-ash-600">
                      <span>
                        ↳ Variante de <span className="font-medium">{ex.variantOf}</span>
                      </span>
                      <button
                        type="button"
                        className="min-h-9 text-ember-600 underline"
                        onClick={() => {
                          setVariantPromptId(ex.id);
                          setVariantSelectDraft(ex.variantOf!);
                        }}
                      >
                        modifier
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setVariantPromptId(ex.id);
                        setVariantSelectDraft(otherNames[0]);
                      }}
                      className="min-h-9 text-amber-800 bg-amber-100 rounded-lg px-2"
                    >
                      ⚠️ Hors programme — variante ?
                    </button>
                  )}
                </div>
              )}

              {moreOpen && (
                <div className="rounded-lg bg-ash-50 border border-ash-200 p-2 space-y-2">
                  {lastPerformance && (
                    <p className="text-xs text-ash-500">
                      Dernière fois ({formatShortDate(lastPerformance.date)}) :{' '}
                      {formatSetsSummary(lastPerformance.sets)}
                    </p>
                  )}
                  {/* Nombre de sets : − / + compacts. */}
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-ash-600">Sets</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Retirer le dernier set"
                        disabled={ex.sets.length === 0}
                        onClick={() => removeLastSet(ex.id)}
                        className="w-9 h-9 rounded-full border border-ash-300 bg-white text-lg leading-none text-ash-700 active:bg-ash-100 disabled:opacity-30"
                      >
                        −
                      </button>
                      <span className="w-7 text-center font-semibold tabular-nums">{ex.sets.length}</span>
                      <button
                        type="button"
                        aria-label="Ajouter un set"
                        onClick={() => addSet(ex.id)}
                        className="w-9 h-9 rounded-full border border-ash-300 bg-white text-lg leading-none text-ash-700 active:bg-ash-100"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  {notesInput}
                </div>
              )}

              {ex.sets.length > 0 && (
                <div className="grid grid-cols-[2.25rem_1fr_1fr] gap-x-1 min-[400px]:grid-cols-[2.75rem_1fr_1fr] min-[400px]:gap-x-1.5 gap-y-1.5 items-center">
                  <span />
                  <span className="text-[11px] font-medium text-ash-400 text-center leading-none">Reps</span>
                  <span className="text-[11px] font-medium text-ash-400 text-center leading-none">kg</span>
                  {ex.sets.map((s, i) => {
                    const lastSet = lastPerformance?.sets[i];
                    const done = draft.doneSetIds.includes(s.id);
                    const current = s.id === activeCurrentSetId;
                    return (
                      <div key={s.id} className="contents">
                        <button
                          type="button"
                          aria-label={done ? `Set ${i + 1} fait, décocher` : `Cocher le set ${i + 1}`}
                          aria-pressed={done}
                          onClick={() => {
                            onChange((d) => toggleSetDone(d, s.id));
                            if (!done && !supersetNextExercise(draft, ex.id, s.id)) startRest();
                          }}
                          className="h-11 flex items-center justify-center rounded-lg active:bg-ash-100"
                        >
                          {/* Petit rond : numéro du set, cerclé pour le set en cours, ✓ vert une fois fait. */}
                          <span
                            aria-hidden
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-sm tabular-nums ${
                              done
                                ? 'bg-green-600 text-white font-semibold'
                                : current
                                  ? 'border-2 border-ember-500 text-ember-700 font-semibold'
                                  : 'border border-ash-300 text-ash-500'
                            }`}
                          >
                            {done ? '✓' : i + 1}
                          </span>
                        </button>
                        <StepperInput
                          label={`Répétitions set ${i + 1}`}
                          value={s.reps}
                          step={1}
                          placeholder={lastSet ? `${lastSet.reps}` : 'reps'}
                          muted={isSuggested(draft, s.id)}
                          onChange={(reps) => updateSet(ex.id, s.id, { reps })}
                        />
                        <StepperInput
                          label={`Poids set ${i + 1}`}
                          value={s.weightKg}
                          step={2.5}
                          decimal
                          placeholder={lastSet ? formatDecimal(lastSet.weightKg) : 'kg'}
                          muted={isSuggested(draft, s.id)}
                          onChange={(weightKg) => updateSet(ex.id, s.id, { weightKg })}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {ex.sets.length === 0 && (
                <button
                  type="button"
                  className="h-8 px-2 -ml-2 rounded-lg text-sm font-medium text-ember-700 active:bg-ember-50"
                  onClick={() => addSet(ex.id)}
                >
                  + Set
                </button>
              )}

              {activeCurrentSetId ? (
                <Button ref={doneButtonRef} className="w-full h-12 text-base" onClick={setDone}>
                  Set {activeSetIndex + 1} fait ✓
                  {supersetNext ? ` → ${supersetNext.exerciseName.trim() || 'suivant'}` : ''}
                </Button>
              ) : (
                nextExercise ? (
                  <Button className="w-full h-12 text-base" onClick={setDone}>
                    Exercice suivant : {nextExercise.exerciseName.trim() || 'sans nom'} →
                  </Button>
                ) : (
                  // Tout est fait : on enregistre d'ici, sans descendre en bas du formulaire.
                  ex.sets.length > 0 && (
                    <Button className="w-full h-12 text-base" onClick={() => setNothingToSave(!onSubmit())}>
                      Terminer la séance ✓
                    </Button>
                  )
                )
              )}

              {/* Un ressenti déjà noté reste visible ; sinon il se note depuis « ⋯ ». */}
              {!!ex.notes && !moreOpen && notesInput}
            </div>
          );
        })))}
      </div>

      <button
        type="button"
        className="w-full h-11 rounded-lg border border-dashed border-ash-300 text-sm font-medium text-ash-600 active:bg-ash-100"
        onClick={() => addExercise(emptyExercise())}
      >
        + Ajouter un exercice
      </button>

      <Input
        className="h-11 text-base placeholder:text-ash-400"
        aria-label="Notes de séance"
        value={draft.notes}
        onChange={(e) => onChange((d) => ({ ...d, notes: e.target.value }))}
        placeholder="Notes"
      />

      {nothingToSave && (
        <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg p-2">
          Rien à enregistrer : coche les sets faits (✓) ou modifie leurs valeurs.
        </p>
      )}
      <Button className="w-full h-12 text-base" onClick={() => setNothingToSave(!onSubmit())}>
        Enregistrer la séance
      </Button>

      {draft.restEndsAt && (
        <>
          {/* Place pour faire défiler le bas du formulaire au-dessus du minuteur. */}
          <div aria-hidden className="h-16" />
          <RestTimer endsAt={draft.restEndsAt} onAdjust={adjustRest} onDismiss={stopRest} />
        </>
      )}

      {removed && (
        <UndoToast
          key={removed.exercise.id}
          message={`${removed.exercise.exerciseName.trim() || 'Exercice'} retiré`}
          onUndo={restoreExercise}
          onClose={() => setRemoved(null)}
          offsetRem={draft.restEndsAt ? 3.75 : 0}
        />
      )}

      {variantPromptId &&
        (() => {
          const ex = draft.exercises.find((e) => e.id === variantPromptId);
          if (!ex) return null;
          const otherNames = [
            ...new Set(
              draft.exercises
                .filter((other) => other.id !== ex.id && other.exerciseName.trim())
                .map((other) => other.exerciseName),
            ),
          ];
          return (
            <div
              className="fixed inset-0 bg-black/30 flex items-end justify-center z-50 p-3"
              onClick={() => setVariantPromptId(null)}
            >
              <div
                role="dialog"
                aria-modal="true"
                className="bg-white rounded-xl p-4 max-w-sm w-full shadow-lg space-y-3 mb-[env(safe-area-inset-bottom)]"
                onClick={(e) => e.stopPropagation()}
              >
                <h3 className="text-base font-semibold">"{ex.exerciseName}" n'est pas dans le programme</h3>
                <p className="text-sm text-ash-600">Est-ce une variante d'un exercice prévu ?</p>
                <select
                  className="w-full h-11 px-2 rounded-lg border border-ash-300 bg-white text-base"
                  value={variantSelectDraft}
                  onChange={(e) => setVariantSelectDraft(e.target.value)}
                >
                  {otherNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <div className="flex flex-col gap-2">
                  <Button
                    className="h-11"
                    onClick={() => {
                      patchExercise(ex.id, { variantOf: variantSelectDraft });
                      setVariantPromptId(null);
                    }}
                  >
                    Valider
                  </Button>
                  <Button
                    variant="secondary"
                    className="h-11"
                    onClick={() => {
                      patchExercise(ex.id, { variantOf: undefined });
                      setVariantPromptId(null);
                    }}
                  >
                    Ce n'est pas une variante
                  </Button>
                </div>
              </div>
            </div>
          );
        })()}
    </Card>
  );
}
