// Voix de l'assistant : comprendre « oui » / « non » pour les propositions,
// préparer le texte à prononcer, et utiliser la synthèse ou la reconnaissance
// vocale du téléphone quand claude.ai ne fournit pas les siennes.
// Tout est facultatif : si le téléphone ne sait pas faire, on reçoit null.

function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

const CONFIRM = new Set([
  'oui', 'ouais', 'ouai', 'yes', 'ok', 'okay', 'oke', 'daccord', 'dac', 'valide', 'valider', 'validee',
  'enregistre', 'enregistrer', 'enregistrez', 'confirme', 'confirmer', 'go', 'parfait', 'vasy', 'nickel',
  'exact', 'exactement', 'correct', 'bon', 'demarre', 'demarrer', 'lance', 'lancer', 'super', 'top',
]);
const REJECT = new Set([
  'non', 'nan', 'no', 'annule', 'annuler', 'ignore', 'ignorer', 'refuse', 'efface', 'oublie', 'tomber', 'pas', 'stop',
]);
// Mots qui accompagnent un oui/non sans rien ajouter (« oui vas-y merci », « non laisse tomber »).
const FILLER = new Set([
  'cest', 'c', 'est', 'vas', 'y', 'allez', 'merci', 'stp', 'svp', 'sil', 'te', 'plait', 'la', 'le', 'les', 'ca',
  'cette', 'ces', 'serie', 'series', 'seance', 'tout', 'laisse', 'je', 'tu', 'peux', 'bien', 'cela', 'ceci', 'fait',
]);

export type VoiceReply =
  | { decision: 'confirm' | 'reject'; complete: true }
  // « non, c'était 90 kilos » : on écarte la proposition et on transmet la phrase à l'assistant.
  | { decision: 'reject'; complete: false };

/**
 * Réponse à une proposition en attente, dite ou écrite. `null` quand la phrase
 * dit autre chose (elle part alors à l'assistant comme un message normal).
 */
export function interpretReply(text: string): VoiceReply | null {
  const tokens = words(text);
  if (tokens.length === 0 || tokens.length > 8) return null;
  const known = tokens.every((t) => CONFIRM.has(t) || REJECT.has(t) || FILLER.has(t));
  const yes = tokens.some((t) => CONFIRM.has(t));
  const no = tokens.some((t) => REJECT.has(t));
  if (known && yes !== no) return { decision: yes ? 'confirm' : 'reject', complete: true };
  if (REJECT.has(tokens[0]) && tokens[0] !== 'pas') return { decision: 'reject', complete: false };
  return null;
}

