import { defineConfig, devices } from "@playwright/test"

/**
 * Tests E2E du front (Playwright) — tests/e2e/**\/*.spec.ts.
 * Comme les tests d'intégration vitest, ils tapent le serveur de dev déjà lancé
 * (`pnpm dev` sur :3000) + Supabase local (OTP via Mailpit) + Redis : pas de `webServer` ici,
 * le serveur est démarré par le développeur ou par la CI.
 */
export default defineConfig({
    testDir: "tests/e2e",
    testMatch: "**/*.spec.ts",
    // next dev compile les pages à la volée : premières navigations lentes
    timeout: 60_000,
    expect: { timeout: 10_000 },
    fullyParallel: true,
    // Plafond : au-delà, l'envoi des e-mails par GoTrue local et `next dev` saturent (requêtes de 10–20 s,
    // tests e-mail en échec par expiration — CLAUDE.md n°32). 4 workers : 80/80, plus rapide qu'à 7.
    workers: 4,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [["github"], ["list"]] : "list",
    use: {
        baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
    },
    projects: [
        { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    ],
})
