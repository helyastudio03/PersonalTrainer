import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, RECORD_COLOR, RecordStar } from '../components/ui';
import type { AppData } from '../types';
import type { UseAppData } from '../lib/useAppData';
import { BackupCard } from '../components/BackupCard';
import { getSuggestions, isNewUser } from '../lib/suggestions';
import { MUSCLE_GROUPS } from '../types';
import { getMuscleGroupColor } from '../lib/muscleColors';
import { E1RM_MAX_REPS } from '../lib/records';

// Section repliable : l'aide tient en une liste de titres, un toucher ouvre le texte.
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="p-0!">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="w-full min-h-12 px-3 flex items-center justify-between gap-2 text-left font-semibold text-ash-800"
        >
          {title}
          <span aria-hidden className="text-sm text-ash-500">{open ? '▴' : '▾'}</span>
        </button>
      </h2>
      {open && <div className="px-3 pb-3 text-sm text-ash-700 space-y-2">{children}</div>}
    </Card>
  );
}

function GroupDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 pt-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-ash-500 whitespace-nowrap">
        {label}
      </span>
      <div className="h-px bg-ash-300 flex-1" />
    </div>
  );
}

function Star({ n }: { n?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 font-medium" style={{ color: RECORD_COLOR }}>
      {n ?? ''}
      <RecordStar />
    </span>
  );
}

/** Suppression de tout l'historique des séances, avec confirmation. */
function ClearHistoryCard({ appData }: { appData: UseAppData }) {
  const { data, clearStrengthSessions } = appData;
  const [confirming, setConfirming] = useState(false);
  const count = data.strengthSessions.length;
  if (count === 0) return null;
  return (
    <Card className="space-y-2">
      <h2 className="font-semibold text-ash-800">Supprimer l'historique</h2>
      {confirming ? (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-2">
          <p className="text-sm text-red-700 font-semibold">Supprimer définitivement les {count} séances ?</p>
          <div className="flex gap-2">
            <Button
              variant="danger"
              className="h-11 flex-1"
              onClick={() => {
                clearStrengthSessions();
                setConfirming(false);
              }}
            >
              Tout supprimer
            </Button>
            <Button variant="secondary" className="h-11 flex-1" onClick={() => setConfirming(false)}>
              Annuler
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-sm text-ash-700">
            Efface toutes les séances enregistrées (les programmes sont gardés). Exporte d'abord tes données
            si tu veux pouvoir les récupérer.
          </p>
          <Button variant="danger" className="w-full h-11" onClick={() => setConfirming(true)}>
            Supprimer l'historique
          </Button>
        </>
      )}
    </Card>
  );
}

/** Conseils du moment (ou premiers pas pour un nouvel utilisateur). */
function Suggestions({ data }: { data: AppData }) {
  const [suggestions] = useState(() => getSuggestions(data));
  const newUser = isNewUser(data);
  if (suggestions.length === 0) return null;
  return (
    <Card className="space-y-2 border-ember-300">
      <h2 className="font-semibold text-ash-800">{newUser ? 'Pour commencer' : 'Conseils'}</h2>
      <ul className="space-y-2 text-sm text-ash-700">
        {suggestions.map((s, i) => (
          <li key={s.id} className="flex items-start gap-2">
            {newUser && <span className="font-semibold text-ash-500 shrink-0">{i + 1}.</span>}
            <span className="flex-1">
              {s.text}
              {s.linkTo && (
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
      </ul>
    </Card>
  );
}

export default function Help({ appData }: { appData: UseAppData }) {
  const { data } = appData;
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">Aide</h1>

      <Suggestions data={data} />

      <Section title="Séances">
        <p>
          <strong>▶ Démarrer la séance</strong> prépare le prochain jour du programme, pré-rempli en gris avec
          la dernière fois. Règle avec – / +, puis <strong>Set fait ✓</strong> lance le repos. Une valeur grise
          ne compte qu'une fois cochée ou modifiée. <strong>Terminer la séance ✓</strong> enregistre.
        </p>
        <p>
          <strong>↑ poids</strong> sur un exercice : la dernière fois, le 1er set a atteint le haut de la
          fourchette du programme, c'est le moment de monter la charge.
        </p>
        <p>
          <strong>⋯</strong> sur un exercice : sets en plus ou en moins, notes ; ✕ le retire. Dans
          l'historique, <Star /> marque un record ; la date en haut ouvre les roulettes pour remonter le
          temps ; le ⋯ d'une séance la refait, la modifie ou la supprime.
        </p>
      </Section>

      <Section title="Programmes">
        <p>
          Touche <strong>Programme …</strong> en haut de Séances. Le programme <strong>actif</strong> propose
          la prochaine séance. Dans <strong>Modifier</strong> : touche un jour, puis un exercice pour régler
          sets et reps ; ⠿ le déplace ; le maillon entre deux exercices en fait un <strong>superset</strong>{' '}
          (enchaînés sans repos). Supprimer un jour ou le programme se fait en bas de l'écran.
        </p>
      </Section>

      <Section title="Progression et Records">
        <p>
          Tout se suit par <strong>groupe de séries</strong> au même poids (« 60kg × 8-7-6 ») : à même poids et
          même nombre de séries, le plus de reps au total gagne, 8-7-6 bat 8-7-5.
        </p>
        <p>
          <strong>Progression</strong> : Reps (une courbe par poids), Poids (le groupe le plus lourd) ou 1RM
          (charge max estimée sur le meilleur set, formule d'Epley, sets de plus de {E1RM_MAX_REPS} reps
          ignorés). Les pastilles choisissent l'exercice ; <strong>Autre…</strong> ouvre la liste complète.
        </p>
        <p>
          <strong>Records</strong> : touche un exercice pour le détail par poids ; « ↘ » indique que la
          dernière tentative est restée en dessous ; ↗ ouvre sa courbe.
        </p>
      </Section>

      <Section title="Assistant">
        <p>
          La bulle en haut ouvre un assistant à qui écrire ou parler : « que dois-je faire aujourd'hui ? »,
          « squat 100 kilos 8 reps »… Chaque proposition se confirme d'un toucher ou d'un « oui ». Avec{' '}
          <strong>Lire à voix haute</strong> et le micro, la séance se note sans rien taper.
        </p>
      </Section>

      <Section title="Couleurs des groupes musculaires">
        <div className="grid grid-cols-2 gap-2">
          {MUSCLE_GROUPS.map((mg) => (
            <div key={mg} className="flex items-center gap-2 text-xs">
              <span
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: getMuscleGroupColor(mg) }}
              />
              {mg}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Tes données">
        <p>
          Enregistrées en ligne, elles suivent sur tes autres appareils ; le nuage en haut indique l'état.
          Pour garder une copie, exporte-les ci-dessous.
        </p>
      </Section>

      <GroupDivider label="Sauvegarde" />
      <BackupCard appData={appData} />
      <ClearHistoryCard appData={appData} />
    </div>
  );
}
