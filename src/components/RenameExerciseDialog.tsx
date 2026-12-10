import { useMemo, useState } from 'react';
import type { AppData } from '../types';
import { countExerciseUsage } from '../lib/programs';
import { listAllExerciseNames, normalizeExerciseName } from '../lib/records';
import { Button, Input, Label } from './ui';

/** Fenêtre « Renommer un exercice partout » (programmes + historique des séances). */
export function RenameExerciseDialog({
  data,
  onRename,
  onClose,
}: {
  data: AppData;
  onRename: (from: string, to: string) => void;
  onClose: () => void;
}) {
  const names = useMemo(() => listAllExerciseNames(data.programs, data.strengthSessions), [data]);
  const [from, setFrom] = useState(names[0] ?? '');
  const [to, setTo] = useState(names[0] ?? '');

  const usage = from ? countExerciseUsage(data, from) : null;
  const newName = to.trim();
  const mergeWith =
    newName && newName !== from
      ? names.find((n) => n !== from && normalizeExerciseName(n) === normalizeExerciseName(newName))
      : undefined;
  const canRename = from !== '' && newName !== '' && newName !== from;

  function pick(name: string) {
    setFrom(name);
    setTo(name);
  }

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-label="Renommer un exercice"
        className="bg-white rounded-lg p-4 max-w-md w-full shadow-lg space-y-3"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (!canRename) return;
          onRename(from, newName);
          onClose();
        }}
      >
        <div className="flex justify-between items-center">
          <h3 className="font-semibold">Renommer un exercice partout</h3>
          <button type="button" onClick={onClose} className="text-ash-500 hover:text-ash-700 text-sm" aria-label="Fermer">
            ✕
          </button>
        </div>

        {names.length === 0 ? (
          <p className="text-sm text-ash-600">Aucun exercice à renommer pour l'instant.</p>
        ) : (
          <>
            <div>
              <Label>Exercice</Label>
              <select
                className="w-full px-3 py-1.5 rounded-lg border border-ash-300 bg-white text-sm"
                value={from}
                onChange={(e) => pick(e.target.value)}
              >
                {names.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Nouveau nom</Label>
              <Input value={to} onChange={(e) => setTo(e.target.value)} autoFocus />
            </div>

            {usage && (
              <p className="text-xs text-ash-600">
                Sera modifié : {usage.programTargets} ligne(s) de programme, {usage.sessionEntries} exercice(s) de
                séance
                {usage.variantLinks > 0 ? `, ${usage.variantLinks} variante(s)` : ''}.
              </p>
            )}
            {mergeWith && (
              <p role="alert" className="text-xs text-ember-700 bg-ember-50 rounded p-2">
                « {mergeWith} » existe déjà : les deux exercices seront fusionnés (historique, records et courbes
                communs). Cette opération ne peut pas être annulée.
              </p>
            )}
          </>
        )}

        <div className="flex gap-2 justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" disabled={!canRename}>
            {mergeWith ? 'Fusionner' : 'Renommer'}
          </Button>
        </div>
      </form>
    </div>
  );
}
