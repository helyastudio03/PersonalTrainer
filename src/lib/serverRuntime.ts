// Version déployée (Next.js / Vercel) : hors de claude.ai, l'assistant passe
// par le serveur de l'application. Les clés restent côté serveur :
//  - /api/chat : la réponse de Claude (les outils, eux, tournent ici, dans le
//    navigateur, sur les données du téléphone) ;
//  - /api/tts : la voix Fish Audio, renvoyée en MP3 et jouée avec new Audio().
// La dictée reste celle du navigateur (voice.ts).

import type { Capabilities, SampleApi, SampleInput, SampleOptions, TtsApi } from './claudeRuntime';

type Block = { type: string; [key: string]: unknown };
type Turn = { role: 'user' | 'assistant'; content: string | Block[] };

const MAX_TOOL_ROUNDS = 8;

/** Erreur au format de claude.ai : `{ code, message }`. */
function failure(code: string, message: string) {
  return { code, message };
}

async function postJson(url: string, body: unknown, signal?: AbortSignal) {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw failure('offline', 'Serveur injoignable.');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw failure(typeof data.code === 'string' ? data.code : res.status === 429 ? 'rate_limited' : 'upstream_error', String(data.error ?? res.statusText));
  }
  return data;
}

/** Même contrat que le `sample` de claude.ai, appuyé sur /api/chat. */
export const serverSample: SampleApi = async (input: SampleInput, opts: SampleOptions = {}) => {
  const messages: Turn[] =
    typeof input === 'string' ? [{ role: 'user', content: input }] : input.map((m) => ({ role: m.role, content: m.content }));
  const tools = (opts.tools ?? []).map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.inputSchema ?? { type: 'object', properties: {} },
  }));
  let text = '';
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const data = await postJson('/api/chat', { messages, tools }, opts.signal);
    const content = (data.content ?? []) as Block[];
    // La réponse complète repart telle quelle au tour suivant (blocs de réflexion compris).
    messages.push({ role: 'assistant', content });
    const said = content
      .filter((b) => b.type === 'text')
      .map((b) => String(b.text ?? ''))
      .join('')
      .trim();
    if (said) {
      text = said;
      opts.onText?.({ text, delta: said });
    }
    const calls = content.filter((b) => b.type === 'tool_use');
    if (data.stop_reason !== 'tool_use' || calls.length === 0) {
      if (data.stop_reason === 'refusal') throw failure('refused', 'Demande refusée.');
      return { text, truncated: data.stop_reason === 'max_tokens' };
    }
    // Tous les résultats d'outils repartent ensemble, dans un seul message.
    const results: Block[] = [];
    for (const call of calls) {
      const tool = opts.tools?.find((t) => t.name === call.name);
      try {
        if (!tool) throw new Error(`Outil inconnu : ${String(call.name)}`);
        const result = await tool.execute((call.input ?? {}) as Record<string, unknown>);
        results.push({ type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(result ?? null) });
      } catch (error) {
        results.push({ type: 'tool_result', tool_use_id: call.id, content: String(error), is_error: true });
      }
    }
    messages.push({ role: 'user', content: results });
  }
  return { text, truncated: true };
};

// Un seul lecteur audio, « réveillé » pendant un toucher : sur iPhone, un son
// ne peut partir qu'après une action de l'utilisateur.
let player: HTMLAudioElement | null = null;
const getPlayer = () => (player ??= new Audio());
// Un échantillon de silence (WAV) pour le réveil.
const SILENCE =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

let current: { controller: AbortController; reject: (e: unknown) => void } | null = null;

/** Même contrat que le `tts` de claude.ai : se résout une fois la réponse entièrement dite. */
export const serverTts: TtsApi = {
  speak(text) {
    serverTts.stop();
    const controller = new AbortController();
    return new Promise<void>((resolve, reject) => {
      current = { controller, reject };
      fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      })
        .then(async (res) => {
          if (!res.ok) {
            const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
            throw failure(typeof data.code === 'string' ? data.code : 'upstream_error', String(data.error ?? res.statusText));
          }
          return res.blob();
        })
        .then((blob) => {
          if (controller.signal.aborted) return;
          const url = URL.createObjectURL(blob);
          const audio = getPlayer();
          const done = () => URL.revokeObjectURL(url);
          audio.onended = () => {
            done();
            if (current?.controller === controller) current = null;
            resolve();
          };
          audio.onerror = () => {
            done();
            reject(failure('audio', 'Lecture impossible.'));
          };
          audio.src = url;
          return audio.play().catch(() => {
            done();
            throw failure('audio', 'Lecture bloquée par le navigateur.');
          });
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) reject(error);
        });
    });
  },
  stop() {
    if (current) {
      current.controller.abort();
      current.reject(failure('stopped', 'Lecture arrêtée.'));
      current = null;
    }
    if (player) player.pause();
  },
  unlock() {
    const audio = getPlayer();
    if (audio.src && !audio.paused) return;
    audio.src = SILENCE;
    audio.play().catch(() => {});
  },
};

export const serverCapabilities: Partial<Capabilities> = { sample: serverSample, tts: serverTts };
