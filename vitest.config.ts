import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // Les dates sont manipulées en heure locale : on teste dans le fuseau de
    // l'utilisateur (Paris, UTC+1/+2), là où les décalages UTC se voient.
    setupFiles: ['src/test/setup.ts'],
  },
});
