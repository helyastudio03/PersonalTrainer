import { useState } from 'react';
import { v4 as uuid } from 'uuid';
import type { UseAppData } from '../lib/useAppData';
import type { MuscleGroup, Program, StrengthExerciseEntry, StrengthSession, StrengthSet } from '../types';
import { Button, Card, IconButton, Input, NumberInput, RECORD_COLOR, RecordStar } from './ui';
import { formatSetsSummary } from '../lib/records';
import type { WeightRepsRecord } from '../lib/records';
import { getMuscleGroupColor } from '../lib/muscleColors';

const selectClassName =
  'px-3 py-1.5 rounded-lg border border-ash-300 bg-white text-sm';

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

  function startEditMeta() {
    setMetaDate(session.date);
    setMetaName(session.name ?? '');
    setMetaProgramId(session.programId ?? '');
    setMetaNotes(session.notes ?? '');
    setEditingMeta(true);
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

  function removeExerciseFromSession(entryId: string) {
    if (session.exercises.length <= 1) {
      deleteStrengthSession(session.id);
      return;
    }
    updateStrengthSession({
      ...session,
      exercises: session.exercises.filter((e) => e.id !== entryId),
    });
  }

  return (
    <Card>
      {editingMeta ? (
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-1.5 items-center">
            <Input
              value={metaName}
              onChange={(e) => setMetaName(e.target.value)}
              placeholder="Nom (ex: Upper 1)"
              className="w-32"
            />
            <Input
              type="date"
              value={metaDate}
              onChange={(e) => setMetaDate(e.target.value)}
              className="w-36"
            />
            <select
              className={selectClassName}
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
            <IconButton
              variant="secondary"
              hoverOnly={false}
              onClick={saveMeta}
              title="Valider"
              aria-label="Valider"
            >
              ✓
            </IconButton>
            <IconButton
              variant="secondary"
              hoverOnly={false}
              onClick={() => setEditingMeta(false)}
              title="Annuler"
              aria-label="Annuler"
            >
              ✕
            </IconButton>
          </div>
          <Input
            value={metaNotes}
            onChange={(e) => setMetaNotes(e.target.value)}
            placeholder="Notes (optionnel): fatigue, douleur, ressenti..."
          />
        </div>
      ) : confirmingDelete ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-ash-600">Supprimer cette séance ?</span>
          <div className="flex gap-1.5 shrink-0">
            <Button variant="danger" onClick={() => deleteStrengthSession(session.id)}>
              Confirmer
            </Button>
            <Button variant="secondary" onClick={() => setConfirmingDelete(false)}>
              Annuler
            </Button>
          </div>
        </div>
      ) : (
        (() => {
          const programName = session.programId
            ? (programs.find((p) => p.id === session.programId)?.name ?? 'programme supprimé')
            : undefined;
          const title = [programName, session.name, session.date]
            .filter((part): part is string => !!part)
            .join(' · ');
          return (
            <div className="group relative">
              <h3 className="font-semibold" title={title}>
                {title}
              </h3>
              {session.notes && <p className="text-xs text-ash-600 italic mt-0.5">{session.notes}</p>}
              <div className="absolute top-0 right-0 flex gap-1.5 items-center opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                <IconButton
                  variant="secondary"
                  hoverOnly={false}
                  onClick={() => onDuplicate(session)}
                  title="Dupliquer la séance"
                  aria-label="Dupliquer la séance"
                >
                  ⧉
                </IconButton>
                <IconButton
                  variant="secondary"
                  hoverOnly={false}
                  onClick={startEditMeta}
                  title="Modifier la date / le programme / les notes"
                  aria-label="Modifier la date, le programme ou les notes"
                >
                  ✏️
                </IconButton>
                <IconButton
                  variant="danger"
                  hoverOnly={false}
                  onClick={() => setConfirmingDelete(true)}
                  title="Supprimer la séance"
                  aria-label="Supprimer la séance"
                >
                  ✕
                </IconButton>
              </div>
            </div>
          );
        })()
      )}

      <div className="mt-1.5 grid grid-cols-[auto_minmax(4rem,auto)_1fr_auto] gap-x-2 gap-y-0.5">
        {session.exercises.map((e) =>
          editingExerciseId === e.id ? (
            <div
              key={e.id}
              className="col-span-4 border border-ember-300 rounded-lg p-2 space-y-1"
            >
              <p className="text-sm font-medium">{e.exerciseName}</p>
              {exerciseDraft.map((s, i) => (
                <div key={s.id} className="flex items-center gap-2">
                  <span className="w-5 shrink-0 text-xs text-ash-500">#{i + 1}</span>
                  <NumberInput
                    min={0}
                    placeholder="Reps"
                    value={s.reps}
                    onValueChange={(n) => updateDraftSet(s.id, { reps: n })}
                  />
                  <Input
                    type="number"
                    min={0}
                    step={0.5}
                    placeholder="Poids kg"
                    value={s.weightKg === 0 ? '' : s.weightKg}
                    onChange={(ev) =>
                      updateDraftSet(s.id, {
                        weightKg: ev.target.value ? Number(ev.target.value) : 0,
                      })
                    }
                  />
                  <button
                    className="shrink-0 text-red-600 text-sm"
                    onClick={() => removeDraftSet(s.id)}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <Input
                value={exerciseNotesDraft}
                onChange={(ev) => setExerciseNotesDraft(ev.target.value)}
                placeholder="Ressenti (optionnel): douleur, facile, dur..."
              />
              <div className="flex gap-1.5 pt-1">
                <Button variant="secondary" onClick={addDraftSet}>
                  + Série
                </Button>
                <Button onClick={saveExercise}>Valider</Button>
                <Button variant="secondary" onClick={() => setEditingExerciseId(null)}>
                  Annuler
                </Button>
              </div>
            </div>
          ) : (
            <div key={e.id} className="contents group">
              <span
                className="w-1 rounded-full self-stretch shrink-0"
                style={{ backgroundColor: getMuscleGroupColor(exerciseMuscleGroups[e.exerciseName]) }}
                title={exerciseMuscleGroups[e.exerciseName]}
              />
              <span className="text-sm text-ash-500 truncate">
                {e.exerciseName}
                {e.variantOf && (
                  <span className="text-ash-400 italic"> (var. de {e.variantOf})</span>
                )}
              </span>
              <div className="relative text-sm">
                <div
                  className="whitespace-nowrap overflow-hidden text-ellipsis pr-14"
                  title={`${e.exerciseName}: ${formatSetsSummary(e.sets)}${e.notes ? ` — ${e.notes}` : ''}`}
                >
                  {formatSetsSummary(e.sets)}
                  {e.notes && <span className="text-ash-500 italic"> — {e.notes}</span>}
                </div>
                <div className="absolute right-0 top-0 flex gap-1">
                  <IconButton
                    variant="secondary"
                    onClick={() => startEditExercise(e)}
                    title={`Modifier ${e.exerciseName}`}
                    aria-label={`Modifier ${e.exerciseName}`}
                  >
                    ✏️
                  </IconButton>
                  <IconButton
                    variant="danger"
                    onClick={() => removeExerciseFromSession(e.id)}
                    title={`Retirer ${e.exerciseName}`}
                    aria-label={`Retirer ${e.exerciseName}`}
                  >
                    ✕
                  </IconButton>
                </div>
              </div>
              {(() => {
                const records = recordsByExerciseDate.get(`${e.exerciseName}__${session.date}`) ?? [];
                if (records.length === 0) return <span />;
                const tooltip = records
                  .map((r) => `${r.weightKg}kg : ${r.previousMaxReps}→${r.maxReps} reps`)
                  .join('\n');
                return (
                  <span
                    className="text-xs shrink-0 flex items-center gap-0.5 p-1.5 -m-1.5 cursor-help"
                    style={{ color: RECORD_COLOR }}
                    title={tooltip}
                  >
                    {records.length > 1 ? records.length : ''}
                    <RecordStar />
                  </span>
                );
              })()}
            </div>
          ),
        )}
      </div>
    </Card>
  );
}
