import { useState } from 'react';
import { parseDecimalInput } from '../lib/sessionDraft';

function format(value: number, decimal: boolean) {
  if (value === 0) return '';
  return decimal ? String(value).replace('.', ',') : String(value);
}

/**
 * Champ numérique pour le pouce : boutons – / + de 44 px de haut autour d'un
 * champ qui ouvre le clavier numérique (décimal pour les poids, virgule
 * acceptée). 0 s'affiche vide pour laisser voir l'indication (dernière fois).
 */
export function StepperInput({
  value,
  onChange,
  step,
  decimal = false,
  placeholder,
  label,
  muted = false,
  highlightPlus = false,
}: {
  value: number;
  onChange: (value: number) => void;
  step: number;
  decimal?: boolean;
  placeholder?: string;
  label: string;
  // Valeur proposée (pré-remplie) et pas encore confirmée : affichée en gris.
  muted?: boolean;
  // Met le bouton + en évidence (moment de monter la charge).
  highlightPlus?: boolean;
}) {
  const [text, setText] = useState(format(value, decimal));
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    // Valeur changée par les boutons ou ailleurs : on réaffiche.
    setShown(value);
    setText(format(value, decimal));
  }

  function commit(next: number) {
    const rounded = Math.max(0, Math.round(next * 100) / 100);
    setShown(rounded);
    setText(format(rounded, decimal));
    onChange(rounded);
  }

  const buttonBase = 'w-6 min-[360px]:w-7 min-[400px]:w-10 shrink-0 flex items-center justify-center text-xl select-none';
  const buttonClass = `${buttonBase} text-ash-500 bg-white active:bg-ash-100`;
  const plusClass = highlightPlus
    ? `${buttonBase} font-bold text-white bg-ember-500 active:bg-ember-600`
    : buttonClass;

  return (
    <div className="flex h-11 rounded-lg border border-ash-300 overflow-hidden focus-within:ring-2 focus-within:ring-ember-500">
      <button
        type="button"
        tabIndex={-1}
        aria-label={`${label} : moins ${String(step).replace('.', ',')}`}
        className={buttonClass}
        onClick={() => commit(value - step)}
      >
        –
      </button>
      <input
        type="text"
        inputMode={decimal ? 'decimal' : 'numeric'}
        enterKeyHint="next"
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const parsed = parseDecimalInput(e.target.value, decimal);
          if (parsed !== null) {
            setShown(parsed);
            onChange(parsed);
          }
        }}
        onBlur={() => setText(format(value, decimal))}
        onFocus={(e) => e.target.select()}
        className={`min-w-0 flex-1 px-0 text-center text-sm min-[360px]:text-base tabular-nums tracking-tight bg-white focus:outline-none placeholder:font-normal placeholder:text-ash-400 ${
          muted ? 'font-normal text-ash-400' : 'font-semibold'
        }`}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label={`${label} : plus ${String(step).replace('.', ',')}${highlightPlus ? ' (moment de monter le poids)' : ''}`}
        className={plusClass}
        onClick={() => commit(value + step)}
      >
        +
      </button>
    </div>
  );
}
