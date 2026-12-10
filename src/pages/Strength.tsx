import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { v4 as uuid } from 'uuid';
import type { UseAppData } from '../lib/useAppData';
import type { StrengthSession } from '../types';
import { Button, EmptyState } from '../components/ui';
import {
  formatMonthLabel,
  getExerciseMuscleGroups,
  getRecordsByExerciseDate,
  monthKey,
  suggestNextProgramDay,
} from '../lib/records';
import { SessionCard } from '../components/SessionCard';
import { SessionForm } from '../components/SessionForm';
import { TimelineWheels } from '../components/TimelineWheels';
import { UndoToast } from '../components/UndoToast';
import { buildSuggestedDraft, exercisesToSave, hasEnteredValues, markAllSuggested, newDraft } from '../lib/sessionDraft';
import type { SessionDraftStore } from '../lib/useSessionDraft';
import {
  buildTimelineWheels,
  dateForWheel,
  distinctDatesDesc,
  type TimelineWheel,
} from '../lib/sessionTimeline';

function chipClassName(active: boolean) {
  return `text-sm min-h-9 px-3 rounded-full border transition-colors ${
    active
      ? 'bg-ember-600 text-ash-100 border-transparent'
      : 'border-ash-300 text-ash-700 hover:bg-ash-100'
  }`;
}

