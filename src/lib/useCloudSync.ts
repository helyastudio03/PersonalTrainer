import { useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { AppData, Program, StrengthSession } from '../types';
import type { CloudOp, CloudSettings, CloudState } from './cloudSync';
import { applyCloud, diffForCloud, isCloudEmpty, mergeFirstSync } from './cloudSync';

// Sous-ensemble de l'API de stockage fournie par claude.ai aux artefacts.
interface Snap {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
  metadata: { fromCache: boolean };
}
interface QuerySnap {
  docs: Snap[];
  metadata: { fromCache: boolean };
}
interface DocRef {
  set(data: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
  onSnapshot(next: (s: Snap) => void, error?: (e: { code: string }) => void): () => void;
  collection(path: string): CollRef;
}
interface CollRef {
  doc(id: string): DocRef;
  onSnapshot(next: (s: QuerySnap) => void, error?: (e: { code: string }) => void): () => void;
}
interface Db {
  doc(path: string): DocRef;
}
interface UserApi {
  id(): Promise<string | null>;
}
declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> };
  }
}

/**
 * local : pas de stockage en ligne (hors claude.ai, ou non connecté) ;
 * connecting : première lecture en cours ; synced : à jour ;
 * saving : envoi en cours ; offline : pas de réponse (données locales) ;
 * error : un envoi a échoué (les données restent dans ce navigateur).
 */
export type CloudStatus = 'local' | 'connecting' | 'synced' | 'saving' | 'offline' | 'error';

const LOAD_TIMEOUT_MS = 10_000;

export interface CloudSync {
  status: CloudStatus;
  /** Renvoie ce qui n'a pas pu être enregistré en ligne. */
  retry: () => void;
}

export function useCloudSync(data: AppData, setData: Dispatch<SetStateAction<AppData>>): CloudSync {
  const [status, setStatus] = useState<CloudStatus>(() =>
    typeof window !== 'undefined' && window.claude ? 'connecting' : 'local',
  );
  const dataRef = useRef(data);
  dataRef.current = data;
  const rootRef = useRef<DocRef | null>(null);
  const cloudRef = useRef<CloudState>({ settings: null, programs: new Map(), sessions: new Map() });
  /** Dernier état connu comme envoyé en ligne (null tant que la 1re synchro n'est pas faite). */
  const syncedRef = useRef<AppData | null>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingRef = useRef(0);
  const failedRef = useRef(false);
  /** Des changements en ligne attendent la fin des envois pour être appliqués. */
  const remoteDirtyRef = useRef(false);

  // Applique l'état en ligne aux données locales — jamais pendant un envoi ni
  // après un échec, pour ne pas effacer une modification pas encore en ligne.
  function applyRemote() {
    if (pendingRef.current > 0 || failedRef.current) {
      remoteDirtyRef.current = true;
      return;
    }
    remoteDirtyRef.current = false;
    const next = applyCloud(dataRef.current, cloudRef.current);
    syncedRef.current = next;
    if (next !== dataRef.current) {
      dataRef.current = next;
      setData(next);
    }
  }

  function enqueue(ops: CloudOp[]) {
    const root = rootRef.current;
    if (!root || ops.length === 0) return;
    pendingRef.current += 1;
    setStatus('saving');
    // Une écriture à la fois, dans l'ordre.
    queueRef.current = queueRef.current.then(async () => {
      for (const op of ops) {
        try {
          if (op.kind === 'settings') await root.set(op.body);
          else if (op.kind === 'set') await root.collection(op.collection).doc(op.id).set(op.body);
          else await root.collection(op.collection).doc(op.id).delete();
        } catch {
          failedRef.current = true;
        }
      }
      pendingRef.current -= 1;
      if (pendingRef.current > 0) return;
      if (failedRef.current) {
        // Ce qui est réellement en ligne : le prochain envoi reprendra le reste.
        syncedRef.current = applyCloud(dataRef.current, cloudRef.current);
        setStatus('error');
      } else {
        setStatus('synced');
        if (remoteDirtyRef.current) applyRemote();
      }
    });
  }

  function retry() {
    if (!rootRef.current || !syncedRef.current) return;
    failedRef.current = false;
    const ops = diffForCloud(applyCloud(dataRef.current, cloudRef.current), dataRef.current);
    syncedRef.current = dataRef.current;
    if (ops.length) enqueue(ops);
    else {
      setStatus('synced');
      applyRemote();
    }
  }

  // Connexion et abonnements (une seule fois).
  useEffect(() => {
    const claude = window.claude;
    if (!claude) return;
    let cancelled = false;
    const unsubs: (() => void)[] = [];
    const timer = setTimeout(() => {
      if (!cancelled && !syncedRef.current) setStatus('offline');
    }, LOAD_TIMEOUT_MS);
    const cloud = cloudRef.current;
    const confirmed = { settings: false, programs: false, sessions: false };

    function onChange() {
      if (cancelled) return;
      if (syncedRef.current) {
        applyRemote();
        return;
      }
      if (!confirmed.settings || !confirmed.programs || !confirmed.sessions) return;
      // Première synchronisation : on réunit données locales et en ligne, sans perte.
      clearTimeout(timer);
      const local = dataRef.current;
      const empty = isCloudEmpty(cloud);
      const merged = empty ? local : mergeFirstSync(local, cloud);
      const ops = diffForCloud(empty ? null : applyCloud(local, cloud), merged);
      syncedRef.current = merged;
      if (merged !== local) {
        dataRef.current = merged;
        setData(merged);
      }
      if (ops.length) enqueue(ops);
      else setStatus('synced');
    }

    (async () => {
      const [db, user] = (await Promise.all([claude.use('db'), claude.use('user')])) as [Db | null, UserApi | null];
      const uid = user ? await user.id() : null;
      if (cancelled) return;
      if (!db || !uid) {
        clearTimeout(timer);
        setStatus('local');
        return;
      }
      const root = db.doc(`data/users/${uid}/tracker`);
      rootRef.current = root;
      const lost = () => {
        if (!cancelled && !syncedRef.current) setStatus('offline');
      };

      unsubs.push(
        root.onSnapshot((snap) => {
          cloud.settings = snap.exists ? (snap.data() as unknown as CloudSettings) : null;
          if (!snap.metadata.fromCache) confirmed.settings = true;
          onChange();
        }, lost),
      );
      for (const name of ['programs', 'sessions'] as const) {
        unsubs.push(
          root.collection(name).onSnapshot((snap) => {
            const map = new Map(snap.docs.filter((d) => d.exists).map((d) => [d.id, d.data()]));
            if (name === 'programs') cloud.programs = map as unknown as Map<string, Program>;
            else cloud.sessions = map as unknown as Map<string, StrengthSession>;
            if (!snap.metadata.fromCache) confirmed[name] = true;
            onChange();
          }, lost),
        );
      }
    })().catch(() => {
      if (!cancelled) setStatus('offline');
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      unsubs.forEach((u) => u());
    };
    // Abonnement unique au montage (les fonctions utilisées ne lisent que des refs).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- volontaire : fonctions qui ne lisent que des refs
  }, []);

  // Chaque modification locale est envoyée (seulement ce qui a changé).
  useEffect(() => {
    const synced = syncedRef.current;
    if (!synced || synced === data || failedRef.current) return;
    const ops = diffForCloud(synced, data);
    syncedRef.current = data;
    enqueue(ops);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- volontaire : fonctions qui ne lisent que des refs
  }, [data]);

  return { status, retry };
}
