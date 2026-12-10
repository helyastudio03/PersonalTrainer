import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, RECORD_COLOR, RecordStar } from '../components/ui';
import type { AppData } from '../types';
import type { UseAppData } from '../lib/useAppData';
import { BackupCard } from '../components/BackupCard';
import { getSuggestions, isNewUser } from '../lib/suggestions';
import { MUSCLE_GROUPS } from '../types';
import { getMuscleGroupColor } from '../lib/muscleColors';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-2">
      <h2 className="font-semibold text-ash-800">{title}</h2>
      <div className="text-sm text-ash-700 space-y-2">{children}</div>
    </Card>
  );
}

function SubHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="text-sm font-semibold text-ash-700 mt-3 first:mt-0">{children}</h3>;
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

      <Section title="Avant de commencer">
        <p>
          Dans Claude, tes données sont enregistrées en ligne : tu les retrouves sur ton téléphone et sur
          tes autres appareils. Le petit nuage en haut indique l'état — coché quand tout est enregistré,
          « Hors ligne » si la connexion manque (les saisies restent alors sur l'appareil et partent dès
          que possible).
        </p>
        <p>
          Pour garder une copie de côté, la partie <strong>Sauvegarde</strong> en bas de cette page exporte
          tes données dans un fichier, que tu peux réimporter au besoin.
        </p>
      </Section>

      <GroupDivider label="Les pages" />

      <Section title="Séances">
        <SubHeading>Enregistrer</SubHeading>
        <p>
          C'est la page d'ouverture de l'app. <strong>▶ Démarrer la séance</strong> prépare le prochain
          jour du programme actif, exercices déjà remplis (ou reprend la séance en cours) ; juste dessous,{' '}
          <strong>Programme : …</strong> ouvre les programmes et <strong>Séance vierge</strong> part de zéro. Un exercice à la fois est ouvert :
          règle poids et répétitions avec – / +, puis <strong>Set fait ✓</strong> passe au suivant.
          En haut, une ligne « nom · date ✎ » : touche-la pour changer la date, le nom, le programme ou
          le jour. Après le dernier set, le gros bouton devient <strong>Terminer la séance ✓</strong>{' '}
          et enregistre directement.
          Le bouton <strong>⋯</strong> d'un exercice donne le reste : ajouter ou retirer un set, noter
          un ressenti, voir le détail de la dernière fois, retirer l'exercice. <strong>Annuler</strong>{' '}
          abandonne la séance, avec quelques secondes pour revenir en arrière.
          La saisie est gardée si tu quittes la page. Un exercice hors programme peut être noté comme
          variante d'un exercice prévu (badge 🔀 sur Programmes).
        </p>
        <p>
          Les sets sont <strong>pré-remplis en gris</strong> avec ce que tu as fait la dernière fois.
          Une valeur grise ne compte qu'une fois le set coché ✓ ou modifié : un set sauté n'est
          jamais enregistrée. Même règle pour <strong>⧉ Refaire</strong>.
        </p>
        <p>
          Chaque set coché lance le <strong>minuteur de repos</strong> (−15 s / +15 s pour l'ajuster,
          la durée est retenue ; ✕ pour l'arrêter). À la fin : un son, et une vibration si le téléphone le
          permet. Pendant la saisie, l'écran reste allumé quand l'appareil l'autorise.
        </p>
        <SubHeading>Historique</SubHeading>
        <p>
          Les séances sont listées de la plus récente à la plus ancienne. Chaque exercice tient sur une
          ligne : performance à droite (poids × répétitions de chaque set) et, en cas de record, la
          progression <Star /> 6→8 (répétitions avant → après).
        </p>
        <p>
          Les roulettes <strong>Année / Mois / Jour</strong> en haut de la liste permettent de remonter
          dans le temps : fais-les tourner ou touche une valeur pour aller à la séance. Elles ne proposent
          que des dates où il y a une séance, et suivent la liste quand tu la fais défiler.
        </p>
        <p>
          Touche un exercice pour le corriger ou le retirer. Le bouton ⋯ d'une séance donne{' '}
          <strong>⧉ Refaire</strong> (la recommencer aujourd'hui), <strong>✏️ Modifier</strong> (date,
          nom, programme, notes) et <strong>✕ Supprimer</strong>. Après une suppression, un bandeau{' '}
          <strong>Annuler</strong> permet de revenir en arrière pendant quelques secondes.
        </p>
      </Section>

      <Section title="Programmes">
        <p>
          On y accède depuis Séances (en touchant <strong>Programme : …</strong>), ou par les liens des conseils en haut de
          cette page.
        </p>
        <p>
          Un programme regroupe des <strong>jours</strong> (Upper, Lower…), chacun avec ses exercices
          cibles. <strong>★ Actif</strong> désigne le programme utilisé pour proposer la prochaine
          séance.
        </p>
        <p>
          Chaque exercice a une barre de couleur selon son groupe musculaire. Sous chaque jour, puis en bas
          de la carte pour toute la semaine, le <strong>nombre de sets par groupe musculaire</strong> ;
          touche un groupe pour mettre ses exercices en évidence.
        </p>
        <p>
          Dans <strong>Modifier</strong>, renommer un exercice demande s'il faut le renommer partout
          (historique compris) ou seulement dans ce programme. Le badge <strong>🔀</strong> signale des
          variantes réalisées à la place d'un exercice — touche-le pour le détail.
        </p>
        <p>
          <strong>Supersets</strong> : dans <strong>Modifier</strong>, « 🔗 Lier au suivant »
          lie un exercice au suivant (deux, trois ou plus), « ✂ Délier » les sépare. Ils s'affichent
          dans un encadré pointillé et se déplacent ensemble avec la poignée ⠿. En séance, « Set fait »
          enchaîne sur l'exercice suivant du superset sans repos ; le minuteur part à la fin du tour,
          puis on revient au premier. L'assistant les annonce ensemble.
        </p>
      </Section>

      <Section title="Progression">
        <p>
          Choisis une <strong>métrique</strong> ; chaque point est une séance :
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>Reps</strong> : une courbe par poids, pour voir les répétitions progresser à charge
            fixe ;
          </li>
          <li>
            <strong>Poids</strong> : une courbe par nombre de répétitions, pour voir la charge progresser ;
          </li>
          <li>
            <strong>Poids x Reps</strong> et <strong>1RM estimé</strong> : une courbe par exercice, sur la
            meilleur set ;
          </li>
          <li>
            <strong>Volume (sets)</strong> : le nombre de sets réalisés, avec une courbe « Total »
            quand plusieurs exercices sont choisis.
          </li>
        </ul>
        <p>
          Au départ, le graphique montre le dernier exercice enregistré (depuis Records, toucher un exercice ouvre sa courbe). Le menu{' '}
          <strong>Exercices</strong> permet d'en chercher un ou d'en choisir plusieurs ; toucher un groupe musculaire
          sélectionne tous ses exercices. Une étoile sur la courbe marque un record ; touche un
          point pour son détail.
        </p>
      </Section>

      <Section title="Records">
        <p>
          Le poids maximal soulevé pour chaque nombre de répétitions, par exercice — le record à 5 reps et
          celui à 8 reps sont suivis séparément.
        </p>
        <p>
          Quand la dernière tentative n'a pas retrouvé le niveau du record, une ligne l'indique : par
          exemple « ↘ 52,5kg le 29/11/26 ». Les exercices où tu as battu un record dernièrement
          sont en premier.
        </p>
      </Section>

      <Section title="Assistant">
        <p>
          La bulle de discussion en haut de l'écran ouvre un assistant à qui écrire ou parler : « que dois-je faire
          aujourd'hui ? », « mes records au développé couché », « squat 100 kilos 8 reps »… Il répond à
          partir de tes séances enregistrées.
        </p>
        <p>
          Il ne modifie jamais rien seul : quand il propose de démarrer une séance ou de noter un
          set, une carte s'affiche et c'est toi qui décides — en touchant <strong>Enregistrer</strong>{' '}
          ou <strong>Ignorer</strong>, ou en répondant simplement « oui » ou « non » (à la voix ou par
          écrit). « Non, c'était 90 kilos » écarte la proposition et en demande une corrigée. Un set
          enregistré ainsi est coché et lance le minuteur, comme « Set fait ».
        </p>
        <p>
          Pour parler, utilise le bouton 🎙️ quand il est présent, sinon le micro du clavier du
          téléphone. <strong>Lire à voix haute</strong> fait lire les réponses et les propositions
          (« … Oui ou non ? ») : avec le micro, la séance peut se noter sans rien taper. Une connexion
          est nécessaire. Si l'assistant n'est pas disponible, la bulle
          n'apparaît pas et l'application fonctionne exactement de la même façon.
        </p>
      </Section>

      <GroupDivider label="Éléments transversaux" />

      <Section title="Le code couleur par groupe musculaire">
        <p>
          Chaque groupe musculaire a sa couleur, en petites touches discrètes (barre, pastille) sur
          toutes les pages.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 pt-1">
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

      <Section title="Étoile et flèche">
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>Étoile</strong> (Séances, Progression) : record personnel battu. Plusieurs
            records le même jour = un chiffre devant l'étoile.
          </li>
          <li>
            <strong>Flèche ↘</strong> (Records) : le record n'a pas été ré-atteint à la dernière
            tentative.
          </li>
        </ul>
      </Section>

      <Section title="Choix des exercices">
        <p>
          Progression et Records ont le même menu <strong>Exercices</strong> (recherche et groupes musculaires) : ce qui est choisi sur l'une
          reste appliqué sur l'autre. Sur Séances, le
          filtre par programme (quand il y en a plusieurs) est indépendant.
        </p>
      </Section>

      <GroupDivider label="Sauvegarde" />
      <BackupCard appData={appData} />
      <ClearHistoryCard appData={appData} />
    </div>
  );
}