/** Texte lisible à voix haute : « 80 kg × 8 » → « 80 kilos, 8 répétitions ». */
export function spokenText(text: string): string {
  return unshout(text)
    .replace(/(\d+(?:[.,]\d+)?)\s*kg\s*×\s*(\d+)/g, (_, kg: string, reps: string) => `${kg.replace('.', ',')} kilos, ${reps} répétitions`)
    .replace(/(\d+)\.(\d+)/g, '$1,$2')
    .replace(/\bkg\b/g, 'kilos')
    .replace(/\s+—\s+/g, ', ')
    .replace(/[★↘↗→←✓«»]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Cris du coach (« RAAAAH ! ÇA POUSSE ! ») rendus prononçables : les voix
 * épellent les mots en capitales et lisent mal les lettres répétées. Les
 * sigles sans voyelle (« RDL ») restent en capitales, pour être épelés.
 */
export function unshout(text: string): string {
  return text
    .replace(/(^|[^\p{L}\p{N}])(\p{Lu}{2,})(?=$|[^\p{L}\p{N}])/gu, (_, before: string, w: string) =>
      before + (/[AEIOUYÀ-ÆÈ-ÏÒ-ÖÙ-Ü]/.test(w) ? w.toLowerCase() : w),
    )
    .replace(/(\p{L})\1{2,}/gu, '$1');
}

export interface Speaker {
  /** `onDone` : appelé une fois la phrase entièrement dite (pas si elle est arrêtée). */
  speak(text: string, onDone?: () => void): void;
  stop(): void;
  /** À appeler pendant un toucher : sur iPhone, la voix n'est permise qu'après. */
  unlock(): void;
}

// Voix françaises d'homme connues (iPhone, Android, Windows, Mac) : « Thomas »,
// « Daniel », « Henri », les voix Google « frd »…
const MALE_VOICE = /\b(thomas|daniel|jacques|nicolas|henri|paul|r[ée]my|antoine|mathieu|gilles|f[ée]lix|claude|jean|male|homme)\b|-frd-|-fre-/i;

/** Voix d'homme française si le téléphone en a une, sinon la première voix française. */
export function pickVoice(voices: { lang?: string; name: string }[], male: boolean) {
  const fr = voices.filter((v) => v.lang?.toLowerCase().replace('_', '-').startsWith('fr'));
  return (male ? fr.find((v) => MALE_VOICE.test(v.name)) : undefined) ?? fr[0];
}

/**
 * Synthèse vocale du téléphone, en français. `loud()` : coach beauf, une voix
 * d'homme grave et rapide.
 */
export function deviceSpeaker(loud: () => boolean = () => false): Speaker | null {
  if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
    return null;
  }
  const synth = window.speechSynthesis;
  const utterance = (text: string) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'fr-FR';
    const beauf = loud();
    if (beauf) {
      u.rate = 1.35;
      u.pitch = 0.5;
      u.volume = 1;
    }
    const voice = pickVoice(synth.getVoices(), beauf);
    if (voice) u.voice = voice as SpeechSynthesisVoice;
    return u;
  };
  return {
    speak(text, onDone) {
      try {
        synth.cancel();
        const u = utterance(text);
        if (onDone) u.onend = () => onDone();
        synth.speak(u);
      } catch {
        // Pas de voix : la réponse reste affichée.
      }
    },
    stop() {
      try {
        synth.cancel();
      } catch {
        // Rien à arrêter.
      }
    },
    unlock() {
      try {
        const u = utterance(' ');
        u.volume = 0;
        synth.speak(u);
      } catch {
        // Sans effet.
      }
    },
  };
}

interface BrowserRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export interface Listener {
  /** À appeler directement depuis le toucher. */
  start(handlers: {
    onText: (text: string) => void;
    onEnd: (finalText: string) => void;
    onRefused: () => void;
  }): void;
  stop(): void;
}

/** Reconnaissance vocale du téléphone (si le navigateur la fournit et l'autorise ici). */
export function deviceListener(): Listener | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  const Ctor = (w.SpeechRecognition ?? w.webkitSpeechRecognition) as (new () => BrowserRecognition) | undefined;
  if (typeof Ctor !== 'function') return null;
  let current: BrowserRecognition | null = null;
  return {
    start({ onText, onEnd, onRefused }) {
      current?.abort();
      let heard = '';
      let refused = false;
      try {
        const rec = new Ctor();
        current = rec;
        rec.lang = 'fr-FR';
        rec.interimResults = true;
        rec.continuous = false;
        rec.onresult = (e) => {
          let finalText = '';
          let partial = '';
          for (let i = 0; i < e.results.length; i++) {
            const r = e.results[i];
            if (r.isFinal) finalText += r[0].transcript;
            else partial += r[0].transcript;
          }
          heard = `${finalText}${partial}`.trim();
          onText(heard);
        };
        rec.onerror = (e) => {
          if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
            refused = true;
            onRefused();
          }
        };
        rec.onend = () => {
          if (current === rec) current = null;
          onEnd(refused ? '' : heard);
        };
        rec.start();
      } catch {
        current = null;
        onRefused();
      }
    },
    stop() {
      current?.stop();
    },
  };
}
