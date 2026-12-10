import { useEffect, useState } from 'react';

// Fonctions que claude.ai offre aux pages publiées : demander à Claude
// (sample), dicter (dictation), lire à voix haute (tts). Hors de claude.ai,
// ou si une fonction n'est pas offerte, on reçoit null : l'application
// fonctionne alors exactement comme avant, sans assistant.

export interface SampleTool {
  name: string;
  description: string;
  inputSchema?: Record<string, unknown>;
  execute: (input: Record<string, unknown>) => unknown;
}

export interface SampleOptions {
  onText?: (update: { text: string; delta: string }) => void;
  signal?: AbortSignal;
  tools?: SampleTool[];
  modelTier?: 'quick' | 'default' | 'complex';
  cache?: boolean;
}

export type SampleInput = string | { role: 'user' | 'assistant'; content: string }[];

export interface SampleApi {
  (input: SampleInput, opts?: SampleOptions): Promise<{ text: string; truncated: boolean }>;
}

export interface DictationApi {
  start(): Promise<void>;
  stop(): Promise<void>;
  onPartial(cb: (e: { text: string }) => void): unknown;
  onFinal(cb: (e: { text: string }) => void): unknown;
  onState(cb: (e: { state: string; reason?: string }) => void): unknown;
}

export interface TtsApi {
  speak(text: string, opts?: { language?: string; rate?: number }): Promise<void>;
  stop(): void;
  /** Facultatif : à appeler pendant un toucher (sur iPhone, un son n'est permis qu'après). */
  unlock?(): void;
}

export interface Capabilities {
  sample: SampleApi;
  dictation: DictationApi;
  tts: TtsApi;
}

/** Erreur renvoyée par ces fonctions : `{ code, message }`. */
export function errorCode(error: unknown): string | undefined {
  return error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : undefined;
}

/**
 * La fonction demandée, ou null tant qu'elle n'est pas disponible (elle peut
 * arriver plusieurs secondes après l'ouverture, ou jamais).
 */
// Hors de claude.ai, une version déployée (Next.js) peut fournir ses propres
// fonctions, appuyées sur son serveur : voir serverRuntime.ts.
let fallbacks: Partial<Capabilities> = {};

/** Fonctions à utiliser quand la page n'est pas affichée par claude.ai. */
export function provideCapabilities(provided: Partial<Capabilities>) {
  fallbacks = provided;
}

export function useClaudeCapability<K extends keyof Capabilities>(name: K): Capabilities[K] | null {
  const [api, setApi] = useState<Capabilities[K] | null>(() =>
    typeof window !== 'undefined' && !window.claude ? (fallbacks[name] ?? null) : null,
  );
  useEffect(() => {
    const claude = typeof window !== 'undefined' ? window.claude : undefined;
    if (!claude) return;
    let cancelled = false;
    claude
      .use(name)
      .then((value) => {
        if (!cancelled && value) setApi(() => value as Capabilities[K]);
      })
      .catch(() => {
        // Indisponible : l'application continue sans.
      });
    return () => {
      cancelled = true;
    };
  }, [name]);
  return api;
}
