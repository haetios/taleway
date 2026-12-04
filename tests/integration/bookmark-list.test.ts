/**
 * GET /api/bookmark — bibliothèque du lecteur (demande PO : « crée la Bibliothèque (/library) »).
 * Décisions PO 2026-12-03 : « En cours seulement » = les histoires qui ont un marque-page, de la plus
 * récemment lue à la plus ancienne ; aucune pagination ; aucune nouvelle table.
 * Contrat : 200 { data: LibraryItem[] } avec
 * LibraryItem = { id (id de l'histoire), slug, title, category, coverUrl, authorUsername | null, nodeId, readAt (ISO 8601) }.
 */

import { beforeAll, describe, expect, it } from "vitest"
import { createTestUser, post, type TestUser } from "../helpers/auth"
import { request } from "../helpers/http"
import { detachStory } from "../helpers/db"
import { readStory } from "../helpers/read"
import { publishableGraph } from "../helpers/story-graph"

interface LibraryItem {
  id: number
  slug: string
  title: string
  category: string | null
  coverUrl: string | null
  authorUsername: string | null
  nodeId: string
  readAt: string
}

/** Histoire publiée par `author` (catégorie optionnelle) ; retourne son slug et son id. */
async function createPublishedStory(author: TestUser, title: string, category?: string) {
  const { res: created, json } = await post("/api/story", { title }, author.cookie)
  expect(created.status).toBe(201)
  const slug = json.data.slug as string
  const { res, json: updated } = await request(
    `/api/story/${slug}`,
    "PUT",
    { graph: publishableGraph(), status: "published", ...(category ? { category } : {}) },
    author.cookie,
  )
  expect(res.status).toBe(200)
  return { slug, id: updated.data.id as number }
}

/**
 * Le marque-page est écrit par le serveur à la lecture (`POST /api/read/{slug}`, plus de `POST /api/bookmark`) :
 * sans `choice`, ouvre (ou rouvre) l'histoire — page « p1 » ; avec `choice: "c1"`, passe à la fin « e1 ».
 */
async function saveBookmark(reader: TestUser, slug: string, choice?: string) {
  const { res } = await readStory(slug, choice ? { choice } : {}, { cookie: reader.cookie })
  expect(res.status).toBe(200)
}

async function library(user: TestUser) {
  const { res, json } = await request("/api/bookmark", "GET", undefined, user.cookie)
  // Garde-fou anti faux positif : un statut ≠ 200 ne doit jamais se lire comme « liste vide »
  expect(res.status).toBe(200)
  return { res, items: json.data as LibraryItem[] }
}

describe("GET /api/bookmark", () => {
  let reader: TestUser
  let author: TestUser

  beforeAll(async () => {
    reader = await createTestUser("libreader")
    author = await createTestUser("libauthor")
  })

  it("401 — sans session", async () => {
    const { res, json } = await request("/api/bookmark", "GET")
    expect(res.status).toBe(401)
    expect(json.status).toBe(401)
  })

  it("200 — utilisateur sans aucun marque-page : data vide", async () => {
    const empty = await createTestUser("libempty")
    const { res, items } = await library(empty)
    expect(res.status).toBe(200)
    expect(items).toEqual([])
  })

  it("200 — éléments complets, du plus récemment lu au plus ancien, re-sauvegarder remonte en tête", async () => {
    const marker = Date.now()
    const first = await createPublishedStory(author, `Lib premier ${marker}`, "horror")
    const second = await createPublishedStory(author, `Lib second ${marker}`)
    const third = await createPublishedStory(author, `Lib troisième ${marker}`)

    // Ordre de lecture : first, second, third → affichage inverse
    await saveBookmark(reader, first.slug)
    await saveBookmark(reader, second.slug)
    await saveBookmark(reader, third.slug)

    const { res, items } = await library(reader)
    expect(res.status).toBe(200)
    expect(items.map((i) => i.slug)).toEqual([third.slug, second.slug, first.slug])

    // Forme d'un élément : champs exposés et valeurs de la fiche + du marque-page
    const item = items[2]
    expect(item).toMatchObject({
      id: first.id,
      slug: first.slug,
      title: `Lib premier ${marker}`,
      category: "horror",
      authorUsername: author.username,
      nodeId: "p1",
    })
    expect(item).toHaveProperty("coverUrl")
    expect(new Date(item.readAt).toISOString()).toBe(item.readAt)

    // La plus récente lecture a une date de lecture >= à la plus ancienne
    expect(new Date(items[0].readAt).getTime()).toBeGreaterThanOrEqual(new Date(items[2].readAt).getTime())

    // Relire le plus ancien (choix → fin) : il passe en tête et son nodeId est celui de la dernière sauvegarde
    await saveBookmark(reader, first.slug, "c1")
    const { items: after } = await library(reader)
    expect(after.map((i) => i.slug)).toEqual([first.slug, third.slug, second.slug])
    expect(after[0].nodeId).toBe("e1")
  })

  it("200 — jamais les marque-pages d'un autre utilisateur", async () => {
    const other = await createTestUser("libother")
    const mine = await createPublishedStory(author, `Lib à moi ${Date.now()}`)
    const theirs = await createPublishedStory(author, `Lib autrui ${Date.now()}`)
    await saveBookmark(reader, mine.slug)
    await saveBookmark(other, theirs.slug)

    // Le sien est présent (la liste n'est pas vide), celui d'autrui absent — et inversement
    const slugs = (await library(reader)).items.map((i) => i.slug)
    expect(slugs).toContain(mine.slug)
    expect(slugs).not.toContain(theirs.slug)
    const otherSlugs = (await library(other)).items.map((i) => i.slug)
    expect(otherSlugs).toEqual([theirs.slug])
  })

  it("200 — une histoire repassée en brouillon disparaît de la liste", async () => {
    const story = await createPublishedStory(author, `Lib brouillon ${Date.now()}`)
    await saveBookmark(reader, story.slug)
    expect((await library(reader)).items.map((i) => i.slug)).toContain(story.slug)

    const { res } = await request(`/api/story/${story.slug}`, "PUT", { status: "draft" }, author.cookie)
    expect(res.status).toBe(200)

    expect((await library(reader)).items.map((i) => i.slug)).not.toContain(story.slug)
  })

  it("200 — histoire sans auteur : authorUsername null", async () => {
    const story = await createPublishedStory(author, `Lib orpheline ${Date.now()}`)
    await saveBookmark(reader, story.slug)
    await detachStory(story.id)

    const { items } = await library(reader)
    const item = items.find((i) => i.slug === story.slug)
    expect(item).toBeDefined()
    expect(item!.authorUsername).toBeNull()
  })
})
