import { useState } from 'react';
import { normalizeExerciseName } from '../lib/records';

/**
 * Recherche d'exercice au clavier : on tape quelques lettres (accents et
 * majuscules ignorés), on touche le résultat. Les exercices choisis
 * s'affichent en dessous et se retirent d'un toucher.
 */
export function ExerciseSearch({
  names,
  selected,
  onPick,
  onRemove,
  emptyLabel,
}: {
  names: string[];
  selected: string[];
  onPick: (name: string) => void;
  onRemove: (name: string) => void;
  emptyLabel?: string; // texte quand rien n'est choisi (aucun si absent)
}) {
  const [query, setQuery] = useState('');
  const q = normalizeExerciseName(query);
  const matches = q
    ? names.filter((n) => !selected.includes(n) && normalizeExerciseName(n).includes(q)).slice(0, 8)
    : [];

  return (
    <div className="space-y-2">
      <input
        type="search"
        enterKeyHint="search"
        aria-label="Rechercher un exercice"
        placeholder="🔍 Rechercher un exercice"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="w-full h-11 px-3 rounded-lg border border-ash-300 bg-white text-base focus:outline-none focus:ring-2 focus:ring-ember-500"
      />
      {q && (
        <ul className="border border-ash-200 rounded-lg divide-y divide-ash-100 bg-white overflow-hidden">
          {matches.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-ash-500">Aucun exercice trouvé</li>
          ) : (
            matches.map((name) => (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(name);
                    setQuery('');
                  }}
                  className="w-full min-h-11 px-3 text-left text-base active:bg-ember-50"
                >
                  {name}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
      {(selected.length > 0 || emptyLabel) && (
      <div className="flex flex-wrap gap-1.5">
        {selected.length === 0 ? (
          <span className="text-sm text-ash-500">{emptyLabel}</span>
        ) : (
          selected.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => onRemove(name)}
              aria-label={`Retirer ${name}`}
              className="min-h-9 pl-3 pr-2 rounded-full bg-ember-600 text-ash-100 text-sm flex items-center gap-1.5"
            >
              {name} <span aria-hidden>✕</span>
            </button>
          ))
        )}
      </div>
      )}
    </div>
  );
}
