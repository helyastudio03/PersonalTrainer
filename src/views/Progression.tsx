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
import { Card, EmptyState, RECORD_COLOR } from '../components/ui';
import { ExerciseSearch } from '../components/ExerciseSearch';
import { ExerciseGroupPicker } from '../components/ExerciseGroupPicker';
import {
  getExerciseMuscleGroups,
  getManuallyGroupedExercises,
  getProgressionLines,
  listStrengthExerciseNames,
  mergeProgressionLines,
  PROGRESSION_METRIC_LABELS,
} from '../lib/records';
import type { ProgressionMetric } from '../lib/records';
import { formatDecimal } from '../lib/format';

const METRICS: ProgressionMetric[] = ['reps', 'weight', 'e1rm'];

// Teintes du thème (olive, ocre, brun), bien distinctes entre elles.
const LINE_COLORS = ['#4b5320', '#b7791f', '#7c4a2a', '#87914a', '#25281c', '#a16207', '#5f6b8a', '#aea485'];

// Au-delà de ce nombre de séances, seuls les records restent marqués : les points
// collés les uns aux autres formeraient un trait épais où les étoiles se perdent.
const MAX_PLAIN_DOTS = 12;

function renderRecordDot(color: string, lineKey: string, showPlainDots: boolean) {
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
    if (!showPlainDots) return <g key={`dot-${lineKey}-${index}`} />;
    return <circle key={`dot-${lineKey}-${index}`} cx={cx} cy={cy} r={3} fill={color} stroke={color} />;
  };
}

// Info-bulle : la valeur, et le groupe de séries correspondant (Reps : « 8-7-6 » ;
// Poids : « 60 kg × 8-7-6 »).
function formatTooltipValue(metric: ProgressionMetric, value: unknown, detail: unknown) {
  const n = typeof value === 'number' ? formatDecimal(value) : String(value);
  if (metric === 'reps') return typeof detail === 'string' ? detail : `${n} reps`;
  return typeof detail === 'string' ? `${n} kg × ${detail}` : `${n} kg`;
}

function renderTooltipContent(metric: ProgressionMetric) {
  return ({ active, label, payload }: TooltipContentProps<ValueType, NameType>) => {
    if (!active || !payload || payload.length === 0) return null;
    return (
      <div className="bg-white border border-ash-200 rounded-lg shadow-sm px-3 py-2 text-xs space-y-1">
        <p className="font-semibold text-ash-700">{label}</p>
        {payload.map((entry, i) => (
          <p key={typeof entry.dataKey === 'string' ? entry.dataKey : i} style={{ color: entry.color }}>
            <span className="font-medium">{entry.name}</span> :{' '}
            {formatTooltipValue(
              metric,
              entry.value,
              (entry.payload as Record<string, unknown> | undefined)?.[`${String(entry.dataKey)}__detail`],
            )}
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

  const lastSessionNames = useMemo(() => {
    const last = data.strengthSessions.reduce<(typeof data.strengthSessions)[number] | null>(
      (best, x) => (!best || x.date >= best.date ? x : best),
      null,
    );
    return [...new Set((last?.exercises ?? []).map((e) => e.exerciseName).filter((n) => n.trim()))];
  }, [data.strengthSessions]);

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

  const [metric, setMetric] = useState<ProgressionMetric>('e1rm');
  const [pickerOpen, setPickerOpen] = useState(false);

  const activeExercises = selectedExercises.filter((name) => allExerciseNames.includes(name));
  const chipNames = [...new Set([...lastSessionNames, ...activeExercises])];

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

  const lines = useMemo(
    () => getProgressionLines(data.strengthSessions, activeExercises, metric, 'session'),
    [data.strengthSessions, activeExercises, metric],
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

  return (
    <div className="space-y-3">
      <h1 className="sr-only">Progression</h1>

      {/* Métrique : trois boutons sur une ligne. */}
      <div className="flex h-11 rounded-lg border border-ash-300 overflow-hidden" role="group" aria-label="Métrique">
        {METRICS.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={metric === m}
            onClick={() => setMetric(m)}
            className={`flex-1 min-w-0 px-0.5 text-[13px] leading-tight border-l border-ash-300 first:border-l-0 ${
              metric === m ? 'bg-ember-600 text-ash-100 font-semibold' : 'bg-white text-ash-700'
            }`}
          >
            {PROGRESSION_METRIC_LABELS[m]}
          </button>
        ))}
      </div>

      <Card>
        {activeExercises.length === 0 ? (
          <EmptyState>Sélectionne au moins un exercice pour afficher une courbe.</EmptyState>
        ) : series.length === 0 ? (
          <EmptyState>Pas de données pour ces exercices.</EmptyState>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="label" fontSize={11} minTickGap={16} tickFormatter={formatAxisLabel} />
              <YAxis fontSize={11} width={44} allowDecimals={false} tickFormatter={(v: number) => formatDecimal(v)} />
              <Tooltip content={renderTooltipContent(metric)} />
              {/* Une seule courbe : son nom est déjà sur la pastille choisie. */}
              {lines.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
              {lines.map((line, i) => {
                const color = LINE_COLORS[i % LINE_COLORS.length];
                const pointCount = series.filter((row) => row[line.key] != null).length;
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
                    dot={renderRecordDot(color, line.key, pointCount <= MAX_PLAIN_DOTS)}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        )}
      </Card>

      {/* Pastilles : les exercices de la dernière séance (et ceux choisis ailleurs),
          un toucher pour voir sa courbe ; « Autre… » ouvre la liste complète. */}
      {allExerciseNames.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Exercices">
          {chipNames.map((name) => {
            const active = activeExercises.length === 1 && activeExercises[0] === name;
            const alsoShown = activeExercises.length > 1 && activeExercises.includes(name);
            return (
              <button
                key={name}
                type="button"
                aria-pressed={active || alsoShown}
                onClick={() => setSelectedExercises([name])}
                className={`text-sm min-h-9 px-3 rounded-full border ${
                  active
                    ? 'bg-ember-600 text-ash-100 border-transparent'
                    : alsoShown
                      ? 'bg-ember-100 text-ember-800 border-ember-300'
                      : 'border-ash-300 text-ash-700 bg-white'
                }`}
              >
                {name}
              </button>
            );
          })}
          <button
            type="button"
            aria-expanded={pickerOpen}
            onClick={() => setPickerOpen((v) => !v)}
            className="text-sm min-h-9 px-3 rounded-full border border-dashed border-ash-400 text-ash-600 bg-transparent"
          >
            {pickerOpen ? 'Fermer ▴' : 'Autre… ▾'}
          </button>
        </div>
      )}

      {pickerOpen && allExerciseNames.length > 0 && (
        <Card className="space-y-3">
          <ExerciseSearch
            names={allExerciseNames}
            selected={activeExercises}
            onPick={(name) => setSelectedExercises((prev) => [...new Set([...prev, name])])}
            onRemove={toggleExercise}
            emptyLabel="Aucun exercice choisi"
          />
          <div>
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
        </Card>
      )}

    </div>
  );
}
