import { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TooltipContentProps } from 'recharts';
import type { ValueType, NameType } from 'recharts/types/component/DefaultTooltipContent';
import type { UseAppData } from '../lib/useAppData';
import { lastLoggedExercise, selectionWithDefault, type SharedExerciseFilters } from '../lib/useSharedFilters';
import type { MuscleGroup } from '../types';
import { Card, EmptyState, Input, Label, RECORD_COLOR } from '../components/ui';
import { FilterPanel } from '../components/FilterPanel';
import { ExerciseSearch } from '../components/ExerciseSearch';
import { ExerciseGroupPicker } from '../components/ExerciseGroupPicker';
import {
  getExerciseMuscleGroups,
  getManuallyGroupedExercises,
  getProgressionLines,
  listStrengthExerciseNames,
  mergeProgressionLines,
  E1RM_MAX_REPS,
  PROGRESSION_METRIC_LABELS,
} from '../lib/records';
import type { ProgressionMetric, ProgressionPeriod } from '../lib/records';

const METRICS: ProgressionMetric[] = ['reps', 'weight', 'volume', 'e1rm', 'sets'];

const periodLabel: Record<ProgressionPeriod, string> = {
  session: 'Par séance',
  week: 'Par semaine',
};

// Teintes du thème (olive, ocre, brun), bien distinctes entre elles.
const LINE_COLORS = ['#4b5320', '#b7791f', '#7c4a2a', '#87914a', '#25281c', '#a16207', '#5f6b8a', '#aea485'];

function selectClassName() {
  return 'w-full h-11 px-3 rounded-lg border border-ash-300 bg-white text-base';
}

function renderRecordDot(color: string, lineKey: string) {
  return (props: {
    cx?: number;
    cy?: number;
    index?: number;
    payload?: Record<string, string | number | boolean>;
  }) => {
    const { cx, cy, index, payload } = props;
    if (cx == null || cy == null) return <g key={`dot-${lineKey}-${index}`} />;
    const isRecord = payload?.[`${lineKey}__record`];
    if (isRecord) {
      return (
        <g key={`dot-${lineKey}-${index}`} transform={`translate(${cx - 6}, ${cy - 6}) scale(0.5)`}>
          <path
            d="M12 2 14.9 8.6 22 9.3 16.5 14 18.2 21 12 17.3 5.8 21 7.5 14 2 9.3 9.1 8.6 12 2Z"
            fill={RECORD_COLOR}
          />
        </g>
      );
    }
    return <circle key={`dot-${lineKey}-${index}`} cx={cx} cy={cy} r={3} fill={color} stroke={color} />;
  };
}

function renderTooltipContent(metric: ProgressionMetric) {
  const unit =
    metric === 'reps' ? ' reps' : metric === 'weight' || metric === 'e1rm' ? ' kg' : metric === 'sets' ? ' séries' : '';
  return ({ active, label, payload }: TooltipContentProps<ValueType, NameType>) => {
    if (!active || !payload || payload.length === 0) return null;
    return (
      <div className="bg-white border border-ash-200 rounded-lg shadow-sm px-3 py-2 text-xs space-y-1">
        <p className="font-semibold text-ash-700">{label}</p>
        {payload.map((entry, i) => (
          <p key={typeof entry.dataKey === 'string' ? entry.dataKey : i} style={{ color: entry.color }}>
            <span className="font-medium">{entry.name}</span> : {entry.value}
            {unit}
          </p>
        ))}
      </div>
    );
  };
}

// Axe des dates plus court sur téléphone : "2026-07-01" → "01/07".
function formatAxisLabel(label: string) {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(label));
  return m ? `${m[2]}/${m[1]}` : String(label);
}

function chipClassName(active: boolean) {
  return `text-xs px-2 py-1 rounded-full border transition-colors ${
    active
      ? 'bg-ember-600 text-ash-100 border-transparent'
      : 'border-ash-300 text-ash-700 hover:bg-ash-100'
  }`;
}

