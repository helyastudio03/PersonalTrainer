import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { MuscleGroup } from '../types';
import { MUSCLE_GROUPS } from '../types';
import { getMuscleGroupColor } from '../lib/muscleColors';

/** Valeur de data-drop-group de la zone « Sans groupe ». */
const NO_GROUP = '__none__';
/** Distance (px) à parcourir avant qu'un appui devienne un glisser (en dessous : simple clic). */
const DRAG_THRESHOLD = 6;

interface DragState {
  name: string;
  startX: number;
  startY: number;
  x: number;
  y: number;
  started: boolean;
  over: string | null;
}

/**
 * Filtre d'exercices rangés par groupe musculaire (Records, Progression).
 * Un clic sur un exercice le sélectionne. Les exercices sans groupe, ou classés
 * à la main, se glissent d'un groupe à l'autre : le choix est mémorisé.
 */
export function ExerciseGroupPicker({
  groupOrder,
  byGroup,
  ungrouped,
  manuallyGrouped,
  isActive,
  onToggleExercise,
  onToggleGroup,
  onAssign,
  chipClassName,
}: {
  groupOrder: MuscleGroup[];
  byGroup: Map<MuscleGroup, string[]>;
  ungrouped: string[];
  manuallyGrouped: Set<string>;
  isActive: (name: string) => boolean;
  onToggleExercise: (name: string) => void;
  onToggleGroup: (mg: MuscleGroup) => void;
  onAssign: (name: string, mg: MuscleGroup | undefined) => void;
  chipClassName: (active: boolean) => string;
}) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const suppressClick = useRef(false);
  const dragging = drag?.started ? drag : null;
  const dragRef = useRef<DragState | null>(null);
  dragRef.current = drag;
  const isPressed = drag !== null;

  useEffect(() => {
    if (!isPressed) return;
    function onMove(e: PointerEvent) {
      setDrag((d) => {
        if (!d) return d;
        const started = d.started || Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > DRAG_THRESHOLD;
        if (!started) return d;
        const zone = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest<HTMLElement>('[data-drop-group]');
        return { ...d, started, x: e.clientX, y: e.clientY, over: zone?.dataset.dropGroup ?? null };
      });
    }
    function onUp() {
      const d = dragRef.current;
      if (d?.started) {
        suppressClick.current = true;
        if (d.over) onAssign(d.name, d.over === NO_GROUP ? undefined : (d.over as MuscleGroup));
      }
      setDrag(null);
    }
    function onCancel() {
      setDrag(null);
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
    // Abonnement le temps de l'appui seulement, pas à chaque mouvement.
  }, [isPressed, onAssign]);

  function startDrag(e: ReactPointerEvent<HTMLButtonElement>, name: string) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDrag({ name, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, started: false, over: null });
  }

  function clickChip(name: string) {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    onToggleExercise(name);
  }

  function zoneClass(key: string, base: string) {
    if (!dragging) return base;
    return `${base} transition-colors ${
      dragging.over === key ? 'bg-ember-50 border-ember-500 ring-2 ring-ember-300' : 'border-ember-300'
    }`;
  }

  function chip(name: string, movable: boolean) {
    const isDragged = dragging?.name === name;
    return (
      <span key={name} className="inline-flex items-center">
        <button
          type="button"
          onClick={() => clickChip(name)}
          onPointerDown={movable ? (e) => startDrag(e, name) : undefined}
          title={movable ? 'Cliquer pour sélectionner, glisser sur un groupe pour le classer' : undefined}
          className={`${chipClassName(isActive(name))} ${
            movable ? 'cursor-grab touch-none select-none border-dashed' : ''
          } ${isDragged ? 'opacity-40' : ''}`}
        >
          {movable && <span aria-hidden className="mr-1 text-ash-400">⠿</span>}
          {name}
        </button>
      </span>
    );
  }

  const shownGroups = groupOrder.filter((mg) => (byGroup.get(mg)?.length ?? 0) > 0);
  const otherGroups = MUSCLE_GROUPS.filter((mg) => !shownGroups.includes(mg));

  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {shownGroups.map((mg) => {
          const names = byGroup.get(mg)!;
          const groupActive = names.every(isActive);
          return (
            <div
              key={mg}
              data-drop-group={mg}
              className={zoneClass(mg, 'border border-ash-200 rounded-lg p-2 space-y-1.5')}
            >
              <button
                type="button"
                onClick={() => onToggleGroup(mg)}
                title="Sélectionner/désélectionner tous les exercices de ce groupe"
                className={`w-full flex items-center gap-1.5 text-left text-xs font-semibold uppercase tracking-wide ${
                  groupActive ? 'text-ember-600' : 'text-ash-600 hover:text-ash-800'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: getMuscleGroupColor(mg) }}
                />
                {mg}
              </button>
              <div className="flex flex-wrap gap-1.5">
                {names.map((name) => chip(name, manuallyGrouped.has(name)))}
              </div>
            </div>
          );
        })}

        {(ungrouped.length > 0 || dragging) && (
          <div
            data-drop-group={NO_GROUP}
            className={zoneClass(NO_GROUP, 'border border-dashed border-ash-300 rounded-lg p-2 space-y-1.5')}
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-ash-500">Sans groupe</p>
            <p className="text-xs text-ash-500">
              {ungrouped.length > 0
                ? 'Glisse ces exercices sur un groupe musculaire pour les classer.'
                : 'Dépose ici pour retirer le groupe choisi.'}
            </p>
            <div className="flex flex-wrap gap-1.5">{ungrouped.map((name) => chip(name, true))}</div>
          </div>
        )}
      </div>

      {dragging && otherGroups.length > 0 && (
        <div className="flex flex-wrap gap-1.5 items-center">
          <span className="text-xs text-ash-500">Autres groupes :</span>
          {otherGroups.map((mg) => (
            <span
              key={mg}
              data-drop-group={mg}
              className={zoneClass(
                mg,
                'text-xs px-2.5 py-1.5 rounded-full border border-dashed text-ash-700 flex items-center gap-1.5',
              )}
            >
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: getMuscleGroupColor(mg) }} />
              {mg}
            </span>
          ))}
        </div>
      )}

      {dragging && (
        <div
          className="fixed z-50 pointer-events-none text-xs px-2 py-1 rounded-full bg-ember-600 text-ash-100 shadow-lg"
          style={{ left: dragging.x + 8, top: dragging.y + 8 }}
        >
          {dragging.name}
        </div>
      )}
    </div>
  );
}
