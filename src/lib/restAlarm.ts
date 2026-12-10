// Son de fin de repos. Le navigateur n'autorise le son qu'après un geste de
// l'utilisateur : primeRestAlarm() est appelé au moment où l'on coche la série.
let audioContext: AudioContext | null = null;

export function primeRestAlarm(): void {
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state === 'suspended') void audioContext.resume();
  } catch {
    audioContext = null;
  }
}

export function playRestAlarm() {
  try {
    // Le navigateur refuse la vibration tant qu'on n'a pas touché la page.
    if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.([250, 120, 250]);
  } catch {
    // Vibration indisponible (iPhone notamment).
  }
  const ctx = audioContext;
  if (!ctx) return;
  try {
    for (const [offset, frequency] of [
      [0, 880],
      [0.25, 880],
      [0.5, 1320],
    ]) {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.frequency.value = frequency;
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      const start = ctx.currentTime + offset;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.3, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
      oscillator.start(start);
      oscillator.stop(start + 0.22);
    }
  } catch {
    // Son indisponible : la barre change quand même de couleur.
  }
}
