import { describe, expect, it } from 'vitest';
import { findAudioUrl, fishErrorNotice, fishText } from './fishVoice';

const bytes = (t: string) => new TextEncoder().encode(t).length;

describe('fishText', () => {
  it('ajoute la consigne de ton', () => {
    expect(fishText('Bouge !')).toBe('[angry] [shouting] [german accent] Bouge !');
  });
  it('coupe à la dernière phrase entière sous la limite', () => {
    const long = Array.from({ length: 40 }, (_, i) => `Phrase numéro ${i} à répéter !`).join(' ');
    const out = fishText(long);
    expect(bytes(out)).toBeLessThanOrEqual(480);
    expect(out).toMatch(/!$/);
  });
  it('coupe une seule phrase trop longue', () => {
    const out = fishText('é'.repeat(600));
    expect(bytes(out)).toBeLessThanOrEqual(480);
  });
});

describe('findAudioUrl', () => {
  it('trouve l’adresse dans un objet', () => {
    expect(findAudioUrl({ status: 'done', audio_url: 'https://x.fish.audio/a.mp3' })).toBe('https://x.fish.audio/a.mp3');
  });
  it('dans un texte ou du JSON en texte', () => {
    expect(findAudioUrl('Audio : https://x.fish.audio/t/a.mp3 (permanent)')).toBe('https://x.fish.audio/t/a.mp3');
    expect(findAudioUrl(JSON.stringify({ result: { url: 'https://x/a.mp3?sig=1' } }))).toBe('https://x/a.mp3?sig=1');
  });
  it('dans une liste de blocs', () => {
    expect(findAudioUrl([{ type: 'text', text: 'ok' }, { type: 'text', text: 'https://x/b.wav' }])).toBe('https://x/b.wav');
  });
  it('rien sinon', () => {
    expect(findAudioUrl({ view_url: 'https://fish.audio/history' })).toBeNull();
    expect(findAudioUrl(null)).toBeNull();
  });
});

describe('fishErrorNotice', () => {
  it('explique comment réparer', () => {
    expect(fishErrorNotice('server_not_connected')).toMatch(/Connecteurs/);
    expect(fishErrorNotice('tool_error', 'insufficient credits')).toMatch(/insufficient credits/);
  });
});
