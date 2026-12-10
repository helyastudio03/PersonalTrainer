import { formatShortDate, toLocalDateString } from '../lib/dates';
import { loadDraft } from '../lib/sessionDraft';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { UseAppData } from '../lib/useAppData';
import type { StrengthSession } from '../types';
import { Card, EmptyState } from '../components/ui';
import {
  getRecentPRImprovements,
  suggestNextProgramDay,
} from '../lib/records';

export default function Dashboard({ appData }: { appData: UseAppData }) {
  const { data } = appData;
  const [monthOffset, setMonthOffset] = useState(0);

  const activeProgram = data.programs.find((p) => p.id === data.activeProgramId);
  const [hasDraft] = useState(() => loadDraft() !== null);
  const suggestedDay = activeProgram
    ? suggestNextProgramDay(activeProgram, data.strengthSessions)
    : null;


  const recentPRs = getRecentPRImprovements(data.strengthSessions, 14).slice(0, 5);

  const sessionsByDate = new Map<string, StrengthSession[]>();
  for (const s of data.strengthSessions) {
    const list = sessionsByDate.get(s.date);
    if (list) list.push(s);
    else sessionsByDate.set(s.date, [s]);
  }

  function sessionLabel(s: StrengthSession): string {
    const programName = s.programId
      ? data.programs.find((p) => p.id === s.programId)?.name
      : undefined;
    const parts = [programName, s.name].filter((p): p is string => !!p);
    return parts.length > 0 ? parts.join(' · ') : 'Séance';
  }

  const today = new Date();
  const baseMonthDate = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
  const calendarYear = baseMonthDate.getFullYear();
  const calendarMonth = baseMonthDate.getMonth();
  const firstOfMonth = new Date(calendarYear, calendarMonth, 1);
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  const leadingBlanks = (firstOfMonth.getDay() + 6) % 7; // lundi = 0
  const todayStr = toLocalDateString(today);
  const calendarCells: (string | null)[] = [
    ...Array(leadingBlanks).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => {
      const d = i + 1;
      return `${calendarYear}-${String(calendarMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }),
  ];
  const calendarMonthLabel = baseMonthDate.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-3">
      <h1 className="sr-only">Accueil</h1>

      {activeProgram ? (
        <div className="space-y-1.5">
          <Link
            to="/musculation"
            state={{ startSession: true }}
            className="flex items-center justify-center min-h-14 px-4 rounded-xl bg-ember-600 text-ash-100 text-base font-semibold active:bg-ember-700 text-center"
          >
            {hasDraft
              ? '▶ Reprendre la séance en cours'
              : suggestedDay
                ? `▶ Démarrer la séance « ${suggestedDay.name.trim()} »`
                : '▶ Démarrer une séance'}
          </Link>
          <Link
            to="/programmes"
            className="min-h-9 px-1 flex items-center gap-1 text-sm text-ash-600 active:text-ember-700"
          >
            <span className="truncate">
              Programme : <span className="font-medium underline underline-offset-2">{activeProgram.name}</span>
            </span>
            <span aria-hidden className="shrink-0 text-ash-400">›</span>
          </Link>
        </div>
      ) : (
        <Card>
          <EmptyState>
            Aucun programme actif. <Link to="/programmes" className="text-ember-600 underline">Choisissez-en un</Link>{' '}
            depuis la page Programmes.
          </EmptyState>
        </Card>
      )}

      <div className="grid md:grid-cols-3 gap-3">
        <Card>
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => setMonthOffset((o) => o - 1)}
              className="text-ash-500 hover:text-ash-800 w-6 h-6 flex items-center justify-center rounded"
              title="Mois précédent"
              aria-label="Mois précédent"
            >
              ‹
            </button>
            <h2 className="font-semibold capitalize text-sm flex items-center gap-1.5">
              {calendarMonthLabel}
              {monthOffset !== 0 && (
                <button
                  type="button"
                  onClick={() => setMonthOffset(0)}
                  className="text-xs font-normal text-ember-600 hover:underline normal-case"
                >
                  aujourd'hui
                </button>
              )}
            </h2>
            <button
              type="button"
              onClick={() => setMonthOffset((o) => Math.min(0, o + 1))}
              disabled={monthOffset >= 0}
              className="text-ash-500 hover:text-ash-800 w-6 h-6 flex items-center justify-center rounded disabled:opacity-30 disabled:cursor-not-allowed"
              title="Mois suivant"
              aria-label="Mois suivant"
            >
              ›
            </button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center max-w-56 mx-auto">
            {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
              <div key={i} className="text-[9px] font-semibold text-ash-500 uppercase">
                {d}
              </div>
            ))}
            {calendarCells.map((dateStr, i) => {
              if (!dateStr) return <div key={i} />;
              const daySessions = sessionsByDate.get(dateStr) ?? [];
              const hasSession = daySessions.length > 0;
              const isToday = dateStr === todayStr;
              const day = Number(dateStr.slice(-2));
              const circleClass = `w-6 h-6 flex items-center justify-center rounded-full text-[11px] ${
                hasSession
                  ? 'bg-ember-600 text-ash-100 font-semibold'
                  : isToday
                    ? 'border border-ember-600 text-ash-700'
                    : 'text-ash-600'
              }`;
              if (!hasSession) {
                return (
                  <div key={i} title={dateStr} className={`${circleClass} cursor-default`}>
                    {day}
                  </div>
                );
              }
              // Jour avec séance : le toucher ouvre la séance dans l'historique
              // (zone tactile plus grande que la pastille).
              return (
                <Link
                  key={i}
                  to="/musculation"
                  state={{ goToDate: dateStr }}
                  aria-label={`Voir la séance du ${formatShortDate(dateStr)} : ${daySessions.map(sessionLabel).join(', ')}`}
                  className="w-9 h-9 -m-1.5 flex items-center justify-center rounded-full active:bg-ember-100"
                >
                  <span className={circleClass}>{day}</span>
                </Link>
              );
            })}
          </div>
        </Card>

        <Card>
          <div className="flex justify-between items-center mb-2">
            <h2 className="font-semibold">Records récents</h2>
            <Link to="/records" className="text-xs text-ember-600 hover:underline">
              Voir tout
            </Link>
          </div>
          {recentPRs.length === 0 ? (
            <EmptyState>Aucun record battu ces 14 derniers jours.</EmptyState>
          ) : (
            // Grille : poids alignés à droite, juste avant la colonne des reps.
            <ul className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-x-2 text-sm">
              {recentPRs.map((r) => (
                <li
                  key={`${r.exerciseName}-${r.weightKg}`}
                  className="col-span-full grid grid-cols-subgrid items-baseline border-b border-ash-200 py-1"
                >
                  <span className="min-w-0">{r.exerciseName}</span>
                  <span className="text-right text-ash-600 whitespace-nowrap tabular-nums">{r.weightKg} kg</span>
                  <span className="text-amber-600 font-medium whitespace-nowrap tabular-nums">
                    {r.previousMaxReps}→{r.maxReps} reps
                  </span>
                  <span className="text-xs text-ash-500 whitespace-nowrap">{formatShortDate(r.date)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

      </div>

    </div>
  );
}
