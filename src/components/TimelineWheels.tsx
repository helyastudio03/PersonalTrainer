import { useEffect, useRef } from 'react';
import type { TimelineWheel, TimelineWheels as Wheels, WheelOption } from '../lib/sessionTimeline';

const ITEM_HEIGHT = 30; // px, hauteur d'une valeur dans une roulette
const VISIBLE = 3; // valeurs visibles : précédente, sélectionnée, suivante

// Une roulette : colonne qui défile au doigt et s'aimante sur une valeur.
// La valeur au centre est la valeur choisie ; toucher une valeur la choisit.
function Wheel({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: WheelOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const settleTimer = useRef<number | undefined>(undefined);
  const index = Math.max(0, options.findIndex((o) => o.value === value));

  // Suit la valeur venue de l'extérieur (autre roulette, défilement de la liste).
  useEffect(() => {
    const el = ref.current;
    if (el && Math.abs(el.scrollTop - index * ITEM_HEIGHT) > 1) el.scrollTop = index * ITEM_HEIGHT;
  }, [index, options]);

  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

  function handleScroll() {
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const i = Math.min(options.length - 1, Math.max(0, Math.round(el.scrollTop / ITEM_HEIGHT)));
      if (options[i] && options[i].value !== value) onChange(options[i].value);
    }, 120);
  }

  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-ash-500 text-center">{label}</p>
      <div className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 rounded-md bg-ember-100 border border-ember-200"
          style={{ top: ITEM_HEIGHT, height: ITEM_HEIGHT }}
        />
        <div
          ref={ref}
          role="listbox"
          aria-label={label}
          onScroll={handleScroll}
          className="relative overflow-y-auto overscroll-contain snap-y snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{
            height: ITEM_HEIGHT * VISIBLE,
            paddingBlock: ITEM_HEIGHT,
            maskImage: 'linear-gradient(to bottom, transparent, black 35%, black 65%, transparent)',
          }}
        >
          {options.map((o) => {
            const selected = o.value === value;
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  if (!selected) onChange(o.value);
                }}
                className={`block w-full snap-center truncate px-1 text-sm ${
                  selected ? 'font-semibold text-ember-800' : 'text-ash-600'
                }`}
                style={{ height: ITEM_HEIGHT }}
              >
                {o.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function TimelineWheels({
  wheels,
  onChange,
}: {
  wheels: Wheels;
  onChange: (wheel: TimelineWheel, value: string) => void;
}) {
  return (
    <div className="grid grid-cols-[0.9fr_1.25fr_1.2fr_1fr] gap-1">
      <Wheel label="Année" options={wheels.years} value={wheels.year} onChange={(v) => onChange('year', v)} />
      <Wheel label="Mois" options={wheels.months} value={wheels.month} onChange={(v) => onChange('month', v)} />
      <Wheel label="Semaine" options={wheels.weeks} value={wheels.week} onChange={(v) => onChange('week', v)} />
      <Wheel label="Jour" options={wheels.days} value={wheels.day} onChange={(v) => onChange('day', v)} />
    </div>
  );
}
