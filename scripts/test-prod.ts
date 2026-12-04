/**
 * `pnpm test:prod` — tests (vitest puis Playwright) sur un build de PRODUCTION (décision PO 2026-12-03) :
 * `next build`, puis `next start` sur :3001 (à côté de `pnpm dev` sur :3000, qui écrit dans .next/dev),
 * puis les suites avec TEST_BASE_URL / E2E_BASE_URL. Plus rapide et stable que `next dev`
 * (pas de compilation à la volée ni de dérive mémoire, CLAUDE.md n°31). Prérequis : Supabase + Redis.
 * Lancé SANS `--env-file` : Next et vitest chargent `.env` eux-mêmes, et son `NODE_ENV="development"`
 * casserait `next build` (« Cannot read properties of null (reading 'useContext') », CLAUDE.md n°34).
 *
 * Ciblage (décision PO 2026-12-04, tests plus rapides) : `pnpm test:prod -- tests/e2e/studio.spec.ts -g "panneau"`.
 * Les arguments `*.spec.ts` et les options (`-g`, `--workers`…) vont à Playwright, les `*.test.ts` à vitest ;
 * une suite sans fichier ciblé est sautée dès qu'un fichier de l'autre suite est donné.
 */

import { spawn, spawnSync, type ChildProcess } from "node:child_process"

const PORT = process.env.TEST_PROD_PORT ?? "3001"
const BASE_URL = `http://localhost:${PORT}`

function run(command: string, args: string[], env: Record<string, string> = {}): number {
    const result = spawnSync(command, args, { stdio: "inherit", env: { ...process.env, ...env } })
    return result.status ?? 1
}

async function waitForServer(server: ChildProcess, timeoutMs = 60_000) {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
        if (server.exitCode !== null) throw new Error(`next start s'est arrêté (code ${server.exitCode})`)
        try {
            await fetch(BASE_URL)
            return
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 500))
        }
    }
    throw new Error(`next start ne répond pas sur ${BASE_URL}`)
}

/** Arguments : fichiers vitest (`.test.ts`), fichiers Playwright (`.spec.ts`), options Playwright (le reste). */
function parseTargets(args: string[]) {
    const unit = args.filter((arg) => arg.endsWith('.test.ts'))
    const e2e = args.filter((arg) => arg.endsWith('.spec.ts'))
    const options = args.filter((arg) => !arg.endsWith('.test.ts') && !arg.endsWith('.spec.ts') && arg !== '--')
    return { unit, e2e, options }
}

const targets = parseTargets(process.argv.slice(2))

async function main() {
    if (run("pnpm", ["exec", "next", "build"]) !== 0) process.exit(1)

    const server = spawn("pnpm", ["exec", "next", "start", "-p", PORT], { stdio: "inherit", env: process.env })
    let code = 1
    try {
        await waitForServer(server)
        const vitest = targets.unit.length > 0 || targets.e2e.length === 0
            ? run("pnpm", ["exec", "vitest", "run", ...targets.unit], { TEST_BASE_URL: BASE_URL })
            : 0
        const playwright = targets.e2e.length > 0 || targets.unit.length === 0
            ? run("pnpm", ["exec", "playwright", "test", ...targets.e2e, ...targets.options], { E2E_BASE_URL: BASE_URL })
            : 0
        code = vitest === 0 && playwright === 0 ? 0 : 1
    } catch (error) {
        console.error(error instanceof Error ? error.message : error)
    } finally {
        server.kill("SIGTERM")
    }
    process.exit(code)
}

void main()
