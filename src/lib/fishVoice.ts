// Voix du coach beauf par Fish Audio, via le connecteur claude.ai de
// l'utilisateur. Facultatif : sans connecteur, ou en cas d'échec, l'assistant
// garde sa voix habituelle.

/** Nom du connecteur dans claude.ai, tel que déclaré pour la page. */
export const FISH_SERVER = 'Fish MCP';
export const FISH_TOOL = 'text_to_speech';
/** Voix publique « CoD: WAW German Voice 0 » : soldat de jeu vidéo, énervé et rapide. */
export const FISH_VOICE = '7281251dd3e94e84a50d1db7ee355740';
/** Limite par lecture de l'offre gratuite de Fish Audio (en octets UTF-8). */
const MAX_BYTES = 480;
const DIRECTION = '[angry] [shouting] [german accent] ';

const bytes = (text: string) => new TextEncoder().encode(text).length;

/**
 * Texte envoyé à Fish Audio : la consigne de ton, puis la réplique, coupée
 * à la dernière phrase entière qui tient dans la limite (1 crédit par octet).
 */
export function fishText(text: string): string {
  const room = MAX_BYTES - bytes(DIRECTION);
  let body = text.trim();
  if (bytes(body) > room) {
    const sentences = body.match(/[^.!?]+[.!?]*\s*/g) ?? [body];
    let kept = '';
    for (const s of sentences) {
      if (bytes(kept + s) > room) break;
      kept += s;
    }
    body = kept.trim();
    // Une seule phrase trop longue : on la coupe au caractère près.
    if (!body) {
      for (const ch of text.trim()) {
        if (bytes(body + ch) > room) break;
        body += ch;
      }
    }
  }
  return `${DIRECTION}${body}`;
}

/** Adresse du fichier audio dans la réponse du connecteur, quelle que soit sa forme. */
export function findAudioUrl(value: unknown, depth = 0): string | null {
  if (depth > 5 || value == null) return null;
  if (typeof value === 'string') {
    if (/^https:\/\/\S+\.(mp3|wav|ogg|opus|m4a)(\?\S*)?$/i.test(value.trim())) return value.trim();
    const inText = value.match(/https:\/\/[^\s"')\]]+\.(mp3|wav|ogg|opus|m4a)(\?[^\s"')\]]*)?/i);
    if (inText) return inText[0];
    try {
      return findAudioUrl(JSON.parse(value), depth + 1);
    } catch {
      return null;
    }
  }
  if (Array.isArray(value)) {
    for (const v of value) {
      const found = findAudioUrl(v, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    // Les champs qui nomment l'audio d'abord, puis tout le reste.
    const keys = Object.keys(obj).sort((a, b) => Number(/audio|url/i.test(b)) - Number(/audio|url/i.test(a)));
    for (const k of keys) {
      const found = findAudioUrl(obj[k], depth + 1);
      if (found) return found;
    }
  }
  return null;
}

/** Message à afficher quand Fish Audio n'a pas pu parler. */
export function fishErrorNotice(code: string | undefined, message?: string): string {
  const fallback = ' Voix habituelle utilisée.';
  switch (code) {
    case 'server_not_connected':
    case 'server_not_found':
      return `Connecteur Fish Audio introuvable : ajoute-le dans claude.ai, Réglages → Connecteurs.${fallback}`;
    case 'needs_reauth':
      return `Reconnecte Fish Audio dans claude.ai, Réglages → Connecteurs.${fallback}`;
    case 'not_in_manifest':
    case 'approval_required':
    case 'blocked_by_policy':
      return `Fish Audio n'est pas autorisé pour cette page.${fallback}`;
    case 'audio':
      return `Le son de Fish Audio n'a pas pu être joué ici.${fallback}`;
    case 'tool_error':
      return `Fish Audio a refusé la lecture${message ? ` (${message.slice(0, 120)})` : ''} : crédits épuisés ?${fallback}`;
    default:
      return `Fish Audio ne répond pas (${code ?? 'erreur inconnue'}).${fallback}`;
  }
}
