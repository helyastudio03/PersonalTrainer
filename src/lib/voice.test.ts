import { describe, expect, it } from 'vitest';
import { interpretReply, pickVoice, spokenText, unshout } from './voice';

describe('interpretReply', () => {
  it.each([
    'oui',
    'Oui.',
    'Ouais vas-y',
    "oui c'est bon merci",
    'OK',
    "d'accord",
    'Enregistre',
    'valide la série',
    'Confirme',
    'Démarre la séance',
    "c'est bon",
  ])('« %s » confirme', (text) => {
    expect(interpretReply(text)).toEqual({ decision: 'confirm', complete: true });
  });

  it.each(['non', 'Non merci', 'annule', 'Ignore', 'laisse tomber', 'non annule'])('« %s » refuse', (text) => {
    expect(interpretReply(text)).toEqual({ decision: 'reject', complete: true });
  });

  it("« non, c'était 90 kilos » écarte la proposition et part à l'assistant", () => {
    expect(interpretReply("non, c'était 90 kilos")).toEqual({ decision: 'reject', complete: false });
  });

  it.each([
    'squat 100 kilos 8 reps',
    'oui et ensuite 8 à 85',
    "c'est pas bon",
    'que dois-je faire ?',
    'oui non',
    '',
    'pas mal ma séance',
  ])('« %s » est un message normal', (text) => {
    expect(interpretReply(text)).toBeNull();
  });
});

describe('spokenText', () => {
  it('lit les séries en toutes lettres', () => {
    expect(spokenText('Développé couché — série 2 : 82.5 kg × 8')).toBe(
      'Développé couché, série 2 : 82,5 kilos, 8 répétitions',
    );
  });
  it('ne fait pas épeler les mots en capitales', () => {
    expect(unshout('ALLEZ, BOUGE ! 1RM')).toBe('allez, bouge ! 1RM');
    expect(unshout('ÇA POUSSE ! LÂCHE RIEN, RÉVEILLE-TOI !')).toBe('ça pousse ! lâche rien, réveille-toi !');
    expect(unshout('RAAAAH ! HAAAAN ! OUAAAIS')).toBe('rah ! han ! ouais');
    expect(unshout('3 sets de RDL')).toBe('3 sets de RDL');
    expect(spokenText('RAAAAH ! BOUGE !')).toBe('rah ! bouge !');
  });
  it('retire les symboles', () => {
    expect(spokenText('Démarrer la séance « Upper 1 » ★')).toBe('Démarrer la séance Upper 1');
  });
});

describe('pickVoice', () => {
  const voices = [
    { name: 'Samantha', lang: 'en-US' },
    { name: 'Amélie', lang: 'fr-CA' },
    { name: 'Thomas', lang: 'fr-FR' },
    { name: 'fr-fr-x-frd-local', lang: 'fr_FR' },
  ];
  it("prend une voix d'homme pour le coach beauf", () => {
    expect(pickVoice(voices, true)?.name).toBe('Thomas');
    expect(pickVoice(voices.slice(3), true)?.name).toBe('fr-fr-x-frd-local');
  });
  it('sinon la première voix française', () => {
    expect(pickVoice(voices, false)?.name).toBe('Amélie');
    expect(pickVoice(voices.slice(0, 2), true)?.name).toBe('Amélie');
    expect(pickVoice(voices.slice(0, 1), true)).toBeUndefined();
  });
});
