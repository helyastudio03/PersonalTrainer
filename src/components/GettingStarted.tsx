import { Link } from 'react-router-dom';
import type { AppData } from '../types';
import { Card } from './ui';
import { getOnboardingChecklist } from '../lib/suggestions';

/**
 * Premiers pas, affichés sur Séances tant qu'aucune séance n'est enregistrée.
 * Les étapes déjà faites sont cochées ; le lien vers Séances (la page même) est omis.
 */
export function GettingStarted({ data }: { data: AppData }) {
  if (data.strengthSessions.length > 0) return null;
  const done: Record<string, boolean> = {
    'onboarding-1': data.programs.length > 0,
    'onboarding-2': !!data.activeProgramId && data.programs.some((p) => p.id === data.activeProgramId),
  };
  return (
    <Card className="space-y-2 border-ember-300">
      <h2 className="font-semibold text-ash-800">Pour commencer</h2>
      <ol className="space-y-2 text-sm text-ash-700">
        {getOnboardingChecklist().map((s, i) => (
          <li key={s.id} className={`flex items-start gap-2 ${done[s.id] ? 'text-ash-400 line-through' : ''}`}>
            <span className="font-semibold text-ash-500 shrink-0 no-underline">{done[s.id] ? '✓' : `${i + 1}.`}</span>
            <span className="flex-1">
              {s.text}
              {s.linkTo && s.linkTo !== '/' && !done[s.id] && (
                <>
                  {' '}
                  <Link to={s.linkTo} className="text-ember-600 font-medium whitespace-nowrap">
                    {s.linkLabel} →
                  </Link>
                </>
              )}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
