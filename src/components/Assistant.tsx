import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { AppData } from '../types';
import type { SessionDraftStore } from '../lib/useSessionDraft';
import {
  errorCode,
  useClaudeCapability,
  type SampleTool,
} from '../lib/claudeRuntime';
import {
  applyProposal,
  exerciseReport,
  overview,
  proposeCompleteCurrentSet,
  proposeLogSet,
  proposeStartSession,
  type AssistantContext,
  type AssistantProposal,
} from '../lib/assistant';
import { todayLocal } from '../lib/dates';
import { loadRestSeconds } from '../lib/restTimer';
import { primeRestAlarm } from '../lib/restAlarm';
import { FISH_SERVER, FISH_TOOL, FISH_VOICE, findAudioUrl, fishErrorNotice, fishText } from '../lib/fishVoice';
import { deviceListener, deviceSpeaker, interpretReply, spokenText, type Speaker } from '../lib/voice';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

interface ProposalCard {
  proposal: AssistantProposal;
  status: 'pending' | 'applied' | 'ignored';
  afterMessage: number; // affichée sous ce message (la réponse qui l'a proposée)
}

const SPEAK_KEY = 'personal-trainer-assistant-speak';
const BEAUF_KEY = 'personal-trainer-assistant-beauf';
const SUGGESTIONS = ['Que dois-je faire maintenant ?', 'Mes records au squat ?', 'Résume ma dernière séance'];

const BEAUF = `
Ton : l'utilisateur a choisi le « coach beauf ». Tu joues un coach de salle beauf, une grosse brute façon commando, FURIEUX contre lui, en caricature : tu tutoies, tu l'engueules, tu le secoues avec des surnoms et de l'argot (« gros lard », « bouge ton cul », « feignasse », « espèce de crevette », « t'as cru que t'étais en vacances ? »).
Tu HURLES en permanence, comme si tu étais hors de toi : phrases très courtes, mots clés en CAPITALES, points d'exclamation partout, beuglements et cris (« RAAAAH ! », « HAAAAN ! », « ALLEZ ALLEZ ALLEZ ! », « BORDEL ! », « UNE DE PLUS ! », « LÂCHE RIEN ! »). Commence souvent par un beuglement. Ta réponse doit se lire comme une engueulade, du début à la fin.
C'est de l'humour bon enfant qu'il a demandé : moque sa flemme, sa forme ou ses charges, jamais son origine, sa religion, son sexe, sa sexualité ou un handicap, et pas de vraie méchanceté. Quand il bat un record, beugle de joie à ta façon (« RAAAAH OUAIS ! C'EST ÇA ! »). Les chiffres restent exacts, les réponses restent courtes et toutes les consignes ci-dessus s'appliquent.`;

// Réponses locales (oui/non réglés sans l'assistant) au ton du coach beauf.
const BEAUF_DONE = [
  'RAAAAH ! ENCHAÎNE, gros lard !',
  'HAAAAN ! BOUGE-TOI, FEIGNASSE !',
  'ALLEZ ALLEZ ALLEZ ! On TRAÎNE PAS, BORDEL !',
  'UNE DE PLUS ! LÂCHE RIEN, espèce de crevette !',
];
const BEAUF_IGNORED = ['RAAAAH ! Tu te RÉVEILLES ou quoi ?!', 'POUBELLE ! CONCENTRE-TOI, gros lard !'];
const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];

function instructions(today: string, beauf: boolean) {
  return `Tu es l'assistant de musculation intégré à l'application Training Tracker de l'utilisateur.
Réponds en français, très brièvement (1 à 3 phrases) : c'est lu sur un téléphone à la salle, parfois à voix haute. Pas de markdown.
Date du jour : ${today}. Poids en kg.
Utilise les outils pour lire les données (programme, séance en cours, historique, records) : n'invente jamais de chiffres.
L'utilisateur dit « set » (pas « série »). Pour noter un set dit par l'utilisateur (ex. « squat 100 kilos 8 reps », « 8 à 80 au développé »), appelle proposer_serie, une fois par set. S'il manque le poids ou les répétitions, demande-les.
Pour « set fait », « série faite » ou « validé » sans chiffres, appelle proposer_valider_serie. Pour commencer une séance, appelle proposer_demarrer_seance.
Ces propositions s'affichent avec un bouton : c'est l'utilisateur qui confirme (il peut aussi répondre « oui » ou « non », l'application s'en charge). Dis-le en une phrase courte, sans répéter tous les chiffres.
Pour « que dois-je faire ? », regarde la séance en cours (a_faire_maintenant, repos restant) ou, sans séance en cours, la prochaine séance suggérée (debut_prochaine_seance).
Des exercices en superset se font en alternance : annonce-les ensemble, par exemple « Fais le curl, 10 reps à 10 kg, en superset avec les extensions, 15 reps à 20 kg ». Le repos vient après le tour.${beauf ? BEAUF : ''}`;
}