export default function Strength({ appData, draftStore }: { appData: UseAppData; draftStore: SessionDraftStore }) {
  const {
    data,
    addStrengthSession,
    updateStrengthSession,
    deleteStrengthSession,
    restoreStrengthSession,
    clearStrengthSessions,
  } = appData;
  // Dernière suppression, annulable quelques secondes.
  const [undo, setUndo] = useState<{ message: string; restore: () => void; key: number } | null>(null);
  const closeUndo = useCallback(() => setUndo(null), []);
  // Séance en cours de saisie (null : formulaire fermé), reprise au rechargement.
  // « Démarrer la séance » depuis l'accueil ouvre directement la saisie.
  const location = useLocation();
  const navigate = useNavigate();
  const navState = location.state as { startSession?: boolean; goToDate?: string } | null;
  const startRequested = navState?.startSession === true;
  // Jour touché dans le calendrier de l'accueil : on ouvre l'historique à cette date.
  const [dateRequested] = useState(() => navState?.goToDate ?? null);
  // La séance en cours est partagée avec l'assistant (et gardée sur l'appareil).
  const { draft, setDraft } = draftStore;
  const startHandled = useRef(false);
  useEffect(() => {
    if (startHandled.current) return;
    startHandled.current = true;
    if (startRequested && !draft) setDraft(buildSuggestedDraft(data));
  }, [startRequested, draft, data, setDraft]);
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
    // On oublie la demande pour qu'un retour arrière ne relance pas de séance.
    if (startRequested || navState?.goToDate) navigate('.', { replace: true, state: null });
  }, [startRequested, navState?.goToDate, navigate]);

  const activeProgram = data.programs.find((p) => p.id === data.activeProgramId);
  const suggestedDay = activeProgram ? suggestNextProgramDay(activeProgram, data.strengthSessions) : null;

  function toggleProgramFilter(id: string) {
    setProgramFilter((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  }

  function submit(): boolean {
    if (!draft) return false;
    const validExercises = exercisesToSave(draft);
    if (validExercises.length === 0) return false;
    addStrengthSession({
      date: draft.date,
      name: draft.name.trim() || undefined,
      notes: draft.notes.trim() || undefined,
      programId: draft.programId || undefined,
      exercises: validExercises,
    });
    setDraft(null);
    return true;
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
    // Les valeurs reprises sont des propositions, comme un pré-remplissage.
    setDraft(
      markAllSuggested(
        newDraft({
          name: session.name ?? '',
          programId: session.programId ?? '',
          exercises,
          activeExerciseId: exercises[0]?.id,
        }),
      ),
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

  // Historique affiché verticalement, du plus récent au plus ancien, par mois.
  const monthGroups = useMemo(() => {
    const byMonth = new Map<string, StrengthSession[]>();
    for (const session of [...filteredHistory].sort((a, b) => b.date.localeCompare(a.date))) {
      const key = monthKey(session.date);
      const list = byMonth.get(key);
      if (list) list.push(session);
      else byMonth.set(key, [session]);
    }
    return [...byMonth.entries()].map(([key, sessions]) => ({
      key,
      label: formatMonthLabel(sessions[0].date),
      sessions,
    }));
  }, [filteredHistory]);

  // Roulettes année / mois / semaine / jour : la date sélectionnée suit le
  // défilement de la liste, et tourner une roulette fait défiler la liste.
  const historyDates = useMemo(() => distinctDatesDesc(filteredHistory.map((s) => s.date)), [filteredHistory]);
  const [pickedDate, setPickedDate] = useState<string | null>(dateRequested);
  const selectedDate = pickedDate && historyDates.includes(pickedDate) ? pickedDate : historyDates[0];
  const wheels = selectedDate ? buildTimelineWheels(historyDates, selectedDate) : null;
  const bandRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);
  // Pendant un défilement lancé par les roulettes, la liste ne les met pas à jour.
  const scrollingToDate = useRef(false);
  const scrollingTimer = useRef<number | undefined>(undefined);

  const releaseScrollLock = useCallback(() => {
    window.clearTimeout(scrollingTimer.current);
    scrollingTimer.current = window.setTimeout(() => {
      scrollingToDate.current = false;
    }, 150);
  }, []);

  function goToDate(wheel: TimelineWheel, value: string, behavior: ScrollBehavior = 'smooth') {
    if (!selectedDate) return;
    const date = dateForWheel(historyDates, selectedDate, wheel, value);
    setPickedDate(date);
    const target = listRef.current?.querySelector<HTMLElement>(`[data-session-date="${date}"]`);
    const band = bandRef.current;
    if (!target || !band) return;
    scrollingToDate.current = true;
    releaseScrollLock();
    const top = target.getBoundingClientRect().top + window.scrollY - band.getBoundingClientRect().height - 8;
    // Espace ajouté sous la liste pour que les plus anciennes séances puissent
    // elles aussi remonter sous les roulettes (la page s'arrêterait avant).
    const spacer = spacerRef.current;
    if (spacer) {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      spacer.style.height = `${Math.max(0, spacer.offsetHeight + top - maxScroll)}px`;
    }
    window.scrollTo({ top, behavior });
  }

  // Arrivée depuis le calendrier de l'accueil : défile jusqu'à la séance.
  const goToDateRef = useRef(goToDate);
  goToDateRef.current = goToDate;
  useEffect(() => {
    if (dateRequested) goToDateRef.current('day', dateRequested, 'instant');
  }, [dateRequested]);

  useEffect(() => {
    let frame = 0;
    function onScroll() {
      if (scrollingToDate.current) {
        releaseScrollLock();
        return;
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const band = bandRef.current;
        const list = listRef.current;
        if (!band || !list) return;
        const bandBottom = band.getBoundingClientRect().bottom;
        const cards = list.querySelectorAll<HTMLElement>('[data-session-date]');
        for (const card of cards) {
          if (card.getBoundingClientRect().bottom > bandBottom + 40) {
            const date = card.dataset.sessionDate!;
            setPickedDate((prev) => (prev === date ? prev : date));
            return;
          }
        }
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [releaseScrollLock]);

  useEffect(() => () => window.clearTimeout(scrollingTimer.current), []);

  return (
    <div className="space-y-3">
      <h1 className="sr-only">Séances</h1>

      {draft ? (
        <SessionForm
          data={data}
          draft={draft}
          onChange={(updater) => setDraft((d) => (d ? updater(d) : d))}
          onSubmit={submit}
          onCancel={() => {
            const abandoned = draft;
            setDraft(null);
            // Pas de confirmation : la séance abandonnée peut être reprise quelques secondes.
            if (hasEnteredValues(abandoned)) {
              setUndo({ message: 'Séance abandonnée', restore: () => setDraft((d) => d ?? abandoned), key: Date.now() });
            }
          }}
        />
      ) : (
        <div className="space-y-0.5">
          <Button className="w-full h-12 text-base" onClick={startSuggestedSession}>
            {suggestedDay ? `▶ Démarrer la séance « ${suggestedDay.name.trim()} »` : '+ Nouvelle séance'}
          </Button>
          {activeProgram && (
            <button
              type="button"
              className="block mx-auto min-h-9 px-3 text-sm text-ash-600 underline underline-offset-2 active:text-ember-700"
              onClick={() => setDraft(newDraft())}
            >
              ou séance vierge
            </button>
          )}
        </div>
      )}
      {/* Pendant la saisie, seule la séance en cours est affichée. */}
      {draft ? null : sortedSessions.length === 0 ? (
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
          {monthGroups.length === 0 ? (
            <EmptyState>Aucune séance pour ce filtre.</EmptyState>
          ) : (
          <div ref={listRef} className="space-y-2">
            {wheels && (
              <div
                ref={bandRef}
                className="sticky top-0 z-10 -mx-3 px-3 pt-1 pb-1.5 bg-white/95 backdrop-blur border-b border-ash-200 shadow-sm"
              >
                <TimelineWheels wheels={wheels} onChange={goToDate} />
              </div>
            )}
            {monthGroups.map((group) => (
              <div key={group.key} className="space-y-2">
                {/* Le mois est donné par les roulettes : titre gardé pour les lecteurs d'écran. */}
                <h2 className="sr-only">
                  {group.label}
                </h2>
                {group.sessions.map((s) => (
                  <div key={s.id} data-session-date={s.date}>
                    <SessionCard
                      session={s}
                      programs={data.programs}
                      exerciseMuscleGroups={exerciseMuscleGroups}
                      recordsByExerciseDate={recordsByExerciseDate}
                      updateStrengthSession={updateStrengthSession}
                      deleteStrengthSession={deleteStrengthSession}
                      onDuplicate={duplicateSession}
                      onRemoved={(message, before: StrengthSession) =>
                        setUndo({ message, restore: () => restoreStrengthSession(before), key: Date.now() })
                      }
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
          )}
        </>
      )}

      {!draft && sortedSessions.length > 0 && (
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
      {!draft && <div ref={spacerRef} aria-hidden />}
      {undo && (
        <UndoToast
          key={undo.key}
          message={undo.message}
          onUndo={undo.restore}
          onClose={closeUndo}
          offsetRem={draft?.restEndsAt ? 3.75 : 0}
        />
      )}
    </div>
  );
}
