import { defineConfig } from "vitest/config";

export default defineConfig({
  // Alias @/ (tsconfig) pour les tests unitaires qui importent src/
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  test: {
    // Intégration : tapent le dev server (next dev) et Supabase local.
    // Unitaires : fonctions pures de src/ (sans serveur).
    // Liste explicite : ne pas rattraper les .http ni les specs Playwright (tests/e2e).
    include: ["tests/integration/**/*.test.ts", "tests/unit/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});