// POST /api/chat : un tour de conversation avec Claude, côté serveur (la clé
// ANTHROPIC_API_KEY ne quitte jamais le serveur). Le navigateur envoie
// l'échange et la liste de ses outils ; quand Claude appelle un outil, le
// navigateur l'exécute sur ses données et renvoie le résultat au tour suivant.
import Anthropic from '@anthropic-ai/sdk';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_BODY_BYTES = 300_000;
const MAX_MESSAGES = 60;
const MAX_TOOLS = 20;

function fail(status: number, code: string, error: string) {
  return Response.json({ code, error }, { status });
}

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return fail(500, 'not_configured', 'ANTHROPIC_API_KEY manquant.');
  const client = new Anthropic(); // lit ANTHROPIC_API_KEY
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return fail(413, 'bad_request', 'Requête trop longue.');

  let body: { messages?: unknown; tools?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, 'bad_request', 'JSON invalide.');
  }
  const { messages, tools = [] } = body;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return fail(400, 'bad_request', 'Messages manquants ou trop nombreux.');
  }
  if (!Array.isArray(tools) || tools.length > MAX_TOOLS) {
    return fail(400, 'bad_request', 'Outils invalides.');
  }

  try {
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      // Réponses courtes de salle de sport : peu de réflexion suffit.
      output_config: { effort: 'low' },
      // Si Claude refuse une demande, l'API la relance sur un modèle de repli.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: messages as Anthropic.Beta.BetaMessageParam[],
      tools: tools as Anthropic.Beta.BetaTool[],
    });
    return Response.json({ content: response.content, stop_reason: response.stop_reason });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return fail(429, 'rate_limited', 'Trop de demandes.');
    if (error instanceof Anthropic.AuthenticationError) return fail(500, 'not_configured', 'ANTHROPIC_API_KEY invalide.');
    if (error instanceof Anthropic.BadRequestError) return fail(400, 'bad_request', error.message);
    if (error instanceof Anthropic.APIError) return fail(502, 'upstream_error', error.message);
    return fail(500, 'upstream_error', 'Erreur inattendue.');
  }
}
