import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { UseAppData } from '../lib/useAppData';
import { selectionWithDefault, type SharedExerciseFilters } from '../lib/useSharedFilters';
import type { MuscleGroup } from '../types';
import { Card, EmptyState } from '../components/ui';
import { FilterPanel } from '../components/FilterPanel';
import { ExerciseSearch } from '../components/ExerciseSearch';
import { ExerciseGroupPicker } from '../components/ExerciseGroupPicker';
import {
  getExerciseMuscleGroups,
  getManuallyGroupedExercises,
  getGroupRecords,
  listStrengthExerciseNames,
  totalReps,
} from '../lib/records';
import { getMuscleGroupColor } from '../lib/muscleColors';
import { formatShortDate } from '../lib/dates';
import { formatDecimal, formatWeightReps } from '../lib/format';

const NO_EXERCISES: string[] = [];

function chipClassName(active: boolean) {
  return `text-xs px-2 py-1 rounded-full border transition-colors ${
    active
      ? 'bg-ember-600 text-ash-100 border-transparent'
      : 'border-ash-300 text-ash-700 hover:bg-ash-100'
  }`;
}

export default function Records({
  appData,
  filters,
}: {
  appData: UseAppData;
  filters: SharedExerciseFilters;
}) {
  const { data, setExerciseMuscleGroup } = appData;
  const navigate = useNavigate();
  // Sans choix : tous les exercices.
  const { selectedExercises, setSelectedExercises } = selectionWithDefault(filters, NO_EXERCISES);

  const exerciseMuscleGroups = useMemo(
    () => getExerciseMuscleGroups(data),
    [data],
  );
  const manuallyGrouped = useMemo(() => getManuallyGroupedExercises(data), [data]);
  const availableMuscleGroups = useMemo(() => {
    const set = new Set<MuscleGroup>();
    listStrengthExerciseNames(data.strengthSessions).forEach((name) => {
      const mg = exerciseMuscleGroups[name];
      if (mg) set.add(mg);
    });
    return [...set].sort();
  }, [data.strengthSessions, exerciseMuscleGroups]);

  const records = useMemo(() => getGroupRecords(data.strengthSessions), [data.strengthSessions]);

  const availableExerciseNames = useMemo(
    () => [...new Set(records.map((r) => r.exerciseName))].sort(),
    [records],
  );

  const exercisesByGroup = useMemo(() => {
    const map = new Map<MuscleGroup, string[]>();
    const ungrouped: string[] = [];
    for (const name of availableExerciseNames) {
      const mg = exerciseMuscleGroups[name];
      if (mg) {
        const list = map.get(mg);
        if (list) list.push(name);
        else map.set(mg, [name]);
      } else {
        ungrouped.push(name);
      }
    }
    return { map, ungrouped };
  }, [availableExerciseNames, exerciseMuscleGroups]);

  const activeExercises = selectedExercises.filter((n) => availableExerciseNames.includes(n));

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (selectedExercises.length > 0 && !selectedExercises.includes(r.exerciseName)) {
        return false;
      }
      return true;
    });
  }, [records, selectedExercises]);

  const byExercise = new Map<string, typeof filteredRecords>();
  for (const r of filteredRecords) {
    const list = byExercise.get(r.exerciseName);
    if (list) list.push(r);
    else byExercise.set(r.exerciseName, [r]);
  }

  // Ordre des exercices : record le plus récent en premier.
  const latestRecordDate = (list: typeof filteredRecords) =>
    list.reduce((max, r) => (r.date > max ? r.date : max), '');
  const exerciseEntries = [...byExercise.entries()];
  exerciseEntries.sort(
    (a, b) => latestRecordDate(b[1]).localeCompare(latestRecordDate(a[1])) || a[0].localeCompare(b[0]),
  );

  // Cartes dépliées (toutes repliées au départ).
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  function toggleExpanded(name: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  function toggleMuscleGroup(mg: MuscleGroup) {
    const names = exercisesByGroup.map.get(mg) ?? [];
    const allSelected = names.every((n) => selectedExercises.includes(n));
    setSelectedExercises((prev) => {
      if (allSelected) return prev.filter((n) => !names.includes(n));
      return [...new Set([...prev, ...names])];
    });
  }

  function toggleExercise(name: string) {
    setSelectedExercises((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
    );
  }

  return (
    <div className="space-y-3">
      <h1 className="sr-only">Records</h1>

      <FilterPanel
        summary={
          activeExercises.length === 0
            ? 'tous'
            : activeExercises.length <= 2
              ? activeExercises.join(', ')
              : `${activeExercises.length} exercices`
        }
      >
        <ExerciseSearch
          names={availableExerciseNames}
          selected={activeExercises}
          onPick={(name) => setSelectedExercises((prev) => [...new Set([...prev, name])])}
          onRemove={toggleExercise}
        />
        {availableExerciseNames.length > 0 && (
          <div>
            <ExerciseGroupPicker
              groupOrder={availableMuscleGroups}
              byGroup={exercisesByGroup.map}
              ungrouped={exercisesByGroup.ungrouped}
              manuallyGrouped={manuallyGrouped}
              isActive={(name) => selectedExercises.includes(name)}
              onToggleExercise={toggleExercise}
              onToggleGroup={toggleMuscleGroup}
              onAssign={setExerciseMuscleGroup}
              chipClassName={chipClassName}
            />
          </div>
        )}
      </FilterPanel>

      {filteredRecords.length === 0 ? (
        <EmptyState>Aucun record pour ces exercices.</EmptyState>
      ) : (
        <div className="space-y-2">
          {exerciseEntries.map(([exerciseName, exerciseRecords]) => (
            <Card key={exerciseName}>
              {(() => {
                // Replié : le groupe le plus lourd (à égalité, le plus de reps) ; un toucher déplie le détail.
                const best = exerciseRecords.reduce((b, r) =>
                  r.weightKg > b.weightKg || (r.weightKg === b.weightKg && totalReps(r.reps) > totalReps(b.reps)) ? r : b,
                );
                const open = expanded.has(exerciseName);
                return (
                  <h2 className="font-semibold flex items-center gap-2">
                    <span
                      className="w-1 self-stretch rounded-full shrink-0"
                      style={{ backgroundColor: getMuscleGroupColor(exerciseMuscleGroups[exerciseName]) }}
                      title={exerciseMuscleGroups[exerciseName]}
                    />
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggleExpanded(exerciseName)}
                      className="flex-1 min-w-0 min-h-10 -my-1 flex items-center gap-2 text-left active:text-ember-700"
                    >
                      <span className="flex-1 min-w-0 truncate font-semibold">{exerciseName}</span>
                      <span className="shrink-0 text-sm font-medium text-ash-600 whitespace-nowrap">
                        {formatWeightReps(best.weightKg, best.reps)}
                      </span>
                      <span aria-hidden className="shrink-0 text-ash-400 text-sm">{open ? '▴' : '▾'}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Voir la progression de ${exerciseName}`}
                      onClick={() => navigate('/progression', { state: { focusExercise: exerciseName } })}
                      className="shrink-0 w-10 h-10 -my-1 -mr-2 flex items-center justify-center rounded-lg text-ember-600 active:bg-ash-100"
                    >
                      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />
                      </svg>
                    </button>
                  </h2>
                );
              })()}
              {/* Une ligne par groupe de séries (poids, reps, date) ; « ↘ » à droite si la dernière tentative est en dessous. */}
              {expanded.has(exerciseName) && (
              <div className="mt-2 grid grid-cols-[2.75rem_auto_4.25rem_1fr] items-baseline text-sm">
                <span className="pr-2 text-[11px] font-semibold text-ash-500 whitespace-nowrap">kg</span>
                <span className="pr-2 text-[11px] font-semibold text-ash-500">Reps</span>
                <span className="pr-2 text-[11px] font-semibold text-ash-500">Date</span>
                <span />
                {exerciseRecords.map((r) => (
                  <div key={`${r.weightKg}__${r.reps.length}`} className="contents">
                    <span className="self-stretch py-0.5 pr-2 border-t border-ash-100 whitespace-nowrap">{formatDecimal(r.weightKg)}</span>
                    <span className="self-stretch py-0.5 pr-2 border-t border-ash-100 tabular-nums whitespace-nowrap">{r.reps.join('-')}</span>
                    <span className="self-stretch py-0.5 pr-2 border-t border-ash-100 text-ash-600 whitespace-nowrap">
                      {formatShortDate(r.date)}
                    </span>
                    <span className="self-stretch py-0.5 border-t border-ash-100 text-right text-[11px] min-[400px]:text-xs leading-5 text-ash-500 whitespace-nowrap">
                      {totalReps(r.lastReps) < totalReps(r.reps) && `↘ ${r.lastReps.join('-')} le ${formatShortDate(r.lastDate)}`}
                    </span>
                  </div>
                ))}
              </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
