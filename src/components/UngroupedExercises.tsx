import type { MuscleGroup } from '../types';
import { MUSCLE_GROUPS } from '../types';

/**
 * Bloc « Sans groupe » des filtres d'exercices : chaque exercice garde sa pastille
 * de sélection, avec à côté un menu pour lui attribuer un groupe musculaire.
 * Le choix est mémorisé et l'exercice rejoint alors son groupe partout dans l'appli.
 */
export function UngroupedExercises({
  names,
  isActive,
  onToggle,
  onAssign,
  chipClassName,
}: {
  names: string[];
  isActive: (name: string) => boolean;
  onToggle: (name: string) => void;
  onAssign: (name: string, muscleGroup: MuscleGroup) => void;
  chipClassName: (active: boolean) => string;
}) {
  if (names.length === 0) return null;
  return (
    <div className="border border-dashed border-ash-300 rounded-lg p-2 space-y-1.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-ash-500">Sans groupe</p>
      <p className="text-xs text-ash-500">
        Ces exercices ne figurent dans aucun programme : choisis leur groupe musculaire pour les classer.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {names.map((name) => (
          <span key={name} className="inline-flex items-center gap-1">
            <button type="button" onClick={() => onToggle(name)} className={chipClassName(isActive(name))}>
              {name}
            </button>
            <select
              aria-label={`Groupe musculaire de ${name}`}
              title="Choisir le groupe musculaire"
              className="text-xs rounded-full border border-ash-300 bg-white text-ash-600 px-1.5 py-1 max-w-[7.5rem]"
              value=""
              onChange={(e) => {
                if (e.target.value) onAssign(name, e.target.value as MuscleGroup);
              }}
            >
              <option value="">Groupe…</option>
              {MUSCLE_GROUPS.map((mg) => (
                <option key={mg} value={mg}>
                  {mg}
                </option>
              ))}
            </select>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Petit bouton pour retirer un groupe choisi à la main (l'exercice repasse « Sans groupe »). */
export function ResetMuscleGroupButton({ name, onReset }: { name: string; onReset: (name: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onReset(name)}
      title="Groupe choisi à la main — cliquer pour le retirer"
      aria-label={`Retirer le groupe choisi pour ${name}`}
      className="text-[11px] leading-none text-ash-400 hover:text-ember-600 px-0.5"
    >
      ↺
    </button>
  );
}
