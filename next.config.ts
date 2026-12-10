import type { NextConfig } from 'next';

// Le dépôt contient aussi la version Vite (publiée sur claude.ai) : Next.js
// utilise sa propre configuration TypeScript, et le code partagé vit dans src/.
const nextConfig: NextConfig = {
  typescript: { tsconfigPath: 'tsconfig.next.json' },
};

export default nextConfig;
