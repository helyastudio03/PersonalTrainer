import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { v4 as uuid } from 'uuid';
import type { UseAppData } from '../lib/useAppData';
import type { AppData, StrengthSession } from '../types';
import { Button, EmptyState } from '../components/ui';
import {
  formatMonthLabel,
  getExerciseMuscleGroups,
  getRecordsByExerciseDate,
  groupSessionsIntoCycleRows,
  monthKey,
  suggestNextProgramDay,
} from '../lib/records';
import { SessionCard } from '../components/SessionCard';
import { SessionForm } from '../components/SessionForm';
import { exerciseFromTarget, loadDraft, newDraft, saveDraft, type SessionDraft } from '../lib/sessionDraft';

function chipClassName(active: boolean) {
  return `text-sm min-h-9 px-3 rounded-full border transition-colors ${
    active
      ? 'bg-ember-600 text-ash-100 border-transparent'
      : 'border-ash-300 text-ash-700 hover:bg-ash-100'
  }`;
}

// Séance pré-remplie avec les exercices du jour suggéré du programme actif.
function buildSuggestedDraft(data: AppData): SessionDraft {
  const activeProgram = data.programs.find((p) => p.id === data.activeProgramId);
  if (!activeProgram) return newDraft();
  const suggestedDay = suggestNextProgramDay(activeProgram, data.strengthSessions);
  const exercises = suggestedDay
    ? activeProgram.strengthTargets.filter((t) => t.dayId === suggestedDay.id).map((t) => exerciseFromTarget(t))
    : [];
  return newDraft({
    programId: activeProgram.id,
    name: suggestedDay?.name.trim() ?? '',
    ...(exercises.length > 0 ? { exercises, activeExerciseId: exercises[0].id } : {}),
  });
}

