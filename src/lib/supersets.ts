import { v4 as uuid } from 'uuid';

// Supersets : des exercices voisins qui partagent le même `supersetId` se font
// en alternance (une série de chacun, puis repos). Un superset est toujours
// un bloc d'exercices consécutifs du même jour ; un exercice seul n'en a pas.

interface Linkable {
  id: string;
  supersetId?: string;
}

interface DayLinkable extends Linkable {
  dayId: string;
}

/** Découpe une liste en blocs : un bloc par superset, un bloc par exercice seul. */
export function supersetBlocks<T extends Linkable>(items: T[]): T[][] {
  const blocks: T[][] = [];
  for (const item of items) {
    const last = blocks[blocks.length - 1];
    if (last && item.supersetId && last[0].supersetId === item.supersetId) last.push(item);
    else blocks.push([item]);
  }
  return blocks;
}

/** Retire les supersets d'un seul exercice et sépare ceux qui ne sont plus d'un seul tenant. */
export function normalizeSupersets<T extends Linkable>(items: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const block of supersetBlocks(items)) {
    const id = block[0].supersetId;
    if (!id || block.length === 1) {
      for (const item of block) {
        if (item.supersetId === undefined) result.push(item);
        else {
          const { supersetId: _removed, ...rest } = item;
          result.push(rest as T);
        }
      }
      continue;
    }
    const finalId = seen.has(id) ? uuid() : id;
    seen.add(finalId);
    for (const item of block) result.push(item.supersetId === finalId ? item : { ...item, supersetId: finalId });
  }
  return result;
}

/** Normalise jour par jour (les exercices d'un programme sont mêlés dans une seule liste). */
export function normalizeProgramSupersets<T extends DayLinkable>(targets: T[]): T[] {
  const dayIds = [...new Set(targets.map((t) => t.dayId))];
  const normalized = new Map<string, T>();
  for (const dayId of dayIds) {
    for (const t of normalizeSupersets(targets.filter((x) => x.dayId === dayId))) normalized.set(t.id, t);
  }
  return targets.map((t) => normalized.get(t.id) ?? t);
}

function dayList<T extends DayLinkable>(targets: T[], id: string): T[] {
  const item = targets.find((t) => t.id === id);
  return item ? targets.filter((t) => t.dayId === item.dayId) : [];
}

/** Exercice suivant du même jour, s'il y en a un. */
function nextInDay<T extends DayLinkable>(targets: T[], id: string): T | undefined {
  const day = dayList(targets, id);
  return day[day.findIndex((t) => t.id === id) + 1];
}

export function isLinkedWithNext<T extends DayLinkable>(targets: T[], id: string): boolean {
  const item = targets.find((t) => t.id === id);
  const next = nextInDay(targets, id);
  return !!item?.supersetId && item.supersetId === next?.supersetId;
}

/** Lie un exercice au suivant du même jour (les supersets voisins fusionnent). */
export function linkWithNext<T extends DayLinkable>(targets: T[], id: string): T[] {
  const item = targets.find((t) => t.id === id);
  const next = nextInDay(targets, id);
  if (!item || !next) return targets;
  const groupId = item.supersetId ?? next.supersetId ?? uuid();
  const merged = new Set([item.supersetId, next.supersetId].filter(Boolean));
  const ids = new Set([item.id, next.id]);
  return targets.map((t) =>
    t.dayId === item.dayId && (ids.has(t.id) || (t.supersetId && merged.has(t.supersetId)))
      ? { ...t, supersetId: groupId }
      : t,
  );
}

/** Sépare un exercice du suivant : le superset est coupé en deux à cet endroit. */
export function unlinkFromNext<T extends DayLinkable>(targets: T[], id: string): T[] {
  if (!isLinkedWithNext(targets, id)) return targets;
  const day = dayList(targets, id);
  const block = supersetBlocks(day).find((b) => b.some((t) => t.id === id))!;
  const cut = block.findIndex((t) => t.id === id) + 1;
  const after = new Set(block.slice(cut).map((t) => t.id));
  const newId = uuid();
  return normalizeProgramSupersets(targets.map((t) => (after.has(t.id) ? { ...t, supersetId: newId } : t)));
}

/**
 * Déplace l'exercice `id` — avec tout son superset — à la place de `overId`
 * (même jour). Un superset traversé n'est jamais coupé : on passe par-dessus.
 */
export function moveBlock<T extends DayLinkable>(targets: T[], id: string, overId: string): T[] {
  const item = targets.find((t) => t.id === id);
  const over = targets.find((t) => t.id === overId);
  if (!item || !over || item.dayId !== over.dayId) return targets;
  const blocks = supersetBlocks(targets.filter((t) => t.dayId === item.dayId));
  const from = blocks.findIndex((b) => b.some((t) => t.id === id));
  const to = blocks.findIndex((b) => b.some((t) => t.id === overId));
  if (from === to) return targets;
  const reordered = [...blocks];
  const [moved] = reordered.splice(from, 1);
  reordered.splice(to, 0, moved);
  const dayOrder = reordered.flat();
  // Les autres jours gardent leur place ; ce jour reprend ses emplacements dans le nouvel ordre.
  let k = 0;
  return targets.map((t) => (t.dayId === item.dayId ? dayOrder[k++] : t));
}

/** Exercice voisin (hors de son propre superset) dans la direction donnée, pour les flèches du clavier. */
export function neighbourBlockId<T extends DayLinkable>(targets: T[], id: string, delta: -1 | 1): string | undefined {
  const item = targets.find((t) => t.id === id);
  if (!item) return undefined;
  const blocks = supersetBlocks(targets.filter((t) => t.dayId === item.dayId));
  const index = blocks.findIndex((b) => b.some((t) => t.id === id));
  return blocks[index + delta]?.[0].id;
}

/** Les exercices du superset de `id` (lui compris), ou lui seul. */
export function supersetOf<T extends Linkable>(items: T[], id: string): T[] {
  return supersetBlocks(items).find((b) => b.some((t) => t.id === id)) ?? [];
}
