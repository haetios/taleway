/**
 * Médias d'une histoire (ADR 0039 ; docs/API.yml `/api/story/{slug}/media` et `/media/{id}`).
 * Envoi en 3 étapes : POST (réserve la place, renvoie `uploadUrl`) → PUT du fichier sur `uploadUrl`
 * → PUT `{ status: "ready" }` (le serveur contrôle le contenu RÉEL). Fichiers : de vrais petits PNG / MP3 / OGG.
 * Limites en octets binaires : image ≤ 5 Mio, son ≤ 10 Mio, quota 100 Mio par histoire, réservations en cours
 * comprises (on teste le 409 en RÉSERVANT 10 sons de 10 Mio, sans jamais envoyer de gros fichiers).
 * Rate limit de l'envoi (`RATE_LIMIT_MEDIA_UPLOAD`) : 429 non testé (lent / fragile) ; un utilisateur par describe.
 * Rate limit de création d'histoires : 10/h/utilisateur → une histoire par test au plus par describe.
 */

import { beforeAll, describe, expect, it } from "vitest"
import { createTestUser, post, type TestUser } from "../helpers/auth"
import { request } from "../helpers/http"
import { getProfileIdByUsername } from "../helpers/db"
import { MIB, notAMedia, tinyM4a, tinyMp3, tinyOgg, tinyPng } from "../helpers/media-files"
import { graphWithBlocks, imageBlock, soundBlock, stopAmbienceBlock, textBlock, type Json } from "../helpers/story-graph"

const QUOTA = 104_857_600

type Media = { id: string; kind: "image" | "sound"; name: string; mime: string; size: number; url: string; createdAt: string }
type MediaList = { data: Media[]; meta: { used: number; quota: number } }
type File = { name: string; mime: string; bytes: Uint8Array }

const mediaPath = (slug: string) => `/api/story/${slug}/media`

async function createStory(user: TestUser, label: string): Promise<string> {
  const { res, json } = await post("/api/story", { title: `${label} ${user.username}` }, user.cookie)
  expect(res.status, `POST /api/story « ${label} »`).toBe(201)
  return json.data.slug as string
}

/** Étape 1 : réserve la place. */
const reserve = (user: TestUser, slug: string, file: { name: string; mime: string; size: number }) =>
  post(mediaPath(slug), file, user.cookie)

/** Étape 2 : le « navigateur » envoie le fichier sur l'URL signée, avec le type renvoyé par l'étape 1. */
async function sendFile(uploadUrl: string, mime: string, bytes: Uint8Array) {
  const res = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": mime }, body: Buffer.from(bytes) })
  expect(res.ok, `PUT ${uploadUrl} → ${res.status}`).toBe(true)
}

/** Étape 3 : demande la validation. */
const validate = (user: TestUser, slug: string, id: string) => request(`${mediaPath(slug)}/${id}`, "PUT", { status: "ready" }, user.cookie)

/** Cycle complet jusqu'à un média disponible ; renvoie le média tel que listé par l'API. */
async function uploadReady(user: TestUser, slug: string, file: File): Promise<Media> {
  const { res, json } = await reserve(user, slug, { name: file.name, mime: file.mime, size: file.bytes.length })
  expect(res.status, `POST ${mediaPath(slug)} « ${file.name} »`).toBe(201)
  await sendFile(json.data.uploadUrl, json.data.mime, file.bytes)
  const { res: ready, json: readyJson } = await validate(user, slug, json.data.id)
  expect(ready.status, `PUT ${mediaPath(slug)}/${json.data.id}`).toBe(200)
  return readyJson.data as Media
}

const list = async (user: TestUser, slug: string) => {
  const { res, json } = await request(mediaPath(slug), "GET", undefined, user.cookie)
  expect(res.status, `GET ${mediaPath(slug)}`).toBe(200)
  return json as MediaList
}

const putGraph = (user: TestUser, slug: string, graph: Json, status?: "published") =>
  request(`/api/story/${slug}`, "PUT", { graph, ...(status ? { status } : {}) }, user.cookie)

