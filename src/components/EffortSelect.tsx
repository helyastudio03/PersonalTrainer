import { EFFORTS, EFFORT_LABELS, isEffort, type Effort } from '../lib/effort';

/**
 * Choix de l'effort : la case montre le code court (« TF »), la liste du
 * téléphone les libellés complets (« TF : technical failure »). `hint`
 * (l'effort visé par le programme) s'affiche en gris tant que rien n'est choisi.
 */
export function EffortSelect({
  value,
  onChange,
  label,
  hint,
  className = '',
}: {
  value: Effort | undefined;
  onChange: (effort: Effort | undefined) => void;
  label: string;
  hint?: Effort;
  className?: string;
}) {
  return (
    <div
      className={`relative h-11 rounded-lg border border-ash-300 bg-white flex items-center justify-center focus-within:ring-2 focus-within:ring-ember-500 ${className}`}
    >
      <span
        aria-hidden
        className={`text-[13px] min-[400px]:text-sm tracking-tight whitespace-nowrap ${
          value ? 'font-semibold text-ash-800' : 'text-ash-400'
        }`}
      >
        {value ?? hint ?? '—'}
      </span>
      <select
        aria-label={label}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        value={value ?? ''}
        onChange={(e) => onChange(isEffort(e.target.value) ? e.target.value : undefined)}
      >
        <option value="">—</option>
        {EFFORTS.map((effort) => (
          <option key={effort} value={effort}>
            {EFFORT_LABELS[effort]}
          </option>
        ))}
      </select>
    </div>
  );
}
