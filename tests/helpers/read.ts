/**
 * Helpers du lecteur (`POST /api/read/{slug}`) pour les tests d'intégration : publier une histoire, lire
 * (avec ou sans session), isoler le compteur de rate limit d'un « visiteur ».
 */

import { request } from "./http"
import { post, type TestUser } from "./auth"
import { type Json } from "./story-graph"

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000"

export type ReaderBlock =
  | { type: "text"; text: string }
  | { type: "image"; url: string; alt: string }
  | { type: "sound"; url: string; mode: "effect" | "ambience"; loop: boolean }
  | { type: "stop-ambience" }

export interface ReaderPage {
  node: { id: string; type: "page" | "end"; title: string | null; kind: string | null; blocks: ReaderBlock[] }
  choices: { id: string; label: string; status: "available" | "locked"; reason: string | null }[]
  variables: { name: string; value: string }[]
  state: string | null
}

/** Adresse IP aléatoire : les lectures sans compte sont limitées par IP (`x-forwarded-for`), un visiteur = une IP. */
export const randomIp = (): string => `10.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`

/**
 * `POST /api/read/{slug}`. Sans `cookie` : visiteur sans compte, avec sa propre IP (`ip`, aléatoire par défaut :
 * ne partage jamais le compteur de rate limit d'un autre test). `raw` : corps envoyé tel quel (test du non-JSON).
 */
export async function readStory(
  slug: string,
  body: { state?: unknown; choice?: unknown; restart?: unknown } = {},
  { cookie, ip = randomIp(), raw }: { cookie?: string; ip?: string; raw?: string } = {},
) {
  const res = await fetch(`${BASE_URL}/api/read/${slug}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip, ...(cookie ? { Cookie: cookie } : {}) },
    body: raw ?? JSON.stringify(body),
  })
  const json = await res.json().catch(() => null)
  return { res, json, page: (json?.data ?? null) as ReaderPage | null }
}

/** Comme `readStory`, mais exige un 200 (pour enchaîner une lecture) et renvoie la page. */
export async function mustRead(
  slug: string,
  body: { state?: unknown; choice?: unknown; restart?: unknown } = {},
  options: { cookie?: string; ip?: string } = {},
): Promise<ReaderPage> {
  const { res, json, page } = await readStory(slug, body, options)
  if (res.status !== 200 || !page) throw new Error(`POST /api/read/${slug} ${JSON.stringify(body)} → ${res.status} ${JSON.stringify(json)}`)
  return page
}

/** Crée une histoire de `author` avec ce graphe et la publie ; renvoie son slug et son id. */
export async function publishStory(author: TestUser, title: string, graph: Json): Promise<{ slug: string; id: number }> {
  const { res, json } = await post("/api/story", { title: `${title} ${Date.now()}` }, author.cookie)
  if (res.status !== 201) throw new Error(`POST /api/story « ${title} » → ${res.status}`)
  const slug = json.data.slug as string
  const { res: put, json: updated } = await request(`/api/story/${slug}`, "PUT", { graph, status: "published" }, author.cookie)
  if (put.status !== 200) throw new Error(`PUT /api/story/${slug} (publication) → ${put.status} ${JSON.stringify(updated)}`)
  return { slug, id: updated.data.id as number }
}

/** Marque-page du compte sur l'histoire, tel que l'API le renvoie (`GET /api/bookmark/{slug}`) ; `null` si absent (404). */
export async function getBookmark(user: TestUser, slug: string) {
  const { res, json } = await request(`/api/bookmark/${slug}`, "GET", undefined, user.cookie)
  if (res.status === 404) return null
  if (res.status !== 200) throw new Error(`GET /api/bookmark/${slug} → ${res.status}`)
  return json.data as { nodeId: string; variables: Record<string, unknown>; taken: string[]; storyId: number }
}

/** Altère un caractère au MILIEU d'un jeton (jamais le dernier : ses bits de fin peuvent être sans effet à l'encodage). */
export function tamper(token: string): string {
  let index = Math.floor(token.length / 2)
  while (!/[A-Za-z0-9]/.test(token[index])) index++
  const replacement = token[index] === "A" ? "B" : "A"
  return token.slice(0, index) + replacement + token.slice(index + 1)
}