async function readStory(user: TestUser, slug: string) {
  const { res, json } = await request(`/api/story/${slug}?withGraph=true`, "GET", undefined, user.cookie)
  expect(res.status).toBe(200)
  return json.data as { status: string; graph: { nodes: { id: string; data: { blocks?: Json[] } }[] } }
}
const blocksOf = (story: Awaited<ReturnType<typeof readStory>>, nodeId: string) => story.graph.nodes.find((n) => n.id === nodeId)?.data.blocks ?? []

const PNG: File = { name: "phare.png", mime: "image/png", bytes: tinyPng() }
const MP3: File = { name: "vagues.mp3", mime: "audio/mpeg", bytes: tinyMp3() }

// ---------------------------------------------------------------------------------------------------------

describe("Médias — cycle complet (POST → envoi du fichier → validation → blocs → suppression)", () => {
  let user: TestUser
  let slug: string

  beforeAll(async () => {
    user = await createTestUser("mediacycle")
    slug = await createStory(user, "Cycle")
  })

  it("une image et un son : envoyés, listés (plus récent d'abord) et servis par une URL publique ; supprimés partout avec leurs blocs", async () => {
    // Étape 1 : POST renvoie l'id, l'URL d'envoi signée et le type à envoyer
    const { res, json } = await reserve(user, slug, { name: PNG.name, mime: PNG.mime, size: PNG.bytes.length })
    expect(res.status).toBe(201)
    expect(json.data.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(typeof json.data.uploadUrl).toBe("string")
    expect(json.data.mime).toBe("image/png")

    // Place réservée dès l'étape 1 (envois en cours compris dans le quota)
    expect((await list(user, slug)).meta).toEqual({ used: PNG.bytes.length, quota: QUOTA })

    // Étapes 2 et 3
    await sendFile(json.data.uploadUrl, json.data.mime, PNG.bytes)
    const { res: ready, json: readyJson } = await validate(user, slug, json.data.id)
    expect(ready.status).toBe(200)
    const image = readyJson.data as Media
    expect(image).toMatchObject({ id: json.data.id, kind: "image", name: PNG.name, mime: "image/png", size: PNG.bytes.length })
    expect(typeof image.url).toBe("string")
    expect(Number.isNaN(Date.parse(image.createdAt))).toBe(false)

    // Valider un média déjà validé : 200, sans effet
    const { res: again, json: againJson } = await validate(user, slug, image.id)
    expect(again.status).toBe(200)
    expect(againJson.data.id).toBe(image.id)

    const sound = await uploadReady(user, slug, MP3)
    expect(sound).toMatchObject({ kind: "sound", name: MP3.name, mime: "audio/mpeg", size: MP3.bytes.length })

    // Liste : plus récents d'abord, quota = somme des tailles
    const listed = await list(user, slug)
    expect(listed.data.map((m) => m.id)).toEqual([sound.id, image.id])
    expect(listed.meta).toEqual({ used: PNG.bytes.length + MP3.bytes.length, quota: QUOTA })

    // Lien public : sert le fichier tel qu'envoyé
    const served = await fetch(image.url)
    expect(served.status).toBe(200)
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(PNG.bytes)

    // Un graphe qui cite ces médias est accepté et relu tel quel
    const blocks = [
      textBlock("t1"),
      imageBlock("b1", image.id, "Un phare sous la pluie"),
      soundBlock("b2", sound.id, "ambience", true),
      stopAmbienceBlock("b3"),
    ]
    const endBlocks = [imageBlock("b4", image.id, "Le phare au matin")]
    const { res: put } = await putGraph(user, slug, graphWithBlocks(blocks, endBlocks))
    expect(put.status).toBe(200)
    const stored = await readStory(user, slug)
    expect(blocksOf(stored, "p1")).toEqual(blocks)
    expect(blocksOf(stored, "e1")).toEqual(endBlocks)

    // Suppression : 204, blocs retirés partout (pages ET fins), fichier effacé, quota libéré
    const { res: del } = await request(`${mediaPath(slug)}/${image.id}`, "DELETE", undefined, user.cookie)
    expect(del.status).toBe(204)

    const after = await readStory(user, slug)
    expect(blocksOf(after, "p1").map((b) => b.id)).toEqual(["t1", "b2", "b3"])
    expect(blocksOf(after, "e1")).toEqual([])
    const relisted = await list(user, slug)
    expect(relisted.data.map((m) => m.id)).toEqual([sound.id])
    expect(relisted.meta.used).toBe(MP3.bytes.length)
    expect((await fetch(image.url)).status).not.toBe(200)

    // Le son, lui, est toujours servi ; supprimer un média déjà supprimé : 404
    expect((await fetch(sound.url)).status).toBe(200)
    const { res: delAgain } = await request(`${mediaPath(slug)}/${image.id}`, "DELETE", undefined, user.cookie)
    expect(delAgain.status).toBe(404)
  })

  it("OGG réel accepté comme son ; `audio/x-m4a` est accepté et renvoyé normalisé `audio/mp4`", async () => {
    const ogg = await uploadReady(user, slug, { name: "mouette.ogg", mime: "audio/ogg", bytes: tinyOgg() })
    expect(ogg).toMatchObject({ kind: "sound", mime: "audio/ogg" })

    const m4a = tinyM4a()
    const { res, json } = await reserve(user, slug, { name: "cloche.m4a", mime: "audio/x-m4a", size: m4a.length })
    expect(res.status).toBe(201)
    expect(json.data.mime).toBe("audio/mp4")
    await sendFile(json.data.uploadUrl, json.data.mime, m4a)
    const { res: ready, json: readyJson } = await validate(user, slug, json.data.id)
    expect(ready.status).toBe(200)
    expect(readyJson.data).toMatchObject({ kind: "sound", mime: "audio/mp4" })
  })

  it("une histoire publiée reste publiée quand on supprime un média utilisé", async () => {
    const published = await createStory(user, "Publiée")
    const image = await uploadReady(user, published, PNG)
    const { res } = await putGraph(user, published, graphWithBlocks([imageBlock("b1", image.id, "Un phare")]), "published")
    expect(res.status).toBe(200)

    const { res: del } = await request(`${mediaPath(published)}/${image.id}`, "DELETE", undefined, user.cookie)
    expect(del.status).toBe(204)

    const story = await readStory(user, published)
    expect(story.status).toBe("published")
    expect(blocksOf(story, "p1")).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------------------

describe("Médias — accès (session, propriétaire)", () => {
  let owner: TestUser
  let intruder: TestUser
  let slug: string
  let intruderSlug: string
  let media: Media

  beforeAll(async () => {
    owner = await createTestUser("mediaowner")
    intruder = await createTestUser("mediaother")
    slug = await createStory(owner, "Privée")
    intruderSlug = await createStory(intruder, "Autre")
    media = await uploadReady(owner, slug, PNG)
  })

  it("401 — sans session (liste, réservation, validation, suppression)", async () => {
    const body = { name: PNG.name, mime: PNG.mime, size: 10 }
    expect((await request(mediaPath(slug), "GET")).res.status).toBe(401)
    expect((await post(mediaPath(slug), body)).res.status).toBe(401)
    expect((await request(`${mediaPath(slug)}/${media.id}`, "PUT", { status: "ready" })).res.status).toBe(401)
    expect((await request(`${mediaPath(slug)}/${media.id}`, "DELETE")).res.status).toBe(401)
  })

  it("404 — l'histoire d'un autre auteur (liste, réservation, validation, suppression) ; le média survit", async () => {
    const body = { name: PNG.name, mime: PNG.mime, size: 10 }
    expect((await request(mediaPath(slug), "GET", undefined, intruder.cookie)).res.status).toBe(404)
    expect((await post(mediaPath(slug), body, intruder.cookie)).res.status).toBe(404)
    expect((await validate(intruder, slug, media.id)).res.status).toBe(404)
    expect((await request(`${mediaPath(slug)}/${media.id}`, "DELETE", undefined, intruder.cookie)).res.status).toBe(404)
    // Même en passant par sa propre histoire : un média n'est adressable que par SON histoire
    expect((await request(`${mediaPath(intruderSlug)}/${media.id}`, "DELETE", undefined, intruder.cookie)).res.status).toBe(404)

    expect((await list(owner, slug)).data.map((m) => m.id)).toEqual([media.id])
    expect((await fetch(media.url)).status).toBe(200)
  })

  it("404 — histoire inexistante", async () => {
    const { res } = await request(mediaPath("introuvable-abc234"), "GET", undefined, owner.cookie)
    expect(res.status).toBe(404)
  })
})

// ---------------------------------------------------------------------------------------------------------

describe("POST /api/story/{slug}/media — formats et tailles", () => {
  let user: TestUser
  let slug: string

  beforeAll(async () => {
    user = await createTestUser("mediaformat")
    slug = await createStory(user, "Formats")
  })

  it.each([
    ["SVG (script possible)", "dessin.svg", "image/svg+xml"],
    ["WAV (trop lourd)", "bruit.wav", "audio/wav"],
  ])("400 — %s est refusé", async (_label, name, mime) => {
    const { res } = await reserve(user, slug, { name, mime, size: 1000 })
    expect(res.status).toBe(400)
  })

  it("400 — corps invalide (taille nulle)", async () => {
    const { res } = await reserve(user, slug, { name: PNG.name, mime: PNG.mime, size: 0 })
    expect(res.status).toBe(400)
  })

  it("400 — image de plus de 5 Mio et son de plus de 10 Mio ; 201 pile à la limite", async () => {
    expect((await reserve(user, slug, { name: "gros.png", mime: "image/png", size: 5 * MIB + 1 })).res.status).toBe(400)
    expect((await reserve(user, slug, { name: "gros.mp3", mime: "audio/mpeg", size: 10 * MIB + 1 })).res.status).toBe(400)

    expect((await reserve(user, slug, { name: "limite.png", mime: "image/png", size: 5 * MIB })).res.status).toBe(201)
    expect((await reserve(user, slug, { name: "limite.mp3", mime: "audio/mpeg", size: 10 * MIB })).res.status).toBe(201)
  })
})

describe("POST /api/story/{slug}/media — quota de 100 Mio par histoire", () => {
  let user: TestUser
  let slug: string

  beforeAll(async () => {
    user = await createTestUser("mediaquota")
    slug = await createStory(user, "Quota")
  })

  it("409 — au-delà de 100 Mio (réservations en cours comprises) ; la place réservée est visible dans `meta.used`", async () => {
    // 10 × 10 Mio = exactement le quota : accepté (le quota se mesure en octets binaires, limite incluse)
    for (let i = 0; i < 10; i++) {
      const { res } = await reserve(user, slug, { name: `ambiance-${i}.mp3`, mime: "audio/mpeg", size: 10 * MIB })
      expect(res.status, `réservation ${i + 1}/10`).toBe(201)
    }
    expect((await list(user, slug)).meta).toEqual({ used: QUOTA, quota: QUOTA })

    const { res, json } = await reserve(user, slug, { name: "de-trop.png", mime: "image/png", size: 1000 })
    expect(res.status).toBe(409)
    expect(json.detail).toBe("Story media quota exceeded")
  })
})

// ---------------------------------------------------------------------------------------------------------

describe("PUT /api/story/{slug}/media/{id} — contrôle du fichier réellement envoyé", () => {
  let user: TestUser
  let slug: string

  beforeAll(async () => {
    user = await createTestUser("mediacontent")
    slug = await createStory(user, "Contenu")
  })

  it("400 — des octets qui ne sont pas un PNG envoyés comme image/png : refusé, le média n'apparaît pas dans la liste", async () => {
    const bytes = notAMedia()
    const { res, json } = await reserve(user, slug, { name: "faux.png", mime: "image/png", size: bytes.length })
    expect(res.status).toBe(201)
    await sendFile(json.data.uploadUrl, json.data.mime, bytes)

    const { res: ready } = await validate(user, slug, json.data.id)

    expect(ready.status).toBe(400)
    const listed = await list(user, slug)
    expect(listed.data.map((m) => m.id)).not.toContain(json.data.id)
    expect(listed.meta.used).toBe(0) // réservation effacée avec le fichier
  })

  it("400 — validation sans que le fichier ait été envoyé", async () => {
    const { json } = await reserve(user, slug, { name: PNG.name, mime: PNG.mime, size: PNG.bytes.length })

    const { res: ready } = await validate(user, slug, json.data.id)

    expect(ready.status).toBe(400)
    expect((await list(user, slug)).data).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------------------

describe("PUT /api/story/{slug} — blocs de médias (règle d'intégrité 7)", () => {
  let user: TestUser
  let slug: string
  let otherSlug: string
  let image: Media
  let sound: Media
  let otherImage: Media

  beforeAll(async () => {
    user = await createTestUser("mediagraph")
    slug = await createStory(user, "Graphe")
    otherSlug = await createStory(user, "Voisine")
    image = await uploadReady(user, slug, PNG)
    sound = await uploadReady(user, slug, MP3)
    otherImage = await uploadReady(user, otherSlug, PNG)
  })

  /** Aucun des PUT refusés ci-dessus n'a modifié le graphe : il est resté celui d'une histoire neuve (Début seul, pas de page). */
  const graphUnchanged = async () => expect((await readStory(user, slug)).graph.nodes.map((n) => n.id)).toEqual(["start"])

  it("400 — bloc image qui cite un média inconnu", async () => {
    const { res } = await putGraph(user, slug, graphWithBlocks([imageBlock("b1", "0b5c1c0e-6f0a-4d0e-9d57-4f6f3c1d2a11")]))
    expect(res.status).toBe(400)
  })

  it("400 — bloc qui cite un média d'une autre histoire (seul un média de l'histoire est accepté)", async () => {
    const { res } = await putGraph(user, slug, graphWithBlocks([imageBlock("b1", otherImage.id)]))
    expect(res.status).toBe(400)
  })

  it("400 — bloc qui cite un média réservé mais pas encore validé", async () => {
    const { json } = await reserve(user, slug, { name: "attente.png", mime: "image/png", size: 100 })
    const { res } = await putGraph(user, slug, graphWithBlocks([imageBlock("b1", json.data.id)]))
    expect(res.status).toBe(400)
  })

  it("400 — bloc son qui cite une image (et bloc image qui cite un son) : le type doit correspondre", async () => {
    expect((await putGraph(user, slug, graphWithBlocks([soundBlock("b1", image.id)]))).res.status).toBe(400)
    expect((await putGraph(user, slug, graphWithBlocks([imageBlock("b1", sound.id)]))).res.status).toBe(400)
  })

  it("400 — ancien bloc image à URL externe", async () => {
    const legacy = { id: "b1", type: "image", src: "https://exemple.fr/i.png", alt: "Un phare" }
    const { res } = await putGraph(user, slug, graphWithBlocks([legacy]))
    expect(res.status).toBe(400)
    await graphUnchanged()
  })

  it("409 — publier avec une image sans texte alternatif ; 200 une fois le texte alternatif renseigné", async () => {
    const refused = await putGraph(user, slug, graphWithBlocks([imageBlock("b1", image.id, "  ")]), "published")
    expect(refused.res.status).toBe(409)
    expect((await readStory(user, slug)).status).toBe("draft")

    const accepted = await putGraph(user, slug, graphWithBlocks([imageBlock("b1", image.id, "Un phare")]), "published")
    expect(accepted.res.status).toBe(200)
    expect((await readStory(user, slug)).status).toBe("published")
  })

  it("un brouillon avec une image sans texte alternatif se sauvegarde (alerte, pas d'erreur)", async () => {
    const { res } = await putGraph(user, otherSlug, graphWithBlocks([imageBlock("b1", otherImage.id, "")]))
    expect(res.status).toBe(200)
  })
})

// ---------------------------------------------------------------------------------------------------------

describe("Médias — suppression du compte", () => {
  it("DELETE /api/profile/{id} efface les fichiers de ses histoires (l'URL publique ne sert plus rien)", async () => {
    const user = await createTestUser("mediagone")
    const slug = await createStory(user, "Éphémère")
    const image = await uploadReady(user, slug, PNG)
    const sound = await uploadReady(user, slug, MP3)
    expect((await fetch(image.url)).status).toBe(200)
    const profileId = await getProfileIdByUsername(user.username)

    const { res } = await request(`/api/profile/${profileId}`, "DELETE", undefined, user.cookie)
    expect(res.status).toBe(204)

    expect((await fetch(image.url)).status).not.toBe(200)
    expect((await fetch(sound.url)).status).not.toBe(200)
  })
})
