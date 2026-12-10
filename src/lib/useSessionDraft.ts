import { useEffect, useState } from 'react';
import { loadDraft, saveDraft, type SessionDraft } from './sessionDraft';

// Séance en cours de saisie, partagée par la page Séances et l'assistant.
// Gardée sur l'appareil à chaque modification (reprise au rechargement).
export interface SessionDraftStore {
  draft: SessionDraft | null;
  setDraft: (update: SessionDraft | null | ((prev: SessionDraft | null) => SessionDraft | null)) => void;
}

export function useSessionDraft(): SessionDraftStore {
  const [draft, setDraft] = useState<SessionDraft | null>(() => loadDraft());
  useEffect(() => {
    saveDraft(draft);
  }, [draft]);
  return { draft, setDraft };
}
