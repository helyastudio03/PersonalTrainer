'use client';

// L'application entière (écrans, logique, données dans le téléphone) est celle
// de src/, sans changement. Elle tourne seulement dans le navigateur : elle lit
// localStorage dès le démarrage, d'où le chargement sans rendu serveur.
import dynamic from 'next/dynamic';
import { provideCapabilities } from '../src/lib/claudeRuntime';
import { serverCapabilities } from '../src/lib/serverRuntime';

// Hors de claude.ai : l'assistant passe par /api/chat ; la voix est celle du téléphone.
provideCapabilities(serverCapabilities);

const App = dynamic(() => import('../src/App'), { ssr: false });

export default function Page() {
  return <App />;
}
