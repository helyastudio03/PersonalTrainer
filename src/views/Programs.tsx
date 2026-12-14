import { EFFORTS, effortOf, isEffort } from '../lib/effort';
import { Fragment, useEffect, useMemo, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { v4 as uuid } from 'uuid';
import type { UseAppData } from '../lib/useAppData';
import type { MuscleGroup, Program, ProgramDay, ProgramExerciseTarget } from '../types';
import { MUSCLE_GROUPS } from '../types';
import { Button, Card, EmptyState, Input, NumberInput } from '../components/ui';
import {
  formatRepRange,
  formatSetsSummary,
  getExerciseMuscleGroups,
  getExerciseVariants,
  getWeeklySetsByMuscleGroup,
  listAllExerciseNames,
  normalizeExerciseName,
} from '../lib/records';
import { findExerciseRenames, getInvalidRepRangeIds } from '../lib/programs';
import type { ExerciseRename } from '../lib/programs';
import { RenameScopeDialog } from '../components/RenameScopeDialog';
import type { RenameScope } from '../components/RenameScopeDialog';
import { getMuscleGroupColor } from '../lib/muscleColors';
import {
  isLinkedWithNext,
  linkWithNext,
  moveBlock,
  neighbourBlockId,
  normalizeProgramSupersets,
  supersetBlocks,
  unlinkFromNext,
} from '../lib/supersets';
import { TIMES } from '../lib/format';

const EXERCISE_DATALIST_ID = 'known-exercise-names';

function emptyDraft(): Omit<Program, 'id' | 'createdAt'> {
  const firstDay: ProgramDay = { id: uuid(), name: 'Jour 1' };
  return { name: '', description: '', days: [firstDay], strengthTargets: [] };
}

function VolumeChart({
  strengthTargets,
  highlightedGroup,
  onToggleGroup,
  title = 'Nombre de sets par semaine',
}: {
  strengthTargets: ProgramExerciseTarget[];
  highlightedGroup?: MuscleGroup | null;
  onToggleGroup?: (mg: MuscleGroup) => void;
  title?: string;
}) {
  const volumes = getWeeklySetsByMuscleGroup(strengthTargets);
  if (volumes.length === 0) return null;
  return (
    <div>
      <p className="text-xs font-semibold text-ash-600 mb-1.5">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {volumes.map((v) => {
          const active = highlightedGroup === v.muscleGroup;
          return (
            <button
              key={v.muscleGroup}
              type="button"
              onClick={() => onToggleGroup?.(v.muscleGroup)}
              className={`text-xs rounded-full pl-1.5 pr-2 py-1 flex items-center gap-1.5 transition-colors ${
                active ? 'bg-ash-300 text-ash-800' : 'bg-ash-200 text-ash-700 hover:bg-ash-300'
              }`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: getMuscleGroupColor(v.muscleGroup) }}
              />
              {v.muscleGroup} <span className="font-semibold">{v.weeklySets}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ProgramCard({
  program,
  isActive,
  exerciseVariants,
  onToggleActive,
  onEdit,
  showActiveToggle,
  onOpenVariantsPopup,
}: {
  program: Program;
  isActive: boolean;
  exerciseVariants: Map<string, { variantName: string; date: string; sets: { reps: number; weightKg: number }[] }[]>;
  onToggleActive: () => void;
  onEdit: () => void;
  showActiveToggle: boolean; // masqué quand le seul programme est déjà actif
  onOpenVariantsPopup: (exerciseName: string) => void;
}) {
  const [highlightedGroup, setHighlightedGroup] = useState<MuscleGroup | null>(null);
  // Le décompte des sets par groupe musculaire est replié : utile surtout en construisant le programme.
  const [showVolume, setShowVolume] = useState(false);
  // Jours repliés par défaut : un toucher sur le nom affiche ses exercices.
  const [openDayIds, setOpenDayIds] = useState<Set<string>>(() => new Set());

  function toggleDay(id: string) {
    setOpenDayIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleHighlight(mg: MuscleGroup) {
    setHighlightedGroup((prev) => (prev === mg ? null : mg));
  }

  return (
    <Card className="group space-y-2">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold min-w-0">{program.name}</h3>
          {showActiveToggle && (
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              aria-label={`Programme actif : ${program.name}`}
              onClick={onToggleActive}
              className="shrink-0 min-h-9 flex items-center gap-2 text-sm text-ash-700"
            >
              Actif
              <span
                aria-hidden
                className={`relative w-10 h-6 rounded-full transition-colors ${isActive ? 'bg-ember-600' : 'bg-ash-300'}`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    isActive ? 'translate-x-4' : ''
                  }`}
                />
              </span>
            </button>
          )}
        </div>
        {program.description && <p className="text-sm text-ash-600">{program.description}</p>}
      </div>
      <button
        type="button"
        className="h-10 -mx-1 px-1 rounded-lg text-sm font-semibold text-ember-700 active:bg-ember-50"
        onClick={onEdit}
      >
        ✎ Modifier
      </button>

      <div className="space-y-2">
        {program.days.map((day) => {
          const dayTargets = program.strengthTargets.filter((t) => t.dayId === day.id);
          if (dayTargets.length === 0) return null;
          return (
            <div key={day.id} className="border border-ash-200 rounded-lg">
              <button
                type="button"
                aria-expanded={openDayIds.has(day.id)}
                onClick={() => toggleDay(day.id)}
                className="w-full min-h-11 px-2 flex items-center justify-between gap-2 text-left active:bg-ash-100 rounded-lg"
              >
                <span className="min-w-0 truncate text-sm font-semibold text-ash-700">{day.name}</span>
                <span className="shrink-0 text-xs text-ash-500">
                  {dayTargets.length} exo{dayTargets.length > 1 ? 's' : ''} {openDayIds.has(day.id) ? '▴' : '▾'}
                </span>
              </button>
              {openDayIds.has(day.id) && (
              <div className="px-2 pb-2">
              <ul className="text-sm grid grid-cols-[auto_1fr_auto] gap-x-2 gap-y-0.5">
                {supersetBlocks(dayTargets).map((block) => {
                const row = (t: ProgramExerciseTarget) => {
                  const variants = exerciseVariants.get(t.exerciseName);
                  const dimmed = highlightedGroup !== null && highlightedGroup !== t.muscleGroup;
                  return (
                    <li key={t.id} className="contents">
                      <span
                        className="w-1 rounded-full self-stretch shrink-0 transition-opacity"
                        style={{
                          backgroundColor: getMuscleGroupColor(t.muscleGroup),
                          opacity: dimmed ? 0.25 : 1,
                        }}
                        title={t.muscleGroup}
                      />
                      <span
                        className={`min-w-0 flex items-center gap-1 transition-opacity ${
                          dimmed ? 'opacity-40' : ''
                        } text-ash-500`}
                      >
                        <span>{t.exerciseName}</span>
                        {variants && variants.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenVariantsPopup(t.exerciseName)}
                            title="Voir les variantes réalisées"
                            className="shrink-0 text-ember-600"
                          >
                            🔀 {variants.length}
                          </button>
                        )}
                      </span>
                      <span
                        className={`whitespace-nowrap transition-opacity ${dimmed ? 'opacity-40' : ''}`}
                      >
                        {t.targetSets}{TIMES}{formatRepRange(t.targetRepsMin, t.targetRepsMax)}
                        {effortOf(t) ? ` @ ${effortOf(t)}` : ''}
                      </span>
                    </li>
                  );
                };
                if (block.length < 2) return row(block[0]);
                return (
                  <li
                    key={`superset-${block[0].id}`}
                    aria-label="Superset"
                    className="col-span-3 grid grid-cols-subgrid gap-y-0.5 -mx-1 px-1 py-0.5 rounded-md border border-dashed border-ember-300"
                  >
                    <ul className="contents">{block.map(row)}</ul>
                  </li>
                );
                })}
              </ul>
              {showVolume && (
                <div className="mt-2 pt-2 border-t border-ash-200">
                  <VolumeChart
                    strengthTargets={dayTargets}
                    highlightedGroup={highlightedGroup}
                    onToggleGroup={toggleHighlight}
                    title="Sets par groupe musculaire"
                  />
                </div>
              )}
              </div>
              )}
            </div>
          );
        })}
      </div>

      {program.strengthTargets.length > 0 && (
        <button
          type="button"
          aria-expanded={showVolume}
          onClick={() => {
            setShowVolume((v) => !v);
            setHighlightedGroup(null);
          }}
          className="min-h-9 text-sm text-ash-600 underline underline-offset-2 active:text-ember-700"
        >
          {showVolume ? 'Masquer les sets par groupe musculaire' : 'Voir les sets par groupe musculaire'}
        </button>
      )}
      {showVolume && (
        <VolumeChart
          strengthTargets={program.strengthTargets}
          highlightedGroup={highlightedGroup}
          onToggleGroup={toggleHighlight}
        />
      )}
    </Card>
  );
}

export default function Programs({
  appData,
  onRenameExercise,
}: {
  appData: UseAppData;
  onRenameExercise: (from: string, to: string) => void;
}) {
  const { data, addProgram, updateProgram, deleteProgram, setActiveProgram } = appData;
  const [draft, setDraft] = useState(emptyDraft());
  const [showForm, setShowForm] = useState(false);
  const [editingProgram, setEditingProgram] = useState<Program | null>(null);
  const [variantsPopup, setVariantsPopup] = useState<string | null>(null);
  const [pendingRenames, setPendingRenames] = useState<ExerciseRename[] | null>(null);
  const [confirmingDayId, setConfirmingDayId] = useState<string | null>(null);
  const [confirmingProgramDelete, setConfirmingProgramDelete] = useState(false);
  // Jours dépliés, et exercice ouvert en édition (les autres tiennent sur une ligne).
  const [openDayIds, setOpenDayIds] = useState<Set<string>>(() => new Set());
  const [openTargetId, setOpenTargetId] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; dayId: string } | null>(null);
  const draggingTargetId = drag?.id ?? null;

  // Pendant un glisser, on suit le pointeur au niveau de la fenêtre : la ligne déplacée
  // change de place dans le DOM, ce qui ferait perdre une capture de pointeur.
  useEffect(() => {
    if (!drag) return;
    function onMove(e: globalThis.PointerEvent) {
      if (!drag) return;
      const row = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest<HTMLElement>('[data-target-row]');
      if (!row || row.dataset.dayId !== drag.dayId) return;
      const overId = row.dataset.targetRow;
      if (overId && overId !== drag.id) moveStrengthTarget(drag.id, overId);
    }
    function onEnd() {
      setDrag(null);
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [drag]);

  const knownExerciseNames = useMemo(
    () => listAllExerciseNames(data.programs, data.strengthSessions),
    [data.programs, data.strengthSessions],
  );
  // Groupe musculaire déjà connu pour un nom d'exercice : rempli tout seul.
  const knownGroups = useMemo(
    () =>
      new Map(
        Object.entries(getExerciseMuscleGroups(data)).map(([name, group]) => [normalizeExerciseName(name), group]),
      ),
    [data],
  );
  const [groupEditId, setGroupEditId] = useState<string | null>(null);
  const exerciseVariants = useMemo(
    () => getExerciseVariants(data.strengthSessions),
    [data.strengthSessions],
  );

  function startCreate() {
    setEditingProgram(null);
    setDraft(emptyDraft());
    setOpenDayIds(new Set());
    setOpenTargetId(null);
    setShowForm(true);
  }

  function toggleDay(dayId: string) {
    setOpenDayIds((prev) => {
      const next = new Set(prev);
      if (next.has(dayId)) next.delete(dayId);
      else next.add(dayId);
      return next;
    });
  }

  function startEdit(program: Program) {
    setEditingProgram(program);
    setDraft({
      name: program.name,
      description: program.description ?? '',
      days: program.days,
      strengthTargets: program.strengthTargets,
    });
    // Un seul jour : déplié d'office ; sinon tout replié, un toucher ouvre un jour.
    setOpenDayIds(new Set(program.days.length === 1 ? [program.days[0].id] : []));
    setOpenTargetId(null);
    setConfirmingProgramDelete(false);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelForm() {
    setEditingProgram(null);
    setDraft(emptyDraft());
    setShowForm(false);
    setConfirmingProgramDelete(false);
  }

  function addDay() {
    const id = uuid();
    setDraft((d) => ({
      ...d,
      days: [...d.days, { id, name: `Jour ${d.days.length + 1}` }],
    }));
    setOpenDayIds((prev) => new Set(prev).add(id));
  }

  function updateDayName(dayId: string, name: string) {
    setDraft((d) => ({
      ...d,
      days: d.days.map((day) => (day.id === dayId ? { ...day, name } : day)),
    }));
  }

  function removeDay(dayId: string) {
    setDraft((d) => ({
      ...d,
      days: d.days.filter((day) => day.id !== dayId),
      strengthTargets: d.strengthTargets.filter((t) => t.dayId !== dayId),
    }));
  }

  function addStrengthTarget(dayId: string) {
    const target: ProgramExerciseTarget = {
      id: uuid(),
      dayId,
      exerciseName: '',
      muscleGroup: MUSCLE_GROUPS[0],
      targetSets: 3,
      targetRepsMin: 6,
      targetRepsMax: 8,
    };
    setDraft((d) => ({ ...d, strengthTargets: [...d.strengthTargets, target] }));
    setOpenTargetId(target.id);
  }

  function updateStrengthTarget(id: string, patch: Partial<ProgramExerciseTarget>) {
    setDraft((d) => ({
      ...d,
      strengthTargets: d.strengthTargets.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  }

  /**
   * Déplace l'exercice `id` à la place de `overId` (même jour), en décalant
   * les autres. Un superset se déplace d'un bloc.
   */
  function moveStrengthTarget(id: string, overId: string) {
    if (id === overId) return;
    setDraft((d) => {
      const next = moveBlock(d.strengthTargets, id, overId);
      return next === d.strengthTargets ? d : { ...d, strengthTargets: next };
    });
  }

  function toggleLinkWithNext(id: string) {
    setDraft((d) => ({
      ...d,
      strengthTargets: isLinkedWithNext(d.strengthTargets, id)
        ? unlinkFromNext(d.strengthTargets, id)
        : linkWithNext(d.strengthTargets, id),
    }));
  }

  function startDrag(e: PointerEvent<HTMLButtonElement>, id: string, dayId: string) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    // Libère la capture implicite (tactile) pour que elementFromPoint suive le doigt.
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDrag({ id, dayId });
  }

  function onHandleKeyDown(e: KeyboardEvent<HTMLButtonElement>, id: string) {
    const delta = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    const neighbour = delta ? neighbourBlockId(draft.strengthTargets, id, delta) : undefined;
    if (!neighbour) return;
    e.preventDefault();
    moveStrengthTarget(id, neighbour);
  }

  function removeStrengthTarget(id: string) {
    setDraft((d) => ({
      ...d,
      strengthTargets: normalizeProgramSupersets(d.strengthTargets.filter((t) => t.id !== id)),
    }));
  }

  const invalidRepRangeIds = getInvalidRepRangeIds(draft.strengthTargets);
  const canSubmit = draft.name.trim() !== '' && invalidRepRangeIds.size === 0;

  function submit() {
    if (!canSubmit) return;
    if (editingProgram) {
      // Un exercice renommé dont l'ancien nom sert ailleurs : on demande d'abord
      // si le nouveau nom vaut partout ou seulement dans ce programme.
      const renames = findExerciseRenames(data, editingProgram.id, editingProgram.strengthTargets, draft.strengthTargets);
      if (renames.length > 0) {
        setPendingRenames(renames);
        return;
      }
    }
    save(new Map());
  }

  function save(scopes: Map<string, RenameScope>) {
    if (editingProgram) {
      const originalNames = new Map(editingProgram.strengthTargets.map((t) => [t.id, t.exerciseName]));
      const everywhere = (pendingRenames ?? []).filter((r) => scopes.get(r.from) === 'everywhere');
      const strengthTargets = draft.strengthTargets.map((t) => {
        const rename = everywhere.find((r) => r.from === originalNames.get(t.id));
        return rename && t.exerciseName.trim() === rename.to ? { ...t, exerciseName: rename.to } : t;
      });
      updateProgram({ ...editingProgram, ...draft, strengthTargets });
      for (const r of everywhere) onRenameExercise(r.from, r.to);
    } else {
      addProgram(draft);
    }
    setPendingRenames(null);
    setEditingProgram(null);
    setDraft(emptyDraft());
    setShowForm(false);
  }

  return (
    <div className="space-y-3">
      <datalist id={EXERCISE_DATALIST_ID}>
        {knownExerciseNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      <h1 className="sr-only">Programmes</h1>
      {!showForm && (
        <div>
          <Button className="w-full h-11" onClick={startCreate}>
            + Nouveau programme
          </Button>
        </div>
      )}

      {showForm && (
        <Card className="space-y-3">
          <h2 className="sr-only">{editingProgram ? `Modifier ${editingProgram.name}` : 'Nouveau programme'}</h2>
          <div className="space-y-1.5">
            <Input
              aria-label="Nom du programme"
              value={draft.name}
              className="h-11 text-base font-semibold placeholder:text-ash-400 placeholder:font-normal"
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              placeholder="Nom du programme"
            />
            <Input
              aria-label="Description"
              value={draft.description}
              className="h-11 text-base placeholder:text-ash-400"
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              placeholder="Description (optionnel)"
            />
          </div>

          <div className="space-y-2">

            {draft.days.length === 0 ? (
              <p className="text-xs text-ash-500">Ajoute un jour pour y placer des exercices.</p>
            ) : (
              draft.days.map((day) => {
                const dayTargets = draft.strengthTargets.filter((t) => t.dayId === day.id);
                const dayOpen = openDayIds.has(day.id);
                return (
                  <div key={day.id} className="border border-ash-200 rounded-lg p-2 space-y-2">
                    {/* En-tête du jour : nom (modifiable), dépli des exercices, ✕ rouge. */}
                    <div className="flex gap-1 items-center">
                      <input
                        className="flex-1 min-w-0 h-10 px-1.5 rounded-lg bg-transparent text-base font-semibold border border-transparent focus:border-ash-300 focus:bg-white focus:outline-none placeholder:text-ash-400 placeholder:font-normal"
                        value={day.name}
                        onChange={(e) => updateDayName(day.id, e.target.value)}
                        placeholder="Nom du jour"
                        aria-label="Nom du jour"
                      />
                      <button
                        type="button"
                        aria-expanded={dayOpen}
                        aria-label={`${dayOpen ? 'Replier' : 'Déplier'} ${day.name || 'le jour'}`}
                        onClick={() => toggleDay(day.id)}
                        className="shrink-0 h-10 px-2 rounded-lg flex items-center gap-1 text-sm text-ash-500 active:bg-ash-100"
                      >
                        {dayTargets.length} exo{dayTargets.length > 1 ? 's' : ''}
                        <span aria-hidden>{dayOpen ? '▴' : '▾'}</span>
                      </button>
                    </div>
                    {dayOpen && (
                    <>
                    <div className="space-y-1.5">
                      {supersetBlocks(dayTargets).map((block, blockIndex, blocks) => {
                        const draggingBlock = block.some((t) => t.id === draggingTargetId);
                        const linkButton = (t: ProgramExerciseTarget, linked: boolean) => (
                          <div className="flex justify-center -my-1">
                            <button
                              type="button"
                              onClick={() => toggleLinkWithNext(t.id)}
                              aria-label={
                                linked
                                  ? `Délier ${t.exerciseName || 'cet exercice'} du suivant`
                                  : `Lier ${t.exerciseName || 'cet exercice'} au suivant en superset`
                              }
                              title={linked ? 'Délier' : 'Lier en superset'}
                              className={`h-7 px-3 rounded-full text-xs ${
                                linked ? 'text-ash-500 active:bg-ash-100' : 'text-ash-400 active:bg-ember-50'
                              }`}
                            >
                              {linked ? (
                                '✂'
                              ) : (
                                <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
                                  <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
                                </svg>
                              )}
                            </button>
                          </div>
                        );
                        const renderCard = (t: ProgramExerciseTarget) =>
                          openTargetId === t.id || !t.exerciseName.trim() || invalidRepRangeIds.has(t.id) ? (
                        <div
                          key={t.id}
                          data-target-row={t.id}
                          data-day-id={day.id}
                          className={`rounded-lg border p-2 space-y-2 transition-shadow ${
                            draggingBlock
                              ? 'bg-ember-50 shadow-md border-ember-300'
                              : 'bg-white border-ash-200'
                          }`}
                        >
                          <div className="flex gap-1 items-center">
                            <Input
                              className="flex-1 min-w-0 h-11 text-base font-medium"
                              placeholder="Exercice (ex: Développé couché)"
                              aria-label="Exercice"
                              list={EXERCISE_DATALIST_ID}
                              value={t.exerciseName}
                              onChange={(e) => {
                                const known = knownGroups.get(normalizeExerciseName(e.target.value));
                                updateStrengthTarget(t.id, {
                                  exerciseName: e.target.value,
                                  ...(known ? { muscleGroup: known } : {}),
                                });
                              }}
                            />
                            <button
                              type="button"
                              className="shrink-0 w-9 h-11 rounded-lg text-ash-500 active:bg-ash-100"
                              aria-label={`Replier ${t.exerciseName || 'l’exercice'}`}
                              onClick={() => setOpenTargetId(null)}
                            >
                              ▴
                            </button>
                            <button
                              type="button"
                              className="shrink-0 w-10 h-11 flex items-center justify-center rounded-full active:bg-red-50"
                              aria-label={`Retirer ${t.exerciseName || 'l’exercice'}`}
                              onClick={() => removeStrengthTarget(t.id)}
                            >
                              <span aria-hidden className="text-red-600 text-xl font-bold leading-none">
                                ✕
                              </span>
                            </button>
                          </div>
                          {(() => {
                            const isKnown = knownGroups.has(normalizeExerciseName(t.exerciseName));
                            if (!t.exerciseName.trim()) return null;
                            // Exercice connu : son groupe est repris tel quel, modifiable d'un toucher.
                            if (isKnown && groupEditId !== t.id) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => setGroupEditId(t.id)}
                                  aria-label={`Groupe musculaire : ${t.muscleGroup}, changer`}
                                  className="min-h-9 flex items-center gap-1.5 text-sm text-ash-600"
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-full"
                                    style={{ backgroundColor: getMuscleGroupColor(t.muscleGroup) }}
                                  />
                                  {t.muscleGroup}
                                  <span className="text-ash-400 text-xs">changer</span>
                                </button>
                              );
                            }
                            return (
                              <select
                                aria-label="Groupe musculaire"
                                className="w-full h-11 px-3 rounded-lg border border-ash-300 bg-white text-base"
                                value={t.muscleGroup}
                                onChange={(e) => {
                                  updateStrengthTarget(t.id, { muscleGroup: e.target.value as MuscleGroup });
                                  setGroupEditId(null);
                                }}
                              >
                                {MUSCLE_GROUPS.map((mg) => (
                                  <option key={mg} value={mg}>
                                    {mg}
                                  </option>
                                ))}
                              </select>
                            );
                          })()}
                          <div className="grid grid-cols-4 gap-1.5">
                            <label className="space-y-0.5">
                              <span className="block text-[11px] text-ash-500 text-center whitespace-nowrap">Sets</span>
                              <NumberInput
                                className="h-11 text-base text-center px-1"
                                min={1}
                                value={t.targetSets}
                                onValueChange={(n) => updateStrengthTarget(t.id, { targetSets: n })}
                              />
                            </label>
                            <label className="space-y-0.5">
                              <span className="block text-[11px] text-ash-500 text-center whitespace-nowrap">Reps min</span>
                              <NumberInput
                                className={`h-11 text-base text-center px-1 ${invalidRepRangeIds.has(t.id) ? 'ring-2 ring-red-500' : ''}`}
                                aria-invalid={invalidRepRangeIds.has(t.id)}
                                min={1}
                                value={t.targetRepsMin}
                                onValueChange={(n) => updateStrengthTarget(t.id, { targetRepsMin: n })}
                              />
                            </label>
                            <label className="space-y-0.5">
                              <span className="block text-[11px] text-ash-500 text-center whitespace-nowrap">Reps max</span>
                              <NumberInput
                                className={`h-11 text-base text-center px-1 ${invalidRepRangeIds.has(t.id) ? 'ring-2 ring-red-500' : ''}`}
                                aria-invalid={invalidRepRangeIds.has(t.id)}
                                min={1}
                                value={t.targetRepsMax}
                                onValueChange={(n) => updateStrengthTarget(t.id, { targetRepsMax: n })}
                              />
                            </label>
                            <label className="space-y-0.5">
                              <span className="block text-[11px] text-ash-500 text-center whitespace-nowrap">Effort</span>
                              {/* Liste fermée (BF, MF, TF, 0 à 3+ RIR) ; « — » : pas d'effort visé. */}
                              <select
                                className="w-full h-11 rounded-lg border border-ash-300 bg-white text-base text-center px-0 appearance-none focus:outline-none focus:ring-2 focus:ring-ember-500"
                                value={effortOf(t) ?? ''}
                                onChange={(e) =>
                                  updateStrengthTarget(t.id, {
                                    targetEffort: isEffort(e.target.value) ? e.target.value : undefined,
                                    targetRIR: undefined,
                                  })
                                }
                              >
                                <option value="">—</option>
                                {EFFORTS.map((effort) => (
                                  <option key={effort} value={effort}>
                                    {effort}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                        </div>
                        ) : (
                          // Replié : une ligne « nom · 3 × 6-8 », un toucher l'ouvre.
                          <div
                            key={t.id}
                            data-target-row={t.id}
                            data-day-id={day.id}
                            className={`rounded-lg border flex items-center transition-shadow ${
                              draggingBlock ? 'bg-ember-50 shadow-md border-ember-300' : 'bg-white border-ash-200'
                            }`}
                          >
                            <button
                              type="button"
                              className={`shrink-0 w-9 h-11 flex items-center justify-center text-lg text-ash-300 select-none touch-none focus-visible:outline-2 focus-visible:outline-ember-500 ${
                                draggingTargetId === t.id ? 'cursor-grabbing' : 'cursor-grab'
                              }`}
                              title="Glisser pour réordonner (ou flèches haut/bas)"
                              aria-label={`Déplacer ${t.exerciseName || 'l’exercice'} (flèches haut/bas)`}
                              onPointerDown={(e) => startDrag(e, t.id, day.id)}
                              onKeyDown={(e) => onHandleKeyDown(e, t.id)}
                            >
                              ⠿
                            </button>
                            <button
                              type="button"
                              aria-label={`Modifier ${t.exerciseName}`}
                              onClick={() => setOpenTargetId(t.id)}
                              className="flex-1 min-w-0 h-11 pr-2 flex items-center gap-2 text-left"
                            >
                              <span
                                aria-hidden
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: getMuscleGroupColor(t.muscleGroup) }}
                              />
                              <span className="flex-1 min-w-0 truncate text-sm font-medium">{t.exerciseName}</span>
                              <span className="shrink-0 text-sm text-ash-500 whitespace-nowrap">
                                {t.targetSets}{TIMES}{formatRepRange(t.targetRepsMin, t.targetRepsMax)}
                                {effortOf(t) ? ` @${effortOf(t)}` : ''}
                              </span>
                            </button>
                          </div>
                        );
                        const cards = block.map((t, i) => (
                          <Fragment key={t.id}>
                            {renderCard(t)}
                            {i < block.length - 1 && linkButton(t, true)}
                          </Fragment>
                        ));
                        return (
                          <Fragment key={block[0].id}>
                            {block.length > 1 ? (
                              <div
                                role="group"
                                aria-label="Superset"
                                className="-mx-1.5 rounded-xl border-2 border-dashed border-ember-300 p-1 space-y-1"
                              >
                                {cards}
                              </div>
                            ) : (
                              cards
                            )}
                            {blockIndex < blocks.length - 1 && linkButton(block[block.length - 1], false)}
                          </Fragment>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      className="w-full h-10 rounded-lg border border-dashed border-ash-300 text-sm font-medium text-ash-600 active:bg-ash-100"
                      onClick={() => addStrengthTarget(day.id)}
                    >
                      + Exercice
                    </button>
                    {/* Supprimer le jour : dans le jour déplié, à l'écart, avec confirmation s'il a des exercices. */}
                    {confirmingDayId !== day.id && (
                      <button
                        type="button"
                        className="h-9 px-1 rounded-lg text-sm font-medium text-red-700 active:bg-red-50"
                        onClick={() => (dayTargets.length > 0 ? setConfirmingDayId(day.id) : removeDay(day.id))}
                      >
                        Supprimer le jour
                      </button>
                    )}
                    {confirmingDayId === day.id && (
                      <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-2 space-y-2">
                        <p className="text-sm font-semibold text-red-700">
                          Supprimer « {day.name || 'ce jour'} » et ses {dayTargets.length} exercice
                          {dayTargets.length > 1 ? 's' : ''} ?
                        </p>
                        <div className="flex gap-2">
                          <Button
                            variant="danger"
                            className="h-11 flex-1"
                            onClick={() => {
                              removeDay(day.id);
                              setConfirmingDayId(null);
                            }}
                          >
                            Supprimer
                          </Button>
                          <Button variant="secondary" className="h-11 flex-1" onClick={() => setConfirmingDayId(null)}>
                            Garder
                          </Button>
                        </div>
                      </div>
                    )}
                    </>
                    )}
                  </div>
                );
              })
            )}
            <button
              type="button"
              className="w-full h-11 rounded-lg border border-dashed border-ash-300 text-sm font-medium text-ash-600 active:bg-ash-100"
              onClick={addDay}
            >
              + Jour
            </button>
          </div>

          <VolumeChart strengthTargets={draft.strengthTargets} />

          {invalidRepRangeIds.size > 0 && (
            <p role="alert" className="text-sm text-red-700">
              Répétitions : le minimum doit être inférieur ou égal au maximum (
              {draft.strengthTargets
                .filter((t) => invalidRepRangeIds.has(t.id))
                .map((t) => t.exerciseName || 'exercice sans nom')
                .join(', ')}
              ).
            </p>
          )}

          <div className="space-y-2">
            <Button className="w-full h-12 text-base" onClick={submit} disabled={!canSubmit}>
              {editingProgram ? 'Enregistrer les modifications' : 'Enregistrer le programme'}
            </Button>
            <button
              type="button"
              className="w-full h-11 rounded-lg text-sm font-medium text-ash-600 active:bg-ash-100"
              onClick={cancelForm}
            >
              Annuler
            </button>
            {/* La suppression vit ici, à l'écart, et demande une confirmation. */}
            {editingProgram && (
              confirmingProgramDelete ? (
                <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-2 space-y-2">
                  <p className="text-sm font-semibold text-red-700">Supprimer le programme « {editingProgram.name} » ?</p>
                  <div className="flex gap-2">
                    <Button
                      variant="danger"
                      className="h-11 flex-1"
                      onClick={() => {
                        deleteProgram(editingProgram.id);
                        cancelForm();
                      }}
                    >
                      Supprimer
                    </Button>
                    <Button variant="secondary" className="h-11 flex-1" onClick={() => setConfirmingProgramDelete(false)}>
                      Annuler
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="w-full h-11 rounded-lg text-sm font-medium text-red-700 active:bg-red-50"
                  onClick={() => setConfirmingProgramDelete(true)}
                >
                  Supprimer le programme
                </button>
              )
            )}
          </div>
        </Card>
      )}

      {data.programs.length === 0 ? (
        <EmptyState>Aucun programme créé. Crée ton premier programme d'entrainement !</EmptyState>
      ) : (
        <div className="space-y-3">
          {data.programs.map((p) => (
            <ProgramCard
              key={p.id}
              program={p}
              isActive={data.activeProgramId === p.id}
              exerciseVariants={exerciseVariants}
              onToggleActive={() => setActiveProgram(data.activeProgramId === p.id ? undefined : p.id)}
              onEdit={() => startEdit(p)}
              showActiveToggle={!(data.programs.length === 1 && data.activeProgramId === p.id)}
              onOpenVariantsPopup={setVariantsPopup}
            />
          ))}
        </div>
      )}

      {pendingRenames && (
        <RenameScopeDialog renames={pendingRenames} onConfirm={save} onCancel={() => setPendingRenames(null)} />
      )}

      {variantsPopup && (
        <div
          className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4"
          onClick={() => setVariantsPopup(null)}
        >
          <div
            className="bg-white rounded-lg p-3 max-w-sm w-full shadow-lg space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-semibold">Variantes réalisées : {variantsPopup}</h3>
              <button
                type="button"
                onClick={() => setVariantsPopup(null)}
                className="text-ash-500 hover:text-ash-700 text-sm"
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>
            <ul className="text-sm space-y-1 max-h-64 overflow-y-auto">
              {(exerciseVariants.get(variantsPopup) ?? []).map((v, i) => (
                <li
                  key={i}
                  className="flex justify-between gap-2 border-b border-ash-100 py-1"
                >
                  <span className="text-ash-700">{v.variantName}</span>
                  <span className="text-ash-500 text-xs text-right">
                    {formatSetsSummary(v.sets)} · {v.date}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