export default function Progression({
  appData,
  filters,
}: {
  appData: UseAppData;
  filters: SharedExerciseFilters;
}) {
  const { data, setExerciseMuscleGroup } = appData;
  const { dateFrom, setDateFrom, dateTo, setDateTo } = filters;
  const shared = selectionWithDefault(filters, lastLoggedExercise(data.strengthSessions));
  // Arrivée depuis Records (toucher un exercice) : sa courbe seule, sans toucher
  // au filtre partagé tant que l'utilisateur ne change rien ici.
  const location = useLocation();
  const [focus, setFocus] = useState<string | null>(
    () => (location.state as { focusExercise?: string } | null)?.focusExercise ?? null,
  );
  const selectedExercises = focus ? [focus] : shared.selectedExercises;
  const setSelectedExercises: typeof shared.setSelectedExercises = (update) => {
    if (focus) {
      const from = [focus];
      shared.setSelectedExercises(typeof update === 'function' ? update(from) : update);
      setFocus(null);
    } else shared.setSelectedExercises(update);
  };
  const resetSelection = () => {
    setFocus(null);
    shared.resetSelection();
  };

  const allExerciseNames = useMemo(
    () => listStrengthExerciseNames(data.strengthSessions),
    [data.strengthSessions],
  );
  const exerciseMuscleGroups = useMemo(
    () => getExerciseMuscleGroups(data),
    [data],
  );
  const manuallyGrouped = useMemo(() => getManuallyGroupedExercises(data), [data]);
  const availableMuscleGroups = useMemo(() => {
    const set = new Set<MuscleGroup>();
    allExerciseNames.forEach((name) => {
      const mg = exerciseMuscleGroups[name];
      if (mg) set.add(mg);
    });
    return [...set].sort();
  }, [allExerciseNames, exerciseMuscleGroups]);

  const [metric, setMetric] = useState<ProgressionMetric>('volume');
  const [period, setPeriod] = useState<ProgressionPeriod>('session');

  const activeExercises = selectedExercises.filter((name) => allExerciseNames.includes(name));

  const exercisesByGroup = useMemo(() => {
    const map = new Map<MuscleGroup, string[]>();
    const ungrouped: string[] = [];
    for (const name of allExerciseNames) {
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
  }, [allExerciseNames, exerciseMuscleGroups]);

  const filteredSessions = useMemo(() => {
    if (!dateFrom && !dateTo) return data.strengthSessions;
    return data.strengthSessions.filter((s) => {
      if (dateFrom && s.date < dateFrom) return false;
      if (dateTo && s.date > dateTo) return false;
      return true;
    });
  }, [data.strengthSessions, dateFrom, dateTo]);

  const lines = useMemo(
    () => getProgressionLines(filteredSessions, activeExercises, metric, period),
    [filteredSessions, activeExercises, metric, period],
  );
  const series = useMemo(() => mergeProgressionLines(lines), [lines]);

  function toggleExercise(name: string) {
    setSelectedExercises((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
    );
  }

  function toggleMuscleGroup(mg: MuscleGroup) {
    const names = exercisesByGroup.map.get(mg) ?? [];
    const allSelected = names.every((n) => selectedExercises.includes(n));
    setSelectedExercises((prev) => {
      if (allSelected) return prev.filter((n) => !names.includes(n));
      return [...new Set([...prev, ...names])];
    });
  }

  function resetFilters() {
    setDateFrom('');
    setDateTo('');
    resetSelection();
  }

  return (
    <div className="space-y-3">
      <h1 className="sr-only">Progression</h1>

      <div className="grid grid-cols-2 gap-2 items-end">
        <div>
          <Label>Métrique</Label>
          <select
            className={selectClassName()}
            value={metric}
            onChange={(e) => setMetric(e.target.value as ProgressionMetric)}
          >
            {METRICS.map((m) => (
              <option key={m} value={m}>
                {PROGRESSION_METRIC_LABELS[m]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label>Période</Label>
          <div className="flex h-11 rounded-lg border border-ash-300 overflow-hidden text-sm">
            {(['session', 'week'] as ProgressionPeriod[]).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={period === p}
                onClick={() => setPeriod(p)}
                className={`flex-1 ${period === p ? 'bg-ember-600 text-ash-100' : 'bg-white text-ash-700'}`}
              >
                {periodLabel[p]}
              </button>
            ))}
          </div>
        </div>
      </div>
      {metric === 'e1rm' && (
        <p className="text-xs text-ash-500">
          Charge max estimée pour 1 répétition, à partir de la meilleure série (formule d'Epley). Les séries de plus
          de {E1RM_MAX_REPS} reps sont ignorées.
        </p>
      )}
      {metric === 'sets' && (
        <p className="text-xs text-ash-500">
          Nombre de séries réalisées, par séance ou cumulées sur la semaine. Avec plusieurs exercices (par exemple
          tout un groupe musculaire), une courbe « Total » les additionne.
        </p>
      )}

      <Card>
        {activeExercises.length === 0 ? (
          <EmptyState>Sélectionne au moins un exercice pour afficher une courbe.</EmptyState>
        ) : series.length === 0 ? (
          <EmptyState>Pas de données pour ce filtre.</EmptyState>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="label" fontSize={11} minTickGap={16} tickFormatter={formatAxisLabel} />
              <YAxis fontSize={11} width={44} allowDecimals={false} />
              <Tooltip content={renderTooltipContent(metric)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {lines.map((line, i) => {
                const color = LINE_COLORS[i % LINE_COLORS.length];
                return (
                  <Line
                    key={line.key}
                    type="monotone"
                    dataKey={line.key}
                    name={line.label}
                    stroke={color}
                    strokeWidth={2}
                    connectNulls
                    isAnimationActive={false}
                    dot={renderRecordDot(color, line.key)}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        )}
      </Card>


      <FilterPanel
        onReset={resetFilters}
        summary={
          activeExercises.length === 0
            ? 'aucun exercice'
            : activeExercises.length <= 2
              ? activeExercises.join(', ')
              : `${activeExercises.length} exercices`
        }
      >
        {allExerciseNames.length === 0 ? (
          <p className="text-xs text-ash-500">Aucun exercice pour ce filtre.</p>
        ) : (
          <>
            <ExerciseSearch
              names={allExerciseNames}
              selected={activeExercises}
              onPick={(name) => setSelectedExercises((prev) => [...new Set([...prev, name])])}
              onRemove={toggleExercise}
              emptyLabel="Aucun exercice choisi"
            />
            <div>
              <p className="text-xs font-semibold text-ash-600 mb-1.5">Par groupe musculaire</p>
              <ExerciseGroupPicker
                groupOrder={availableMuscleGroups}
                byGroup={exercisesByGroup.map}
                ungrouped={exercisesByGroup.ungrouped}
                manuallyGrouped={manuallyGrouped}
                isActive={(name) => activeExercises.includes(name)}
                onToggleExercise={toggleExercise}
                onToggleGroup={toggleMuscleGroup}
                onAssign={setExerciseMuscleGroup}
                chipClassName={chipClassName}
              />
            </div>
          </>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label>Depuis</Label>
            <Input type="date" className="h-11 text-base" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <Label>Jusqu'à</Label>
            <Input type="date" className="h-11 text-base" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
        </div>
      </FilterPanel>

    </div>
  );
}
