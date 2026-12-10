import { Suspense, lazy, useCallback } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { useAppData } from './lib/useAppData';
import { useSharedExerciseFilters } from './lib/useSharedFilters';
import { useSessionDraft } from './lib/useSessionDraft';
import Programs from './pages/Programs';
import Strength from './pages/Strength';
import Records from './pages/Records';
import Help from './pages/Help';

// Progression embarque la bibliothèque de graphiques (la plus lourde) : elle
// n'est téléchargée qu'à la première ouverture de la page.
const Progression = lazy(() => import('./pages/Progression'));

function App() {
  const appData = useAppData();
  const exerciseFilters = useSharedExerciseFilters();
  const draftStore = useSessionDraft();
  const { renameExercise } = appData;
  const { setChosenExercises } = exerciseFilters;

  // Un exercice renommé reste sélectionné dans les filtres Progression / Records.
  const renameExerciseEverywhere = useCallback(
    (from: string, to: string) => {
      renameExercise(from, to);
      const newName = to.trim();
      setChosenExercises((prev) => prev && [...new Set(prev.map((n) => (n === from ? newName : n)))]);
    },
    [renameExercise, setChosenExercises],
  );

  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout data={appData.data} saveFailed={appData.saveFailed} cloud={appData.cloud} draftStore={draftStore} />}>
          {/* Séances est la page d'accueil ; l'ancienne adresse y mène encore. */}
          <Route path="/" element={<Strength appData={appData} draftStore={draftStore} />} />
          <Route path="/musculation" element={<Navigate to="/" replace />} />
          <Route path="/programmes" element={<Programs appData={appData} onRenameExercise={renameExerciseEverywhere} />} />
          <Route
            path="/progression"
            element={
              <Suspense fallback={<p className="text-sm text-ash-500">Chargement…</p>}>
                <Progression appData={appData} filters={exerciseFilters} />
              </Suspense>
            }
          />
          <Route path="/records" element={<Records appData={appData} filters={exerciseFilters} />} />
          <Route path="/aide" element={<Help appData={appData} />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}

export default App;
