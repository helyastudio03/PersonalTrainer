import { useState } from 'react';
import { v4 as uuid } from 'uuid';
import type { UseAppData } from '../lib/useAppData';
import type { MuscleGroup, Program, StrengthExerciseEntry, StrengthSession, StrengthSet } from '../types';
import { Button, Card, Input, RECORD_COLOR, RecordStar } from './ui';
import { StepperInput } from './StepperInput';
import { EffortSelect } from './EffortSelect';
import { formatShortDate } from '../lib/dates';
import { formatSetsSummary } from '../lib/records';
import type { GroupRecordBreak } from '../lib/records';
import { getMuscleGroupColor } from '../lib/muscleColors';
import { formatDecimal } from '../lib/format';
import { supersetBlocks } from '../lib/supersets';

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
  onRemoved,
}: {
  session: StrengthSession;
  programs: Program[];
  exerciseMuscleGroups: Record<string, MuscleGroup>;
  recordsByExerciseDate: Map<string, GroupRecordBreak[]>;
  updateStrengthSession: UseAppData['updateStrengthSession'];
  deleteStrengthSession: UseAppData['deleteStrengthSession'];
  onDuplicate: (session: StrengthSession) => void;
  // Après une suppression : la séance telle qu'elle était, pour « Annuler ».
  onRemoved: (message: string, before: StrengthSession) => void;
}) {
  const [editingMeta, setEditingMeta] = useState(false);
  const [metaDate, setMetaDate] = useState(session.date);
  const [metaName, setMetaName] = useState(session.name ?? '');
  const [metaProgramId, setMetaProgramId] = useState(session.programId ?? '');
  const [metaNotes, setMetaNotes] = useState(session.notes ?? '');

  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);
  const [exerciseDraft, setExerciseDraft] = useState<StrengthSet[]>([]);
  const [exerciseNotesDraft, setExerciseNotesDraft] = useState('');
  const [showActions, setShowActions] = useState(false);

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

  function deleteSession() {
    deleteStrengthSession(session.id);
    onRemoved('Séance supprimée', session);
  }

  function removeExerciseFromSession(entryId: string) {
    if (session.exercises.length <= 1) {
      deleteSession();
      return;
    }
    const removed = session.exercises.find((e) => e.id === entryId);
    updateStrengthSession({
      ...session,
      exercises: session.exercises.filter((e) => e.id !== entryId),
    });
    setEditingExerciseId(null);
    onRemoved(`${removed?.exerciseName.trim() || 'Exercice'} retiré`, session);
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
            aria-label="Notes de séance"
            placeholder="Notes"
            className="h-11 text-base placeholder:text-ash-400"
          />
          <p className="text-xs text-ash-500">Touche un exercice ci-dessous pour corriger ses sets.</p>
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
          // Avec un seul programme, son nom sur chaque séance n'apprend rien.
          const onlyProgram = programs.length === 1 && programs[0].id === session.programId;
          const programName = session.programId && !onlyProgram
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
                  }}
                  className="w-11 h-11 -mt-2 -mr-2 shrink-0 rounded-lg text-xl text-ash-600 active:bg-ash-100"
                >
                  ⋯
                </button>
              </div>
              {session.notes && <p className="text-xs text-ash-600 italic mt-0.5">{session.notes}</p>}
              {showActions && (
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
                  <Button variant="danger" className="h-11" onClick={deleteSession}>
                    ✕ Supprimer
                  </Button>
                </div>
              )}
            </div>
          );
        })()
      )}

      {/* Une grille commune : les records et les performances s'alignent d'une ligne à l'autre. */}
      <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)_auto_auto] gap-x-2 gap-y-1">
        {(() => {
        const renderEntry = (e: StrengthExerciseEntry) => {
          const records = recordsByExerciseDate.get(`${e.exerciseName}__${session.date}`) ?? [];
          if (editingExerciseId === e.id) {
            return (
              <div key={e.id} className="col-span-full border-2 border-ember-400 rounded-lg p-2 space-y-2">
                <p className="font-semibold">{e.exerciseName}</p>
                <div className="grid grid-cols-[1.5rem_1fr_1fr_2.75rem] gap-1 min-[400px]:grid-cols-[1.75rem_1fr_1fr_3.5rem] min-[400px]:gap-1.5 items-center">
                  <span />
                  <span className="text-xs font-semibold text-ash-500 text-center">Reps</span>
                  <span className="text-xs font-semibold text-ash-500 text-center">kg</span>
                  <span className="text-xs font-semibold text-ash-500 text-center">Effort</span>
                  {exerciseDraft.map((s, i) => (
                    <div key={s.id} className="contents">
                      <span className="text-xs text-ash-500 text-center">#{i + 1}</span>
                      <StepperInput
                        label={`Répétitions set ${i + 1}`}
                        value={s.reps}
                        step={1}
                        placeholder="reps"
                        onChange={(reps) => updateDraftSet(s.id, { reps })}
                      />
                      <StepperInput
                        label={`Poids set ${i + 1}`}
                        value={s.weightKg}
                        step={2.5}
                        decimal
                        placeholder="kg"
                        onChange={(weightKg) => updateDraftSet(s.id, { weightKg })}
                      />
                      <EffortSelect
                        label={`Effort set ${i + 1}`}
                        value={s.effort}
                        onChange={(effort) => updateDraftSet(s.id, { effort })}
                      />
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" className="h-11 flex-1" onClick={addDraftSet}>
                    + Set
                  </Button>
                  {exerciseDraft.length > 0 && (
                    <Button
                      variant="secondary"
                      className="h-11 flex-1"
                      onClick={() => removeDraftSet(exerciseDraft[exerciseDraft.length - 1].id)}
                    >
                      − Dernier set
                    </Button>
                  )}
                </div>
                <Input
                  value={exerciseNotesDraft}
                  onChange={(ev) => setExerciseNotesDraft(ev.target.value)}
                  aria-label={`Notes ${e.exerciseName}`}
                  placeholder="Notes"
                  className="h-11 text-base placeholder:text-ash-400"
                />
                <div className="flex gap-2">
                  <Button className="h-11 flex-1" onClick={saveExercise}>
                    Valider
                  </Button>
                  <Button variant="secondary" className="h-11 flex-1" onClick={() => setEditingExerciseId(null)}>
                    Annuler
                  </Button>
                </div>
                <button
                  type="button"
                  className="w-full min-h-11 text-sm text-red-700"
                  onClick={() => removeExerciseFromSession(e.id)}
                >
                  {session.exercises.length <= 1 ? 'Supprimer la séance (seul exercice)' : "Retirer l'exercice de la séance"}
                </button>
              </div>
            );
          }
          // Hors « Modifier », une ligne ne réagit pas au toucher (pas de modification
          // ouverte par erreur en faisant défiler l'historique).
          const Row = editingMeta ? 'button' : 'div';
          return (
            <Row
              key={e.id}
              {...(editingMeta
                ? { type: 'button' as const, onClick: () => startEditExercise(e), 'aria-label': `Modifier ${e.exerciseName}` }
                : {})}
              className={`col-span-full grid grid-cols-subgrid items-baseline text-left text-sm rounded-lg px-1 py-1 ${
                editingMeta ? 'bg-ash-50 border border-ash-200 active:bg-ash-100' : ''
              }`}
            >
              <span
                className="w-1 self-stretch rounded-full"
                style={{ backgroundColor: getMuscleGroupColor(exerciseMuscleGroups[e.exerciseName]) }}
              />
              <span className="text-ash-600">
                {e.exerciseName}
                {e.variantOf && <span className="text-ash-400 italic"> (var. de {e.variantOf})</span>}
              </span>
              <span className="text-right whitespace-nowrap font-medium">{formatSetsSummary(e.sets)}</span>
              {/* Petite colonne à droite des performances : l'étoile en cas de record (vide sinon). */}
              <span
                className="inline-flex items-center self-center"
                style={{ color: RECORD_COLOR }}
                role={records.length > 0 ? 'img' : undefined}
                aria-label={
                  records.length > 0
                    ? `Record : ${records.map((r) => `${formatDecimal(r.weightKg)} kg, ${r.previousReps.join('-')} → ${r.reps.join('-')}`).join(' ; ')}`
                    : undefined
                }
              >
                {/* Juste l'étoile (le détail reste lu par les lecteurs d'écran). */}
                {records.length > 0 && <RecordStar />}
              </span>
              {e.notes && <span className="col-start-2 col-span-3 text-ash-500 italic">{e.notes}</span>}
            </Row>
          );
        };
        // Supersets : leurs exercices dans un encadré pointillé, comme dans le programme.
        return supersetBlocks(session.exercises).map((block) =>
          block.length < 2 ? (
            renderEntry(block[0])
          ) : (
            <div
              key={`superset-${block[0].id}`}
              role="group"
              aria-label="Superset"
              className="col-span-full grid grid-cols-subgrid gap-y-1 -mx-1 px-0 py-0.5 rounded-lg border-2 border-dashed border-ember-300"
            >
              {block.map(renderEntry)}
            </div>
          ),
        );
        })()}
      </div>
    </Card>
  );
}