export default function Strength({ appData }: { appData: UseAppData }) {
  const { data, addStrengthSession, updateStrengthSession, deleteStrengthSession, clearStrengthSessions } =
    appData;
  // Séance en cours de saisie (null : formulaire fermé), reprise au rechargement.
  // « Démarrer la séance » depuis l'accueil ouvre directement la saisie.
  const location = useLocation();
  const navigate = useNavigate();
  const startRequested = (location.state as { startSession?: boolean } | null)?.startSession === true;
  const [draft, setDraft] = useState<SessionDraft | null>(
    () => loadDraft() ?? (startRequested ? buildSuggestedDraft(data) : null),
  );
  const [confirmingClear, setConfirmingClear] = useState(false);
  const exerciseMuscleGroups = useMemo(
    () => getExerciseMuscleGroups(data),
    [data],
  );
  const recordsByExerciseDate = useMemo(
    () => getRecordsByExerciseDate(data.strengthSessions),
    [data.strengthSessions],
  );
  const [programFilter, setProgramFilter] = useState<string[]>([]);

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  useEffect(() => {
    // On oublie la demande pour qu'un retour arrière ne relance pas de séance.
    if (startRequested) navigate('.', { replace: true, state: null });
  }, [startRequested, navigate]);

  const activeProgram = data.programs.find((p) => p.id === data.activeProgramId);
  const suggestedDay = activeProgram ? suggestNextProgramDay(activeProgram, data.strengthSessions) : null;

  function toggleProgramFilter(id: string) {
    setProgramFilter((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  }

  function submit() {
    if (!draft) return;
    const validExercises = draft.exercises
      .map((e) => ({ ...e, sets: e.sets.filter((s) => s.reps !== 0 || s.weightKg !== 0) }))
      .filter((e) => e.exerciseName.trim() && e.sets.length > 0);
    if (validExercises.length === 0) return;
    addStrengthSession({
      date: draft.date,
      name: draft.name.trim() || undefined,
      notes: draft.notes.trim() || undefined,
      programId: draft.programId || undefined,
      exercises: validExercises,
    });
    setDraft(null);
  }

  function startSuggestedSession() {
    setDraft(buildSuggestedDraft(data));
  }

  function clearHistory() {
    clearStrengthSessions();
    setConfirmingClear(false);
  }

  function duplicateSession(session: StrengthSession) {
    const exercises = session.exercises.map((e) => ({
      id: uuid(),
      exerciseName: e.exerciseName,
      sets: e.sets.map((s) => ({ id: uuid(), reps: s.reps, weightKg: s.weightKg })),
      variantOf: e.variantOf,
    }));
    setDraft(
      newDraft({
        name: session.name ?? '',
        programId: session.programId ?? '',
        exercises,
        activeExerciseId: exercises[0]?.id,
      }),
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const sortedSessions = [...data.strengthSessions].sort((a, b) => b.date.localeCompare(a.date));

  const usedProgramIds = useMemo(
    () => [...new Set(data.strengthSessions.map((s) => s.programId).filter(Boolean))] as string[],
    [data.strengthSessions],
  );
  const filterablePrograms = data.programs.filter((p) => usedProgramIds.includes(p.id));

  const filteredHistory = useMemo(() => {
    if (programFilter.length === 0) return data.strengthSessions;
    return data.strengthSessions.filter((s) => s.programId && programFilter.includes(s.programId));
  }, [data.strengthSessions, programFilter]);

  const monthGroups = useMemo(() => {
    const chronological = [...filteredHistory].sort((a, b) => a.date.localeCompare(b.date));
    const rows = groupSessionsIntoCycleRows(chronological, data.programs);

    const byMonth = new Map<string, StrengthSession[][]>();
    for (const row of rows) {
      const key = monthKey(row[0].date);
      const list = byMonth.get(key);
      if (list) list.push(row);
      else byMonth.set(key, [row]);
    }
    return [...byMonth.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, monthRows]) => ({
        key,
        label: formatMonthLabel(monthRows[0][0].date),
        rows: [...monthRows].reverse(),
      }));
  }, [filteredHistory, data.programs]);

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">Séances</h1>

      {draft ? (
        <SessionForm
          data={data}
          draft={draft}
          onChange={(updater) => setDraft((d) => (d ? updater(d) : d))}
          onSubmit={submit}
          onCancel={() => setDraft(null)}
        />
      ) : (
        <div className="space-y-2">
          <Button className="w-full h-12 text-base" onClick={startSuggestedSession}>
            {suggestedDay ? `▶ Démarrer la séance « ${suggestedDay.name.trim()} »` : '+ Nouvelle séance'}
          </Button>
          {activeProgram && (
            <Button variant="secondary" className="w-full h-11" onClick={() => setDraft(newDraft())}>
              + Séance vierge
            </Button>
          )}
        </div>
      )}
      {sortedSessions.length === 0 ? (
        <EmptyState>Aucune séance de musculation enregistrée.</EmptyState>
      ) : (
        <>
          {filterablePrograms.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-ash-600">Filtrer par programme :</span>
              {filterablePrograms.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleProgramFilter(p.id)}
                  className={chipClassName(programFilter.includes(p.id))}
                >
                  {p.name}
                </button>
              ))}
              {programFilter.length > 0 && (
                <button
                  type="button"
                  onClick={() => setProgramFilter([])}
                  className="text-xs text-ash-500 hover:underline"
                >
                  Réinitialiser
                </button>
              )}
            </div>
          )}
          <p className="text-xs text-ash-500">Format des séries : poids (kg) × répétitions</p>
          {monthGroups.length === 0 ? (
            <EmptyState>Aucune séance pour ce filtre.</EmptyState>
          ) : (
          <div className="space-y-4">
            {monthGroups.map((group) => (
              <div key={group.key} className="space-y-2">
                <h2 className="text-sm font-semibold text-ash-600 uppercase tracking-wide border-b border-ash-200 pb-1">
                  {group.label}
                </h2>
                <div className="space-y-2">
                  {group.rows.map((row) => (
                    <div key={row[0].id} className="overflow-x-auto snap-x snap-mandatory -mx-3 px-3 pb-1 scroll-px-3">
                      <div
                        className="grid gap-2 items-start"
                        style={{
                          gridTemplateColumns:
                            row.length === 1 ? '1fr' : `repeat(${row.length}, min(82vw, 30rem))`,
                        }}
                      >
                        {row.map((s) => (
                          <div key={s.id} className="snap-start">
                          <SessionCard
                            session={s}
                            programs={data.programs}
                            exerciseMuscleGroups={exerciseMuscleGroups}
                            recordsByExerciseDate={recordsByExerciseDate}
                            updateStrengthSession={updateStrengthSession}
                            deleteStrengthSession={deleteStrengthSession}
                            onDuplicate={duplicateSession}
                          />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          )}
        </>
      )}

      {sortedSessions.length > 0 && (
        <div className="pt-4 border-t border-ash-200">
          {confirmingClear ? (
            <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-2">
              <p className="text-sm text-red-700 font-semibold">
                Supprimer définitivement les {sortedSessions.length} séances ?
              </p>
              <div className="flex gap-2">
                <Button variant="danger" className="h-11 flex-1" onClick={clearHistory}>
                  Tout supprimer
                </Button>
                <Button variant="secondary" className="h-11 flex-1" onClick={() => setConfirmingClear(false)}>
                  Annuler
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="danger" className="w-full h-11" onClick={() => setConfirmingClear(true)}>
              Supprimer l'historique
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
