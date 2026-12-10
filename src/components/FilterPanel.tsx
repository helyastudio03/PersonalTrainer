import { useState } from 'react';
import type { ReactNode } from 'react';
import { Card } from './ui';

/** Choix des exercices, replié par défaut, avec un résumé (Progression et Records). */
export function FilterPanel({
  summary,
  onReset,
  children,
  defaultOpen = false,
}: {
  summary: ReactNode;
  onReset: () => void;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card className="p-0!">
      <div className="flex items-center">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex-1 min-w-0 min-h-12 px-3 flex items-center gap-2 text-left"
        >
          <span className="text-sm font-semibold text-ash-700 shrink-0">Exercices</span>
          <span className="text-xs text-ash-500 truncate">{summary}</span>
          <span aria-hidden className="ml-auto text-ash-500">
            {open ? '▴' : '▾'}
          </span>
        </button>
        <button
          type="button"
          onClick={onReset}
          title="Réinitialiser le choix des exercices"
          aria-label="Réinitialiser le choix des exercices"
          className="w-12 h-12 shrink-0 text-ash-600 text-lg"
        >
          ↺
        </button>
      </div>
      {open && <div className="px-3 pb-3 space-y-3">{children}</div>}
    </Card>
  );
}