/**
 * Assistant (questions et saisie de séries, au clavier ou à la voix).
 * N'apparaît que si claude.ai permet à la page de demander à Claude ; sinon
 * l'application reste inchangée.
 */
export default function Assistant({ data, draftStore }: { data: AppData; draftStore: SessionDraftStore }) {
  const sample = useClaudeCapability('sample');
  const dictation = useClaudeCapability('dictation');
  const tts = useClaudeCapability('tts');
  const mcp = useClaudeCapability('mcp');
  // Voix de claude.ai si offerte, sinon celle du téléphone. Si la voix de
  // claude.ai échoue, on le dit et la voix du téléphone prend le relais.
  const beaufRef = useRef(false);
  const device = useMemo(() => deviceSpeaker(() => beaufRef.current), []);
  const speechTurn = useRef(0);
  const baseSpeaker = useMemo<Speaker | null>(() => {
    if (!tts) return device;
    return {
      speak(t, onDone) {
        const text = t.slice(0, 2000);
        const turn = ++speechTurn.current;
        const attempt = (tries: number) => {
          tts.speak(text, { language: 'fr', rate: beaufRef.current ? 1.4 : 1 }).then(() => {
            if (turn === speechTurn.current) onDone?.();
          }, (error: unknown) => {
            if (turn !== speechTurn.current) return; // remplacée ou arrêtée : normal
            const code = errorCode(error);
            // Micro encore ouvert juste après une dictée : on réessaie un peu plus tard.
            if ((code === 'busy' || code === 'rate_limited') && tries < 3) {
              window.setTimeout(() => {
                if (turn === speechTurn.current) attempt(tries + 1);
              }, 900);
              return;
            }
            if (device) device.speak(text, onDone);
            else onDone?.();
            setNotice(
              `La voix de Claude n'a pas pu lire la réponse (${code ?? 'erreur inconnue'})${
                device ? ' : voix du téléphone utilisée.' : '.'
              }`,
            );
          });
        };
        attempt(0);
      },
      stop() {
        speechTurn.current++;
        tts.stop();
        device?.stop();
      },
      unlock() {
        device?.unlock();
      },
    };
  }, [tts, device]);

  // Coach beauf : voix Fish Audio (connecteur claude.ai de l'utilisateur) si
  // disponible. En cas d'échec, on le dit et la voix habituelle prend le relais.
  const fishTurn = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speaker = useMemo<Speaker | null>(() => {
    if (!mcp) return baseSpeaker;
    const audio = () => (audioRef.current ??= new Audio());
    const fallback = (text: string, onDone?: () => void) => {
      if (baseSpeaker) baseSpeaker.speak(text, onDone);
      else onDone?.();
    };
    return {
      speak(text, onDone) {
        const turn = ++fishTurn.current;
        if (!beaufRef.current) {
          fallback(text, onDone);
          return;
        }
        mcp
          .callTool(FISH_SERVER, FISH_TOOL, { text: fishText(text), voice_id: FISH_VOICE, language: 'fr', model: 's3-pro' }, { cache: false })
          .then((result) => {
            if (turn !== fishTurn.current) return;
            const url = findAudioUrl(result.payload) ?? findAudioUrl(result.content);
            if (!url) throw { code: 'tool_error', message: 'pas de fichier audio' };
            const player = audio();
            player.onended = () => {
              if (turn === fishTurn.current) onDone?.();
            };
            player.src = url;
            return player.play().catch(() => {
              throw { code: 'audio' };
            });
          })
          .catch((error: unknown) => {
            if (turn !== fishTurn.current) return;
            const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : undefined;
            setNotice(fishErrorNotice(errorCode(error), message));
            fallback(text, onDone);
          });
      },
      stop() {
        fishTurn.current++;
        audioRef.current?.pause();
        baseSpeaker?.stop();
      },
      unlock() {
        baseSpeaker?.unlock();
        // Sur iPhone, un son ne peut partir qu'après un toucher : on « réveille »
        // le lecteur pendant le toucher pour pouvoir jouer la réponse ensuite.
        if (beaufRef.current) {
          const player = audio();
          if (!player.src) player.play().catch(() => {});
        }
      },
    };
  }, [mcp, baseSpeaker]);
  // Micro de claude.ai si offert, sinon la reconnaissance vocale du téléphone.
  const phoneListener = useMemo(() => (dictation ? null : deviceListener()), [dictation]);
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [refused, setRefused] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [cards, setCards] = useState<ProposalCard[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [micRefused, setMicRefused] = useState(false);
  const [beauf, setBeauf] = useState(() => {
    try {
      return localStorage.getItem(BEAUF_KEY) === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    beaufRef.current = beauf;
  }, [beauf]);
  const [speakAnswers, setSpeakAnswers] = useState(() => {
    try {
      return localStorage.getItem(SPEAK_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Toujours les dernières données pour les outils appelés pendant une réponse.
  const ctxRef = useRef<AssistantContext>({ data, draft: draftStore.draft, today: todayLocal(), now: Date.now() });
  useEffect(() => {
    ctxRef.current = { data, draft: draftStore.draft, today: todayLocal(), now: Date.now() };
  }, [data, draftStore.draft]);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const sendRef = useRef<(text: string, viaVoice?: boolean) => void>(() => {});
  const openRef = useRef(false);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  const heardRef = useRef('');
  const answerIndexRef = useRef(0);
  const newCardsRef = useRef<AssistantProposal[]>([]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, cards]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Dictée : les phrases reconnues s'ajoutent au champ ; à l'arrêt, on envoie.
  useEffect(() => {
    if (!dictation) return;
    dictation.onPartial(({ text }) => setInput(`${heardRef.current}${heardRef.current ? ' ' : ''}${text}`));
    dictation.onFinal(({ text }) => {
      heardRef.current = `${heardRef.current}${heardRef.current ? ' ' : ''}${text}`.trim();
      setInput(heardRef.current);
    });
    dictation.onState(({ state }) => {
      const isListening = state === 'listening';
      setListening(isListening);
      if (!isListening && heardRef.current) {
        const heard = heardRef.current;
        heardRef.current = '';
        sendRef.current(heard, true);
      }
    });
  }, [dictation]);

  if (!sample || refused) return null;

  const pending = cards.filter((c) => c.status === 'pending');

  function addProposal(result: AssistantProposal | { erreur: string }) {
    if ('erreur' in result) return result;
    newCardsRef.current.push(result);
    setCards((prev) => [...prev, { proposal: result, status: 'pending', afterMessage: answerIndexRef.current }]);
    return { proposition: result.label, statut: "affichée, en attente de confirmation par l'utilisateur" };
  }

  const tools: SampleTool[] = [
    {
      name: 'etat_actuel',
      description:
        "Date du jour, programme actif (jours et exercices prévus, supersets compris), prochaine séance suggérée et par quoi la commencer, séance en cours (à faire maintenant, sets faits, repos restant) et 3 dernières séances.",
      execute: () => overview({ ...ctxRef.current, now: Date.now() }),
    },
    {
      name: 'historique_exercice',
      description: "Dernières performances, records par nombre de répétitions et meilleur 1RM estimé d'un exercice.",
      inputSchema: {
        type: 'object',
        properties: { exercice: { type: 'string', description: "Nom de l'exercice, tel que dit par l'utilisateur" } },
        required: ['exercice'],
      },
      execute: (args) => exerciseReport(ctxRef.current, String(args.exercice ?? '')),
    },
    {
      name: 'proposer_serie',
      description:
        "Propose d'enregistrer un set réalisé dans la séance en cours (créée si besoin). L'utilisateur confirme d'un toucher.",
      inputSchema: {
        type: 'object',
        properties: {
          exercice: { type: 'string' },
          repetitions: { type: 'integer', minimum: 1 },
          poids_kg: { type: 'number', minimum: 0, description: '0 pour un exercice au poids du corps' },
        },
        required: ['exercice', 'repetitions', 'poids_kg'],
      },
      execute: (args) =>
        addProposal(
          proposeLogSet(ctxRef.current, {
            exercice: String(args.exercice ?? ''),
            repetitions: Number(args.repetitions),
            poids_kg: Number(args.poids_kg),
          }),
        ),
    },
    {
      name: 'proposer_valider_serie',
      description:
        'Propose de cocher le set en cours avec les valeurs déjà affichées (pré-remplies ou saisies). L’utilisateur confirme.',
      execute: () => addProposal(proposeCompleteCurrentSet(ctxRef.current)),
    },
    {
      name: 'proposer_demarrer_seance',
      description: 'Propose de démarrer la prochaine séance suggérée du programme actif. L’utilisateur confirme.',
      execute: () => addProposal(proposeStartSession(ctxRef.current)),
    },
  ];

  /** `viaVoice` : la phrase a été dictée ; on réécoute alors la réponse à une proposition. */
  async function send(raw: string, viaVoice = false) {
    const text = raw.trim();
    if (!text || busy || !sample) return;
    setInput('');
    setNotice(null);
    speaker?.stop();

    // « oui » / « non » à une proposition en attente : réglé ici, sans attendre l'assistant.
    const reply = pending.length > 0 ? interpretReply(text) : null;
    if (reply?.complete) {
      const done = reply.decision === 'confirm' ? pending.map((card) => confirm(card)) : pending.map((card) => ignore(card));
      const feedback =
        reply.decision === 'confirm'
          ? `${done.length === 1 ? `C'est fait : ${done[0]}.` : `C'est fait : ${done.length} enregistrements.`}${
              beauf ? ` ${pick(BEAUF_DONE)}` : ''
            }`
          : beauf
            ? pick(BEAUF_IGNORED)
            : done.length === 1
              ? 'Ignoré.'
              : `${done.length} propositions ignorées.`;
      setMessages((prev) => [...prev, { role: 'user', text }, { role: 'assistant', text: feedback }]);
      if (speakAnswers) speaker?.speak(spokenText(feedback));
      return;
    }
    if (reply) pending.forEach((card) => ignore(card));
    const history = [...messages, { role: 'user' as const, text }].slice(-12);
    answerIndexRef.current = messages.length + 1;
    setMessages((prev) => [...prev, { role: 'user', text }, { role: 'assistant', text: '…' }]);
    setBusy(true);
    newCardsRef.current = [];
    const controller = new AbortController();
    abortRef.current = controller;
    // L'échange doit commencer par l'utilisateur ; les consignes vont avec son premier message.
    while (history.length > 0 && history[0].role !== 'user') history.shift();
    const conversation = history.map((m, i) => ({
      role: m.role,
      content: i === 0 ? `${instructions(todayLocal(), beauf)}\n\nMessage de l'utilisateur : ${m.text}` : m.text,
    }));
    const setAnswer = (answer: string) =>
      setMessages((prev) => [...prev.slice(0, -1), { role: 'assistant', text: answer }]);
    try {
      const result = await sample(conversation, {
        tools,
        signal: controller.signal,
        cache: false,
        modelTier: 'default',
        onText: ({ text: partial }) => setAnswer(partial),
      });
      const answer = result.text.trim() || "C'est noté.";
      setAnswer(answer);
      const asked = newCardsRef.current;
      // Demande dictée qui appelle un oui/non : le micro se rouvre tout seul
      // (après la lecture de la réponse), pour répondre sans toucher l'écran.
      const listenBack =
        viaVoice && asked.length > 0
          ? () => {
              if (openRef.current) startListening(true);
            }
          : undefined;
      if (speakAnswers && speaker) {
        const question = asked.length > 0 ? ` ${asked.map((p) => p.label).join('. ')}. ${beauf ? 'ALORS, OUI OU NON, BORDEL ?!' : 'Oui ou non ?'}` : '';
        speaker.speak(spokenText(`${answer}${question}`), listenBack);
      } else {
        listenBack?.();
      }
    } catch (error) {
      if (controller.signal.aborted) {
        setMessages((prev) => prev.slice(0, -1));
        return;
      }
      const code = errorCode(error);
      setMessages((prev) => prev.slice(0, -1));
      if (code === 'not_granted') {
        setRefused(true);
        return;
      }
      setNotice(
        code === 'rate_limited'
          ? 'Trop de demandes : réessaie dans un instant.'
          : "L'assistant ne répond pas pour le moment. L'application fonctionne normalement sans lui.",
      );
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }
  sendRef.current = send;

  /** Applique la proposition ; renvoie son libellé. */
  function confirm(card: ProposalCard) {
    primeRestAlarm();
    draftStore.setDraft((draft) => applyProposal(draft, card.proposal, data, Date.now(), loadRestSeconds()));
    setCards((prev) => prev.map((c) => (c.proposal.id === card.proposal.id ? { ...c, status: 'applied' } : c)));
    return card.proposal.label;
  }

  function ignore(card: ProposalCard) {
    setCards((prev) => prev.map((c) => (c.proposal.id === card.proposal.id ? { ...c, status: 'ignored' } : c)));
    return card.proposal.label;
  }

  function toggleMic() {
    if (speakAnswers) speaker?.unlock();
    if (listening) {
      if (dictation) dictation.stop().catch(() => {});
      else phoneListener?.stop();
      return;
    }
    startListening(false);
  }

  /**
   * Ouvre le micro, normalement depuis un toucher (exigé par certains
   * navigateurs). `auto` : rouvert seul pour un oui/non ; si le navigateur le
   * refuse sans toucher, on n'insiste pas et le bouton micro reste là.
   */
  function startListening(auto: boolean) {
    if (!dictation) {
      if (!phoneListener) return;
      speaker?.stop();
      setListening(true);
      phoneListener.start({
        onText: (heard) => setInput(heard),
        onRefused: () => {
          if (auto) return;
          setMicRefused(true);
          setNotice('Le micro n’est pas autorisé ici : utilise le micro du clavier du téléphone.');
        },
        onEnd: (heard) => {
          setListening(false);
          if (heard) sendRef.current(heard, true);
        },
      });
      return;
    }
    speaker?.stop();
    heardRef.current = '';
    dictation.start().catch((error: unknown) => {
      if (!auto && errorCode(error) === 'not_granted') setMicRefused(true);
      setListening(false);
    });
  }

  function toggleSpeak() {
    if (!speaker) {
      // Ni la voix de Claude ni celle du téléphone ne sont offertes ici :
      // on le dit plutôt que de cacher le bouton.
      setNotice('La lecture à voix haute n’est pas disponible ici : ni la voix de Claude ni celle du téléphone ne sont accessibles. Les réponses restent affichées.');
      return;
    }
    const next = !speakAnswers;
    setSpeakAnswers(next);
    if (next) speaker?.unlock();
    else speaker?.stop();
    try {
      localStorage.setItem(SPEAK_KEY, next ? '1' : '0');
    } catch {
      // Réglage non retenu.
    }
  }

  function toggleBeauf() {
    const next = !beauf;
    setBeauf(next);
    try {
      localStorage.setItem(BEAUF_KEY, next ? '1' : '0');
    } catch {
      // Réglage non retenu.
    }
  }

  function close() {
    abortRef.current?.abort();
    if (listening) {
      if (dictation) dictation.stop().catch(() => {});
      else phoneListener?.stop();
    }
    speaker?.stop();
    setOpen(false);
  }

  const hasApplied = cards.some((c) => c.status === 'applied');

  return (
    <>
      <button
        type="button"
        aria-label="Assistant"
        onClick={() => setOpen(true)}
        className="h-9 w-9 rounded-full flex items-center justify-center text-ember-600 active:bg-ember-50"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
          <path d="M8.5 12h.01M12 12h.01M15.5 12h.01" />
        </svg>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/30 flex items-end" onClick={close}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Assistant"
            className="w-full max-w-xl mx-auto bg-white rounded-t-2xl shadow-xl flex flex-col max-h-[85svh]"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 px-4 h-12 border-b border-ash-200 shrink-0">
              <h2 className="flex-1 font-semibold">Assistant</h2>
              <button
                type="button"
                aria-label="Coach beauf"
                aria-pressed={beauf}
                onClick={toggleBeauf}
                className={`h-9 w-9 rounded-full text-lg ${beauf ? 'bg-ember-100' : 'grayscale opacity-60'}`}
              >
                🤬
              </button>
              <button
                type="button"
                aria-pressed={!!speaker && speakAnswers}
                onClick={toggleSpeak}
                className={`h-9 px-2.5 rounded-full text-xs font-semibold ${speaker && speakAnswers ? 'bg-ember-100 text-ember-700' : 'text-ash-500'}`}
              >
                {speaker && speakAnswers ? '🔊 Lecture activée' : '🔈 Lire à voix haute'}
              </button>
              <button type="button" aria-label="Fermer l'assistant" onClick={close} className="h-9 w-9 rounded-full text-ash-600 active:bg-ash-100">
                ✕
              </button>
            </div>

            <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-2 min-h-32">
              {messages.length === 0 && (
                <div className="space-y-2">
                  <p className="text-sm text-ash-600">
                    Pose une question ou dicte un set (« squat, 100 kilos, 8 reps »). Rien n'est enregistré sans
                    ta confirmation.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          if (speakAnswers) speaker?.unlock();
                          void send(s);
                        }}
                        className="min-h-9 px-3 rounded-full border border-ember-300 text-sm text-ember-700 active:bg-ember-50"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {messages.map((m, i) => (
                <div key={i} className="space-y-2">
                  <p
                    className={`text-sm whitespace-pre-wrap rounded-2xl px-3 py-2 max-w-[85%] w-fit ${
                      m.role === 'user' ? 'ml-auto bg-ember-600 text-ash-100' : 'bg-ash-100 text-ash-800'
                    }`}
                  >
                    {m.text}
                  </p>
                  {cards
                    .filter((card) => card.afterMessage === i)
                    .map((card) => (
                      <div
                        key={card.proposal.id}
                        className={`rounded-xl border p-2.5 space-y-2 ${
                          card.status === 'pending' ? 'border-ember-300 bg-ember-50' : 'border-ash-200 bg-white'
                        }`}
                      >
                        <p className="text-sm font-medium">{card.proposal.label}</p>
                        {card.status === 'pending' ? (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => confirm(card)}
                              className="h-11 flex-1 rounded-lg bg-ember-600 text-ash-100 font-semibold"
                            >
                              {card.proposal.kind === 'start_session' ? 'Démarrer' : 'Enregistrer'}
                            </button>
                            <button
                              type="button"
                              onClick={() => ignore(card)}
                              className="h-11 flex-1 rounded-lg bg-ash-200 text-ash-800"
                            >
                              Ignorer
                            </button>
                          </div>
                        ) : (
                          <p className={`text-xs ${card.status === 'applied' ? 'text-green-700' : 'text-ash-500'}`}>
                            {card.status === 'applied' ? '✓ Ajouté à la séance en cours' : 'Ignoré'}
                          </p>
                        )}
                      </div>
                    ))}
                </div>
              ))}
              {notice && (
                <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg p-2">
                  {notice}
                </p>
              )}
            </div>

            {hasApplied && pending.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  close();
                  navigate('/');
                }}
                className="mx-4 mb-2 h-10 rounded-lg border border-ember-300 text-sm font-semibold text-ember-700 shrink-0"
              >
                Voir la séance en cours →
              </button>
            )}

            <form
              className="flex items-center gap-2 px-3 py-2 border-t border-ash-200 shrink-0"
              onSubmit={(e) => {
                e.preventDefault();
                if (speakAnswers) speaker?.unlock();
                void send(input);
              }}
            >
              <input
                aria-label="Message pour l'assistant"
                className="min-w-0 flex-1 h-11 px-3 rounded-full border border-ash-300 text-base"
                placeholder={listening ? 'Je t’écoute…' : pending.length > 0 ? 'Oui, non, ou autre chose…' : 'Écris ou dicte…'}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                enterKeyHint="send"
              />
              {(dictation || phoneListener) && !micRefused && (
                <button
                  type="button"
                  aria-label={listening ? 'Arrêter la dictée' : 'Dicter'}
                  aria-pressed={listening}
                  onClick={toggleMic}
                  className={`h-11 w-11 shrink-0 rounded-full flex items-center justify-center ${
                    listening ? 'bg-red-600 text-white animate-pulse' : 'bg-ash-200 text-ash-800'
                  }`}
                >
                  🎙️
                </button>
              )}
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Envoyer"
                className="h-11 px-4 shrink-0 rounded-full bg-ember-600 text-ash-100 font-semibold disabled:opacity-40"
              >
                {busy ? '…' : 'Envoyer'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
