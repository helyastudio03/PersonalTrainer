import { useEffect, useRef } from 'react';
import type { TimelineWheel, TimelineWheels as Wheels, WheelOption } from '../lib/sessionTimeline';

const ITEM_HEIGHT = 28; // px, hauteur d'une valeur dans une roulette
// Quatre lignes : la précédente, la valeur choisie, puis les deux suivantes
// (au moins trois valeurs visibles, même sur la date la plus récente).
const VISIBLE = 4;

// Une roulette : colonne qui défile au doigt et s'aimante sur une valeur.
// La valeur de la deuxième ligne (encadrée) est la valeur choisie ; toucher une valeur la choisit.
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
            paddingTop: ITEM_HEIGHT,
            paddingBottom: ITEM_HEIGHT * (VISIBLE - 2),
            scrollPaddingTop: ITEM_HEIGHT,
            maskImage: 'linear-gradient(to bottom, rgb(0 0 0 / 0.35), black 25%, black 70%, rgb(0 0 0 / 0.3))',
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
                className={`block w-full snap-start truncate px-1 text-sm ${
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
  // Une seule année : sa roulette n'apporte rien, Mois et Jour prennent la place.
  const showYears = wheels.years.length > 1;
  return (
    // La roulette Jour, qui porte aussi le nom de la séance, a plus de place.
    <div className={`grid gap-1 ${showYears ? 'grid-cols-[3fr_4fr_6fr]' : 'grid-cols-[2fr_3fr]'}`}>
      {showYears && (
        <Wheel label="Année" options={wheels.years} value={wheels.year} onChange={(v) => onChange('year', v)} />
      )}
      <Wheel label="Mois" options={wheels.months} value={wheels.month} onChange={(v) => onChange('month', v)} />
      <Wheel label="Jour" options={wheels.days} value={wheels.day} onChange={(v) => onChange('day', v)} />
    </div>
  );
}
