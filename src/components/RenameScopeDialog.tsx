import { useState } from 'react';
import type { ExerciseRename } from '../lib/programs';
import { Button } from './ui';

export type RenameScope = 'everywhere' | 'local';

function plural(n: number, singular: string, pluralForm: string) {
  return `${n} ${n > 1 ? pluralForm : singular}`;
}

function describeUsage({ elsewhere }: ExerciseRename) {
  const parts = [];
  if (elsewhere.sessionEntries > 0) parts.push(plural(elsewhere.sessionEntries, 'séance enregistrée', 'séances enregistrées'));
  if (elsewhere.otherPrograms > 0) parts.push(plural(elsewhere.otherPrograms, 'autre programme', 'autres programmes'));
  if (elsewhere.variantLinks > 0) parts.push(plural(elsewhere.variantLinks, 'variante', 'variantes'));
  return parts.join(', ');
}

/**
 * À l'enregistrement d'un programme dont des exercices ont changé de nom :
 * pour chacun, le nouveau nom vaut-il partout (historique, records, courbes)
 * ou seulement dans ce programme ?
 */
export function RenameScopeDialog({
  renames,
  onConfirm,
  onCancel,
}: {
  renames: ExerciseRename[];
  onConfirm: (choices: Map<string, RenameScope>) => void;
  onCancel: () => void;
}) {
  const [choices, setChoices] = useState(() => new Map<string, RenameScope>());
  const complete = renames.every((r) => choices.has(r.from));

  function choose(from: string, scope: RenameScope) {
    setChoices((prev) => new Map(prev).set(from, scope));
  }

  const optionClass = (selected: boolean) =>
    `w-full min-h-12 px-3 py-2 rounded-lg border-2 text-left text-sm ${
      selected ? 'border-ember-500 bg-ember-50' : 'border-ash-200 bg-white'
    }`;

  return (
    <div className="fixed inset-0 bg-black/30 flex items-end justify-center z-50 p-3" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Exercice renommé"
        className="bg-white rounded-xl p-4 max-w-md w-full shadow-lg space-y-4 max-h-[85svh] overflow-y-auto mb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold">
          {renames.length > 1 ? 'Exercices renommés' : 'Exercice renommé'}
        </h3>
        {renames.map((r) => {
          const choice = choices.get(r.from);
          return (
            <fieldset key={r.from} className="space-y-2">
              <legend className="text-sm">
                <span className="font-semibold">« {r.from} »</span> → <span className="font-semibold">« {r.to} »</span>
                <span className="block text-xs text-ash-500 mt-0.5">L'ancien nom est aussi utilisé dans : {describeUsage(r)}.</span>
              </legend>
              <button
                type="button"
                aria-pressed={choice === 'everywhere'}
                className={optionClass(choice === 'everywhere')}
                onClick={() => choose(r.from, 'everywhere')}
              >
                <span className="font-semibold block">Renommer partout</span>
                <span className="text-xs text-ash-600">
                  Séances passées, autres programmes, records et courbes prennent le nouveau nom.
                </span>
                {r.mergeWith && (
                  <span className="block text-xs text-ember-700 mt-1">
                    « {r.mergeWith} » existe déjà : les deux exercices seront fusionnés. Irréversible.
                  </span>
                )}
              </button>
              <button
                type="button"
                aria-pressed={choice === 'local'}
                className={optionClass(choice === 'local')}
                onClick={() => choose(r.from, 'local')}
              >
                <span className="font-semibold block">Seulement dans ce programme</span>
                <span className="text-xs text-ash-600">
                  L'historique garde « {r.from} » : ce sera compté comme un autre exercice.
                </span>
              </button>
            </fieldset>
          );
        })}
        <div className="space-y-2">
          <Button className="w-full h-12 text-base" disabled={!complete} onClick={() => onConfirm(choices)}>
            Enregistrer le programme
          </Button>
          <Button variant="secondary" className="w-full h-11" onClick={onCancel}>
            Revenir au programme
          </Button>
        </div>
      </div>
    </div>
  );
}
