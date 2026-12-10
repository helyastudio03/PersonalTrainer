import { useMemo, useState } from 'react';
import type { AppData, MuscleGroup } from '../types';
import { getExerciseMuscleGroups, getWeeklySetsByMuscleGroup, getWeeklyVolumeHistory, startOfWeek } from '../lib/records';
import { addDays, todayLocal } from '../lib/dates';
import { getMuscleGroupColor } from '../lib/muscleColors';
import { Card } from './ui';

const WEEK_CHOICES = [4, 8, 12];

function formatWeek(monday: string): string {
  return new Date(`${monday}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

/**
 * Séries réalisées par groupe musculaire et par semaine, comparées au volume
 * prévu par le programme actif (chaque jour du programme compté une fois par semaine).
 */
export function WeeklyVolumeTable({ data }: { data: AppData }) {
  const [weekCount, setWeekCount] = useState(8);
  const currentWeek = startOfWeek(todayLocal());
  // Dernière semaine affichée : la semaine en cours, ou celle de la dernière
  // séance si aucune séance n'est assez récente pour apparaître.
  const [endWeek, setEndWeek] = useState(() => {
    const last = data.strengthSessions.reduce((max, s) => (s.date > max ? s.date : max), '');
    return last && last < addDays(currentWeek, -7 * 7) ? startOfWeek(last) : currentWeek;
  });
  const exerciseMuscleGroups = useMemo(() => getExerciseMuscleGroups(data), [data]);
  const history = useMemo(
    () => getWeeklyVolumeHistory(data.strengthSessions, exerciseMuscleGroups, weekCount, endWeek),
    [data.strengthSessions, exerciseMuscleGroups, weekCount, endWeek],
  );
  const shift = (weeks: number) => {
    const next = addDays(endWeek, 7 * weeks);
    setEndWeek(next > currentWeek ? currentWeek : next);
  };
  const activeProgram = data.programs.find((p) => p.id === data.activeProgramId);
  const targets = useMemo(
    () => new Map((activeProgram ? getWeeklySetsByMuscleGroup(activeProgram.strengthTargets) : []).map((t) => [t.muscleGroup, t.weeklySets])),
    [activeProgram],
  );

  // Groupes prévus (du plus gros volume au plus petit), puis les autres groupes travaillés.
  const groups: MuscleGroup[] = [
    ...targets.keys(),
    ...[...history.byGroup.keys()].filter((mg) => !targets.has(mg)).sort(),
  ];
  const hasUngrouped = history.ungroupedSets.some((n) => n > 0);

  function cellClass(done: number, target: number | undefined) {
    if (done === 0) return 'text-ash-300';
    if (target === undefined) return 'text-ash-700';
    if (done >= target) return 'bg-amber-100 text-amber-800 font-semibold';
    return 'text-ash-700';
  }

  return (
    <Card className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Volume par semaine</h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => shift(-weekCount)}
            className="w-7 h-7 rounded text-ash-500 hover:text-ash-800 hover:bg-ash-100"
            title="Semaines précédentes"
            aria-label="Semaines précédentes"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => shift(weekCount)}
            disabled={endWeek >= currentWeek}
            className="w-7 h-7 rounded text-ash-500 hover:text-ash-800 hover:bg-ash-100 disabled:opacity-30"
            title="Semaines suivantes"
            aria-label="Semaines suivantes"
          >
            ›
          </button>
          {endWeek < currentWeek && (
            <button type="button" onClick={() => setEndWeek(currentWeek)} className="text-xs text-ember-600 hover:underline mr-1">
              aujourd'hui
            </button>
          )}
          <div className="flex rounded-lg border border-ash-300 overflow-hidden text-xs" role="group" aria-label="Nombre de semaines">
            {WEEK_CHOICES.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setWeekCount(n)}
                className={`px-2.5 py-1 ${weekCount === n ? 'bg-ember-600 text-ash-100' : 'bg-white text-ash-700'}`}
              >
                {n} sem.
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="text-xs text-ash-500">
        Séries réalisées par groupe musculaire.
        {activeProgram
          ? ` « Prévu » : volume du programme actif (${activeProgram.name}) ; en jaune, objectif atteint.`
          : ' Définis un programme actif (⭐) pour comparer au volume prévu.'}
      </p>

      {groups.length === 0 && !hasUngrouped ? (
        <p className="text-sm text-ash-500">Aucune séance sur cette période.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-xs text-ash-500">
                <th className="text-left font-medium py-1 pr-2">Groupe</th>
                {activeProgram && <th className="text-right font-medium px-2">Prévu</th>}
                {history.weeks.map((w) => (
                  <th key={w} className="text-right font-medium px-1.5 whitespace-nowrap">
                    {w === currentWeek ? 'Cette sem.' : formatWeek(w)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((mg) => {
                const row = history.byGroup.get(mg) ?? history.weeks.map(() => 0);
                const target = targets.get(mg);
                return (
                  <tr key={mg} className="border-t border-ash-100">
                    <td className="py-1 pr-2 whitespace-nowrap">
                      <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ backgroundColor: getMuscleGroupColor(mg) }} />
                      {mg}
                    </td>
                    {activeProgram && <td className="text-right px-2 text-ash-500">{target ?? '—'}</td>}
                    {row.map((done, i) => (
                      <td key={history.weeks[i]} className="text-right px-1.5">
                        <span className={`inline-block min-w-7 rounded px-1 tabular-nums ${cellClass(done, target)}`}>{done}</span>
                      </td>
                    ))}
                  </tr>
                );
              })}
              {hasUngrouped && (
                <tr className="border-t border-ash-100 text-ash-500 italic">
                  <td className="py-1 pr-2 whitespace-nowrap">Sans groupe</td>
                  {activeProgram && <td />}
                  {history.ungroupedSets.map((n, i) => (
                    <td key={history.weeks[i]} className="text-right px-1.5 tabular-nums">
                      <span className="inline-block min-w-7 px-1">{n}</span>
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
