// POST /api/tts : lit un texte avec la voix Fish Audio et renvoie le MP3 en
// flux. FISH_API_KEY ne quitte jamais le serveur.
export const runtime = 'nodejs';
export const maxDuration = 60;

const FISH_TTS_URL = 'https://api.fish.audio/v1/tts';
// Limite par lecture de l'offre gratuite de Fish Audio (octets UTF-8).
const MAX_TEXT_BYTES = 500;

function fail(status: number, code: string, error: string) {
  return Response.json({ code, error }, { status });
}

/** Coupe le texte à la dernière phrase entière qui tient dans la limite. */
function fitText(text: string): string {
  const bytes = (t: string) => Buffer.byteLength(t, 'utf8');
  if (bytes(text) <= MAX_TEXT_BYTES) return text;
  let kept = '';
  for (const sentence of text.match(/[^.!?]+[.!?]*\s*/g) ?? []) {
    if (bytes(kept + sentence) > MAX_TEXT_BYTES) break;
    kept += sentence;
  }
  if (kept.trim()) return kept.trim();
  let cut = '';
  for (const ch of text) {
    if (bytes(cut + ch) > MAX_TEXT_BYTES) break;
    cut += ch;
  }
  return cut;
}

export async function POST(request: Request) {
  const apiKey = process.env.FISH_API_KEY;
  const voiceId = process.env.FISH_VOICE_ID;
  if (!apiKey || !voiceId) return fail(500, 'not_configured', 'FISH_API_KEY ou FISH_VOICE_ID manquant.');

  let text: unknown;
  try {
    ({ text } = (await request.json()) as { text?: unknown });
  } catch {
    return fail(400, 'bad_request', 'JSON invalide.');
  }
  if (typeof text !== 'string' || !text.trim()) return fail(400, 'bad_request', 'Texte manquant.');

  const prefix = process.env.FISH_TEXT_PREFIX ? `${process.env.FISH_TEXT_PREFIX} ` : '';
  const fish = await fetch(FISH_TTS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      model: process.env.FISH_MODEL || 's2.1-pro',
    },
    body: JSON.stringify({
      text: fitText(prefix + text.trim()),
      reference_id: voiceId,
      format: 'mp3',
    }),
  }).catch(() => null);

  if (!fish) return fail(502, 'upstream_error', 'Fish Audio injoignable.');
  if (!fish.ok || !fish.body) {
    const detail = await fish.text().catch(() => '');
    const code = fish.status === 429 ? 'rate_limited' : fish.status === 402 ? 'no_credits' : 'upstream_error';
    return fail(fish.status === 429 ? 429 : 502, code, `Fish Audio ${fish.status} ${detail.slice(0, 200)}`);
  }

  // Le MP3 passe au navigateur au fur et à mesure qu'il arrive.
  return new Response(fish.body, {
    headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' },
  });
}
