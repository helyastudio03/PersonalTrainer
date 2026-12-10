import { useState } from 'react';
import { v4 as uuid } from 'uuid';
import type { UseAppData } from '../lib/useAppData';
import type { MuscleGroup, Program, StrengthExerciseEntry, StrengthSession, StrengthSet } from '../types';
import { Button, Card, Input, RECORD_COLOR, RecordStar } from './ui';
import { StepperInput } from './StepperInput';
import { formatShortDate } from '../lib/dates';
import { formatSetsSummary } from '../lib/records';
import type { WeightRepsRecord } from '../lib/records';
import { getMuscleGroupColor } from '../lib/muscleColors';

const selectClassName =
  'w-full h-11 px-3 rounded-lg border border-ash-300 bg-white text-base';

// Carte d'une séance enregistrée (page Séances) : affichage, édition des
// métadonnées et d'un exercice à la fois, duplication, suppression.
export function SessionCard({
  session,
  programs,
  exerciseMuscleGroups,
  recordsByExerciseDate,
  updateStrengthSession,
  deleteStrengthSession,
  onDuplicate,
}: {
  session: StrengthSession;
  programs: Program[];
  exerciseMuscleGroups: Record<string, MuscleGroup>;
  recordsByExerciseDate: Map<string, WeightRepsRecord[]>;
  updateStrengthSession: UseAppData['updateStrengthSession'];
  deleteStrengthSession: UseAppData['deleteStrengthSession'];
  onDuplicate: (session: StrengthSession) => void;
}) {
  const [editingMeta, setEditingMeta] = useState(false);
  const [metaDate, setMetaDate] = useState(session.date);
  const [metaName, setMetaName] = useState(session.name ?? '');
  const [metaProgramId, setMetaProgramId] = useState(session.programId ?? '');
  const [metaNotes, setMetaNotes] = useState(session.notes ?? '');

  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);
  const [exerciseDraft, setExerciseDraft] = useState<StrengthSet[]>([]);
  const [exerciseNotesDraft, setExerciseNotesDraft] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const [confirmingRemoveExercise, setConfirmingRemoveExercise] = useState(false);

  function startEditMeta() {
    setMetaDate(session.date);
    setMetaName(session.name ?? '');
    setMetaProgramId(session.programId ?? '');
    setMetaNotes(session.notes ?? '');
    setEditingMeta(true);
    setShowActions(false);
  }

  function saveMeta() {
    updateStrengthSession({
      ...session,
      date: metaDate,
      name: metaName.trim() || undefined,
      programId: metaProgramId || undefined,
      notes: metaNotes.trim() || undefined,
    });
    setEditingMeta(false);
  }

  function startEditExercise(entry: StrengthExerciseEntry) {
    setEditingExerciseId(entry.id);
    setExerciseDraft(entry.sets.map((s) => ({ ...s })));
    setExerciseNotesDraft(entry.notes ?? '');
    setConfirmingRemoveExercise(false);
  }

  function updateDraftSet(setId: string, patch: Partial<StrengthSet>) {
    setExerciseDraft((sets) => sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)));
  }

  function addDraftSet() {
    setExerciseDraft((sets) => [...sets, { id: uuid(), reps: 8, weightKg: 0 }]);
  }

  function removeDraftSet(setId: string) {
    setExerciseDraft((sets) => sets.filter((s) => s.id !== setId));
  }

  function saveExercise() {
    const filledSets = exerciseDraft.filter((s) => s.reps !== 0 || s.weightKg !== 0);
    if (filledSets.length === 0) return;
    updateStrengthSession({
      ...session,
      exercises: session.exercises.map((e) =>
        e.id === editingExerciseId
          ? { ...e, sets: filledSets, notes: exerciseNotesDraft.trim() || undefined }
          : e,
      ),
    });
    setEditingExerciseId(null);
  }

  function removeExerciseFromSession(entryId: string) {
    if (session.exercises.length <= 1) {
      deleteStrengthSession(session.id);
      return;
    }
    updateStrengthSession({
      ...session,
      exercises: session.exercises.filter((e) => e.id !== entryId),
    });
    setEditingExerciseId(null);
  }

  return (
    <Card>
      {editingMeta ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Input
              value={metaName}
              onChange={(e) => setMetaName(e.target.value)}
              placeholder="Nom (ex: Upper 1)"
              aria-label="Nom de la séance"
              className="h-11 text-base"
            />
            <Input
              type="date"
              value={metaDate}
              onChange={(e) => setMetaDate(e.target.value)}
              aria-label="Date de la séance"
              className="h-11 text-base"
            />
          </div>
          <select
            className={selectClassName}
            aria-label="Programme"
            value={metaProgramId}
            onChange={(e) => setMetaProgramId(e.target.value)}
          >
            <option value="">Aucun programme</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <Input
            value={metaNotes}
            onChange={(e) => setMetaNotes(e.target.value)}
            placeholder="Notes (optionnel): fatigue, douleur, ressenti..."
            className="h-11 text-base"
          />
          <div className="flex gap-2">
            <Button className="h-11 flex-1" onClick={saveMeta}>
              Valider
            </Button>
            <Button variant="secondary" className="h-11 flex-1" onClick={() => setEditingMeta(false)}>
              Annuler
            </Button>
          </div>
        </div>
      ) : (
        (() => {
          const programName = session.programId
            ? (programs.find((p) => p.id === session.programId)?.name ?? 'programme supprimé')
            : undefined;
          return (
            <div>
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold leading-snug">
                    {session.name?.trim() || 'Séance'}{' '}
                    <span className="font-normal text-ash-500 whitespace-nowrap">· {formatShortDate(session.date)}</span>
                  </h3>
                  {programName && <p className="text-xs text-ash-500">{programName}</p>}
                </div>
                <button
                  type="button"
                  aria-expanded={showActions}
                  aria-label="Actions de la séance"
                  onClick={() => {
                    setShowActions((v) => !v);
                    setConfirmingDelete(false);
                  }}
                  className="w-11 h-11 -mt-2 -mr-2 shrink-0 rounded-lg text-xl text-ash-600 active:bg-ash-100"
                >
                  ⋯
                </button>
              </div>
              {session.notes && <p className="text-xs text-ash-600 italic mt-0.5">{session.notes}</p>}
              {showActions &&
                (confirmingDelete ? (
                  <div role="alert" className="mt-2 bg-red-50 border border-red-200 rounded-lg p-2 space-y-2">
                    <p className="text-sm font-semibold text-red-700">Supprimer cette séance ?</p>
                    <div className="flex gap-2">
                      <Button variant="danger" className="h-11 flex-1" onClick={() => deleteStrengthSession(session.id)}>
                        Supprimer
                      </Button>
                      <Button variant="secondary" className="h-11 flex-1" onClick={() => setConfirmingDelete(false)}>
                        Annuler
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    <Button
                      variant="secondary"
                      className="h-11"
                      onClick={() => {
                        setShowActions(false);
                        onDuplicate(session);
                      }}
                    >
                      ⧉ Refaire
                    </Button>
                    <Button variant="secondary" className="h-11" onClick={startEditMeta}>
                      ✏️ Modifier
                    </Button>
                    <Button variant="danger" className="h-11" onClick={() => setConfirmingDelete(true)}>
                      ✕ Supprimer
                    </Button>
                  </div>
                ))}
            </div>
          );
        })()
      )}

      <div className="mt-2 space-y-1">
        {session.exercises.map((e) => {
          const records = recordsByExerciseDate.get(`${e.exerciseName}__${session.date}`) ?? [];
          if (editingExerciseId === e.id) {
            return (
              <div key={e.id} className="border-2 border-ember-400 rounded-lg p-2 space-y-2">
                <p className="font-semibold">{e.exerciseName}</p>
                <div className="grid grid-cols-[1.75rem_1fr_1fr] gap-1.5 items-center">
                  <span />
                  <span className="text-xs font-semibold text-ash-500 text-center">Reps</span>
                  <span className="text-xs font-semibold text-ash-500 text-center">Poids (kg)</span>
                  {exerciseDraft.map((s, i) => (
                    <div key={s.id} className="contents">
                      <span className="text-xs text-ash-500 text-center">#{i + 1}</span>
                      <StepperInput
                        label={`Répétitions série ${i + 1}`}
                        value={s.reps}
                        step={1}
                        placeholder="reps"
                        onChange={(reps) => updateDraftSet(s.id, { reps })}
                      />
                      <StepperInput
                        label={`Poids série ${i + 1}`}
                        value={s.weightKg}
                        step={2.5}
                        decimal
                        placeholder="kg"
                        onChange={(weightKg) => updateDraftSet(s.id, { weightKg })}
                      />
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" className="h-11 flex-1" onClick={addDraftSet}>
                    + Série
                  </Button>
                  {exerciseDraft.length > 0 && (
                    <Button
                      variant="secondary"
                      className="h-11 flex-1"
                      onClick={() => removeDraftSet(exerciseDraft[exerciseDraft.length - 1].id)}
                    >
                      − Dernière série
                    </Button>
                  )}
                </div>
                <Input
                  value={exerciseNotesDraft}
                  onChange={(ev) => setExerciseNotesDraft(ev.target.value)}
                  placeholder="Ressenti (optionnel): douleur, facile, dur..."
                  className="h-11 text-base"
                />
                <div className="flex gap-2">
                  <Button className="h-11 flex-1" onClick={saveExercise}>
                    Valider
                  </Button>
                  <Button variant="secondary" className="h-11 flex-1" onClick={() => setEditingExerciseId(null)}>
                    Annuler
                  </Button>
                </div>
                {confirmingRemoveExercise ? (
                  <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-2 space-y-2">
                    <p className="text-sm font-semibold text-red-700">
                      {session.exercises.length <= 1
                        ? "C'est le seul exercice : la séance entière sera supprimée."
                        : `Retirer ${e.exerciseName} de cette séance ?`}
                    </p>
                    <div className="flex gap-2">
                      <Button variant="danger" className="h-11 flex-1" onClick={() => removeExerciseFromSession(e.id)}>
                        Retirer
                      </Button>
                      <Button
                        variant="secondary"
                        className="h-11 flex-1"
                        onClick={() => setConfirmingRemoveExercise(false)}
                      >
                        Garder
                      </Button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="w-full min-h-11 text-sm text-red-700"
                    onClick={() => setConfirmingRemoveExercise(true)}
                  >
                    Retirer l'exercice de la séance
                  </button>
                )}
              </div>
            );
          }
          return (
            <button
              key={e.id}
              type="button"
              onClick={() => startEditExercise(e)}
              aria-label={`Modifier ${e.exerciseName}`}
              className="w-full flex items-stretch gap-2 text-left rounded-lg px-1 py-1 active:bg-ash-100"
            >
              <span
                className="w-1 rounded-full shrink-0"
                style={{ backgroundColor: getMuscleGroupColor(exerciseMuscleGroups[e.exerciseName]) }}
              />
              {/* Exercice, performance et record sur une même ligne ; ne passe à
                  la ligne que si la place manque. */}
              <span className="flex-1 min-w-0 flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="mr-auto text-ash-600">
                  {e.exerciseName}
                  {e.variantOf && <span className="text-ash-400 italic"> (var. de {e.variantOf})</span>}
                </span>
                {records.length > 0 && (
                  <span
                    className="whitespace-nowrap text-xs inline-flex items-center gap-0.5 self-center"
                    style={{ color: RECORD_COLOR }}
                    aria-label={`Record : ${records
                      .map((r) => `${r.weightKg} kg, ${r.previousMaxReps}→${r.maxReps} reps`)
                      .join(' ; ')}`}
                  >
                    <RecordStar />
                    {records
                      .map((r) => (records.length > 1 ? `${r.weightKg}kg ` : '') + `${r.previousMaxReps}→${r.maxReps}`)
                      .join(' · ')}
                  </span>
                )}
                {/* La performance en dernier : alignée à droite sur toutes les lignes. */}
                <span className="ml-auto whitespace-nowrap font-medium">{formatSetsSummary(e.sets)}</span>
                {e.notes && <span className="basis-full text-ash-500 italic">{e.notes}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
