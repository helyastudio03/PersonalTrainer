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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-2">
      <h2 className="font-semibold text-ash-800">{title}</h2>
      <div className="text-sm text-ash-700 space-y-2">{children}</div>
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
          <strong>▶ Démarrer la séance</strong> prépare le prochain jour du programme actif, pré-rempli
          avec ce que tu as fait la dernière fois (en gris). Règle poids et reps avec – / +, puis{' '}
          <strong>Set fait ✓</strong> : le minuteur de repos démarre et on passe au set suivant. Une
          valeur grise ne compte qu'une fois le set coché ou modifié. À la fin,{' '}
          <strong>Terminer la séance ✓</strong> enregistre.
        </p>
        <p>
          Le bouton <strong>⋯</strong> d'un exercice permet d'ajouter ou retirer un set, prendre
          des notes ou retirer l'exercice. La ligne « nom · date ✎ » en haut change la date ou le jour.
          <strong> Annuler</strong> abandonne la séance (récupérable quelques secondes).
        </p>
        <p>
          Dans l'historique, <Star /> signale un record battu sur l'exercice. Les roulettes
          Mois / Jour font remonter dans le temps. Le ⋯ d'une séance permet de la refaire, de la
          supprimer, ou de la <strong>modifier</strong> : on peut alors toucher un exercice pour corriger
          ses sets. Pendant une séance, les onglets du bas sont masqués.
        </p>
      </Section>

      <Section title="Programmes">
        <p>
          Touche <strong>Programme …</strong> en haut de Séances. Un programme regroupe des jours (Upper,
          Lower…) avec leurs exercices ; le programme <strong>actif</strong> (interrupteur sur sa carte,
          quand il y en a plusieurs) sert à proposer la prochaine séance. Dans <strong>Modifier</strong>, touche
          un jour pour voir ses exercices, puis un exercice pour régler ses sets et reps ; ⠿ le déplace. Le
          maillon entre deux exercices crée un <strong>superset</strong> (encadré pointillé) : en séance, on
          enchaîne ses exercices sans repos, le minuteur part à la fin du tour. Pour supprimer un programme,
          ouvre <strong>Modifier</strong> : le bouton est tout en bas.
        </p>
      </Section>

      <Section title="Progression et Records">
        <p>
          Records et progression se suivent par <strong>groupe de séries</strong> : les séries d'un exercice au
          même poids (« 60kg × 8-7-6 »). À même poids et même nombre de séries, le groupe qui totalise le plus de
          reps est le record : 8-7-6 bat 8-7-5.
        </p>
        <p>
          <strong>Progression</strong> trace une courbe par séance : Reps (une courbe par poids, le total de reps
          du groupe), Poids (le groupe le plus lourd) ou 1RM : la charge max estimée pour une seule répétition, à
          partir du meilleur set (formule d'Epley) ; les sets de plus de {E1RM_MAX_REPS} reps sont ignorés.
          Toucher un point affiche le groupe de séries. <strong>Records</strong> donne le meilleur groupe à chaque
          poids, les records récents en premier : touche un exercice pour déplier le détail ; « ↘ » indique que
          la dernière tentative est restée en dessous.
        </p>
        <p>
          Le menu <strong>Exercices</strong> (recherche ou groupe musculaire) est commun aux deux pages.
          Sous la courbe, les exercices de la dernière séance s'affichent en un toucher ; dans Records,
          l'icône ↗ d'un exercice ouvre sa courbe.
        </p>
      </Section>

      <Section title="Assistant">
        <p>
          La bulle en haut de l'écran ouvre un assistant à qui écrire ou parler : « que dois-je faire
          aujourd'hui ? », « squat 100 kilos 8 reps »… Il ne modifie rien seul : chaque proposition se
          confirme d'un toucher ou d'un « oui » (« non » l'écarte). Avec <strong>Lire à voix haute</strong>{' '}
          et le micro, la séance se note sans rien taper : après une demande dictée, le micro se rouvre
          seul à la fin de la réponse (pour un « oui », un « non » ou la suite) ; un silence l'arrête. Sans assistant disponible, la bulle n'apparaît
          pas.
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
          Elles sont enregistrées en ligne et suivent sur tes autres appareils ; le petit nuage en haut
          indique l'état (hors ligne, les saisies partent dès que possible). Pour garder une copie,
          exporte-les ci-dessous.
        </p>
      </Section>

      <GroupDivider label="Sauvegarde" />
      <BackupCard appData={appData} />
      <ClearHistoryCard appData={appData} />
    </div>
  );
}
