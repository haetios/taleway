/**
 * `pnpm dev:fresh [--clean]` — redémarre le serveur de dev (décision PO 2026-12-04) : arrête le processus qui
 * écoute sur :3000, vide le cache de dev avec `--clean` (`.next/dev`), puis relance `next dev`.
 * À utiliser avant une grosse série de tests : un `next dev` lancé depuis des heures ralentit et produit des
 * erreurs fantômes (CLAUDE.md n°27, n°31). Linux / WSL (utilise `fuser`).
 * Lancé SANS `--env-file` : Next charge `.env` lui-même (CLAUDE.md n°34).
 */

import { spawn, spawnSync } from "node:child_process"
import { rmSync } from "node:fs"

const PORT = "3000"

function stopPreviousServer() {
    // `fuser -k` envoie SIGKILL au processus qui écoute sur le port ; code 1 = personne n'écoutait
    const result = spawnSync("fuser", ["-k", `${PORT}/tcp`], { stdio: "ignore" })
    if (result.error) console.warn("dev:fresh — `fuser` introuvable : arrête l'ancien serveur à la main.")
    else if (result.status === 0) console.log(`dev:fresh — ancien serveur sur :${PORT} arrêté.`)
}

stopPreviousServer()
if (process.argv.includes("--clean")) {
    rmSync(".next/dev", { recursive: true, force: true })
    console.log("dev:fresh — cache .next/dev vidé.")
}

const server = spawn("pnpm", ["exec", "next", "dev", "-p", PORT], { stdio: "inherit", env: process.env })
server.on("exit", (code) => process.exit(code ?? 0))
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => server.kill(signal))
