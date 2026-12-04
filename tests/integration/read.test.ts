/**
 * `POST /api/read/{slug}` — lecteur de production (demande PO : « construire le lecteur de production à
 * /read/[slug] » ; ADR 0023). Le moteur tourne côté serveur : le navigateur ne reçoit que la page courante
 * (texte déjà calculé, `{{si}}` résolus, choix avec leur état) et envoie le choix cliqué ; le serveur sauvegarde
 * le marque-page (connecté) ou renvoie un jeton d'état signé (sans compte). Le graphe n'est JAMAIS envoyé.
 *
 * Fixture : `readerGraph()` (tests/helpers/story-graph.ts) — p1 → aiguillage (lanterne ?) → lumiere / ombre → fin e1.
 * Isolation : un utilisateur par test (marque-page propre), une IP par visiteur sans compte (rate limit par IP).
 */

import "dotenv/config"
import { beforeAll, describe, expect, it } from "vitest"
import { createTestUser, post, type TestUser } from "../helpers/auth"
import { request } from "../helpers/http"
import { setStoryGraph } from "../helpers/db"
import { tinyMp3, tinyPng } from "../helpers/media-files"
import { getBookmark, mustRead, publishStory, randomIp, readStory, tamper, type ReaderPage } from "../helpers/read"
import {
  READER,
  graphWithBlocks,
  imageBlock,
  otherPublishableGraph,
  publishableGraph,
  readerGraph,
  routerNode,
  routeEdge,
  nextEdge,
  graphOf,
  startNode,
  soundBlock,
  stopAmbienceBlock,
  textBlock,
} from "../helpers/story-graph"

/** Limite des lectures par minute (`RATE_LIMIT_READING`, défaut 120). */
const READ_LIMIT = Number(process.env.RATE_LIMIT_READING ?? 120)

const choiceIds = (page: ReaderPage) => page.choices.map((choice) => choice.id)
const bodyOf = (page: ReaderPage) => (page.node.blocks[0] as { text: string }).text

/** Valeurs de variables d'un état initial (par id de variable), telles que le marque-page les garde. */
const INITIAL_VALUES = { v_courage: 0, v_lanterne: false, v_cle: false, v_nom: "Mara" }

/** Deux auteurs : la création d'histoires est limitée à 10/h/utilisateur. */
let author: TestUser
let authorB: TestUser
let main: { slug: string; id: number }

beforeAll(async () => {
  author = await createTestUser("readauthor")
  authorB = await createTestUser("readauthorb")
  main = await publishStory(author, "Lecture principale", readerGraph())
})

// -------------------------------------------------------------------------------------------------- accès

describe("POST /api/read/{slug} — accès et validation", () => {
  it("400 — slug malformé", async () => {
    const { res } = await readStory("INVALIDE")
    expect(res.status).toBe(400)
  })

  it.each([
    ["choice qui n'est pas une chaîne", { choice: 3 }],
    ["restart qui n'est pas un booléen", { restart: "oui" }],
    ["state qui n'est pas une chaîne", { state: 42 }],
  ])("400 — corps invalide : %s", async (_label, body) => {
    const { res } = await readStory(main.slug, body)
    expect(res.status).toBe(400)
  })

  it("400 — corps qui n'est pas du JSON", async () => {
    const { res } = await readStory(main.slug, {}, { raw: "pas du json" })
    expect(res.status).toBe(400)
  })

  it("404 — histoire inconnue", async () => {
    const { res } = await readStory("inexistant-x4f9k2")
    expect(res.status).toBe(404)
  })

  it("404 — brouillon, même pour son auteur (il teste par le studio, pas par le lecteur)", async () => {
    const { json } = await post("/api/story", { title: `Brouillon ${Date.now()}` }, author.cookie)
    const slug = json.data.slug as string

    const { res } = await readStory(slug, {}, { cookie: author.cookie })
    expect(res.status).toBe(404)
    expect((await readStory(slug)).res.status).toBe(404)
  })

  it("404 — histoire archivée", async () => {
    const archived = await publishStory(author, "Archivée", publishableGraph())
    expect((await readStory(archived.slug)).res.status).toBe(200) // garde-fou : lisible avant l'archivage

    const { res: deleted } = await request(`/api/story/${archived.slug}`, "DELETE", undefined, author.cookie)
    expect(deleted.status).toBe(204)

    expect((await readStory(archived.slug)).res.status).toBe(404)
  })
})

// -------------------------------------------------------------------------------------------------- page

describe("POST /api/read/{slug} — la page renvoyée", () => {
  it("première lecture sans compte : la première page, texte calculé, choix avec leur état, variables visibles, jeton", async () => {
    const { res, page } = await readStory(main.slug)
    expect(res.status).toBe(200)

    // Texte déjà calculé : {{nom}} remplacé, {{si lanterne}} résolu (lanterne = non → « Il fait sombre. »)
    expect(page!.node).toEqual({
      id: "p1",
      type: "page",
      title: "Le phare", // showTitle = true
      kind: null,
      blocks: [{ type: "text", text: READER.texts.p1Dark }],
    })
    // Choix triés par `order` ; verrouillé avec sa condition lisible ; masqué (« Passage secret ») absent
    expect(page!.choices).toEqual([
      { id: "c_entrer", label: "Entrer", status: "available", reason: null },
      { id: "c_lanterne", label: "Prendre la lanterne", status: "available", reason: null },
      { id: "c_force", label: "Forcer la porte", status: "locked", reason: "courage ≥ 5" },
    ])
    // Variables visibles seulement (« lanterne » est cachée), dans l'ordre du graphe, valeurs formatées
    expect(page!.variables).toEqual([
      { name: "courage", value: "0" },
      { name: "clé", value: "non" },
      { name: "nom", value: "Mara" },
    ])
    expect(typeof page!.state).toBe("string")
    expect(page!.state).not.toBe("")
  })

  it("un choix mène à la page suivante : effets appliqués, aiguillage traversé avec les variables APRÈS effets, titre masqué si showTitle = false", async () => {
    const first = await mustRead(main.slug)

    // « Prendre la lanterne » : lanterne = oui, courage +1 → l'aiguillage choisit « lumiere »
    const lit = await mustRead(main.slug, { state: first.state!, choice: "c_lanterne" })
    expect(lit.node).toEqual({
      id: "lumiere",
      type: "page",
      title: null, // showTitle = false : le titre n'est qu'un repère de l'auteur
      kind: null,
      blocks: [{ type: "text", text: READER.texts.lumiere }],
    })
    expect(lit.choices.map((choice) => [choice.id, choice.label, choice.status])).toEqual([
      ["c_monter_l", "Monter", "available"],
      ["c_redescendre_l", "Redescendre", "available"],
    ])
    expect(lit.variables).toEqual([
      { name: "courage", value: "1" },
      { name: "clé", value: "non" },
      { name: "nom", value: "Mara" },
    ])
    expect(lit.state).not.toBe(first.state)

    // « Entrer » : aucune lanterne → l'aiguillage prend la sortie « sinon » (« ombre »)
    const dark = await mustRead(main.slug, { state: first.state!, choice: "c_entrer" })
    expect(dark.node.id).toBe("ombre")
    expect(bodyOf(dark)).toBe(READER.texts.ombre)
  })

  it("choix unique : une fois pris, il disparaît de la page, et le texte conditionnel suit la variable", async () => {
    const first = await mustRead(main.slug)
    const lit = await mustRead(main.slug, { state: first.state!, choice: "c_lanterne" })

    const back = await mustRead(main.slug, { state: lit.state!, choice: "c_redescendre_l" })

    expect(back.node.id).toBe("p1")
    expect(bodyOf(back)).toBe(READER.texts.p1Lit) // {{si lanterne}} → branche « La lanterne brille. »
    expect(choiceIds(back)).toEqual(["c_entrer", "c_force"]) // « Prendre la lanterne » (unique) a disparu
    expect(back.variables[0]).toEqual({ name: "courage", value: "1" }) // les variables suivent la lecture
  })

  it("fin : badge de nature, titre, blocs, aucun choix, variables, jeton", async () => {
    const first = await mustRead(main.slug)
    const dark = await mustRead(main.slug, { state: first.state!, choice: "c_entrer" })

    const end = await mustRead(main.slug, { state: dark.state!, choice: "c_monter_o" })

    expect(end.node).toEqual({
      id: "e1",
      type: "end",
      title: "La lumière", // le titre d'une fin est toujours renvoyé
      kind: "victory",
      blocks: [{ type: "text", text: READER.texts.end }],
    })
    expect(end.choices).toEqual([])
    expect(end.variables[0]).toEqual({ name: "courage", value: "1" })
    expect(typeof end.state).toBe("string")
    // La fin est une position de lecture : le jeton la rouvre
    expect((await mustRead(main.slug, { state: end.state! })).node.id).toBe("e1")
  })
})

// -------------------------------------------------------------------------------------------------- choix refusés

describe("POST /api/read/{slug} — choix indisponible : 409, rien n'est sauvegardé", () => {
  it.each([
    ["choix inconnu", "fantome"],
    ["choix verrouillé (courage ≥ 5)", "c_force"],
    ["choix masqué (condition non remplie)", "c_secret"],
    ["choix d'une autre page", "c_monter_l"],
  ])("sans compte — %s", async (_label, choice) => {
    const first = await mustRead(main.slug)
    const { res } = await readStory(main.slug, { state: first.state!, choice })
    expect(res.status).toBe(409)
  })

  it("sans compte — choix unique déjà pris", async () => {
    const first = await mustRead(main.slug)
    const lit = await mustRead(main.slug, { state: first.state!, choice: "c_lanterne" })
    const back = await mustRead(main.slug, { state: lit.state!, choice: "c_redescendre_l" })

    const { res } = await readStory(main.slug, { state: back.state!, choice: "c_lanterne" })
    expect(res.status).toBe(409)
  })

  it("connecté — le marque-page reste celui d'avant le choix refusé", async () => {
    const reader = await createTestUser("readrefuse")
    await mustRead(main.slug, {}, { cookie: reader.cookie })

    const { res } = await readStory(main.slug, { choice: "c_force" }, { cookie: reader.cookie })

    expect(res.status).toBe(409)
    expect(await getBookmark(reader, main.slug)).toMatchObject({ nodeId: "p1", variables: INITIAL_VALUES, taken: [] })
  })

  it("409 — histoire impossible à lire (boucle d'aiguillages sans page)", async () => {
    const broken = await publishStory(authorB, "Boucle", publishableGraph())
    // Injectée en base : l'API de publication refuserait ce graphe, le lecteur doit pourtant répondre proprement
    await setStoryGraph(
      broken.slug,
      graphOf(
        [startNode(), routerNode("r1"), routerNode("r2")],
        [nextEdge("n1", "start", "r1"), routeEdge("a", "r1", "r2", { default: true }), routeEdge("b", "r2", "r1", { default: true })],
      ),
    )

    const { res } = await readStory(broken.slug)
    expect(res.status).toBe(409)
  })
})

// -------------------------------------------------------------------------------------------------- connecté

describe("POST /api/read/{slug} — connecté : le marque-page", () => {
  it("chaque lecture sauvegarde : ouverture (page 1), choix (nœud, valeurs par id, choix uniques), reprise sans jeton, jeton absent de la réponse", async () => {
    const reader = await createTestUser("readbook")
    expect(await getBookmark(reader, main.slug)).toBeNull()

    // Ouverture : la première page est déjà le marque-page
    const first = await mustRead(main.slug, {}, { cookie: reader.cookie })
    expect(first.node.id).toBe("p1")
    expect(first.state).toBeNull() // pas de jeton pour un compte : le serveur garde l'état
    expect(await getBookmark(reader, main.slug)).toMatchObject({ nodeId: "p1", variables: INITIAL_VALUES, taken: [] })

    // Choix : nœud, valeurs (par id, y compris la variable cachée) et choix uniques pris
    const lit = await mustRead(main.slug, { choice: "c_lanterne" }, { cookie: reader.cookie })
    expect(lit.node.id).toBe("lumiere")
    expect(lit.state).toBeNull()
    const saved = await getBookmark(reader, main.slug)
    expect(saved).toMatchObject({ nodeId: "lumiere", taken: ["c_lanterne"] })
    expect(saved!.variables).toEqual({ v_courage: 1, v_lanterne: true, v_cle: false, v_nom: "Mara" })

    // Reprise : sans corps, le serveur rouvre le marque-page (page, choix et variables comme avant)
    const reopened = await mustRead(main.slug, {}, { cookie: reader.cookie })
    expect(reopened.node.id).toBe("lumiere")
    expect(reopened.variables[0]).toEqual({ name: "courage", value: "1" })
    expect(choiceIds(reopened)).toEqual(["c_monter_l", "c_redescendre_l"])
  })

  it("le marque-page d'un compte ne dépend pas d'un autre : chacun reprend là où il en était", async () => {
    const ana = await createTestUser("readana")
    const bob = await createTestUser("readbob")
    await mustRead(main.slug, {}, { cookie: ana.cookie })
    await mustRead(main.slug, { choice: "c_entrer" }, { cookie: ana.cookie }) // Ana à « ombre »
    await mustRead(main.slug, {}, { cookie: bob.cookie }) // Bob à « p1 »

    expect((await mustRead(main.slug, {}, { cookie: ana.cookie })).node.id).toBe("ombre")
    expect((await mustRead(main.slug, {}, { cookie: bob.cookie })).node.id).toBe("p1")
  })

  it("« recommencer » : retour à la première page, marque-page remis au début (valeurs initiales, choix uniques effacés)", async () => {
    const reader = await createTestUser("readrestart")
    await mustRead(main.slug, {}, { cookie: reader.cookie })
    await mustRead(main.slug, { choice: "c_lanterne" }, { cookie: reader.cookie })

    const again = await mustRead(main.slug, { restart: true }, { cookie: reader.cookie })

    expect(again.node.id).toBe("p1")
    expect(bodyOf(again)).toBe(READER.texts.p1Dark)
    expect(choiceIds(again)).toContain("c_lanterne") // le choix unique est de nouveau proposé
    expect(await getBookmark(reader, main.slug)).toMatchObject({ nodeId: "p1", variables: INITIAL_VALUES, taken: [] })
  })

  it("la dernière histoire lue remonte en tête de la bibliothèque (updatedAt = maintenant à chaque lecture)", async () => {
    const reader = await createTestUser("readorder")
    const other = await publishStory(author, "Seconde lecture", publishableGraph())

    await mustRead(main.slug, {}, { cookie: reader.cookie })
    await mustRead(other.slug, {}, { cookie: reader.cookie })
    const { json: before } = await request("/api/bookmark", "GET", undefined, reader.cookie)
    expect((before.data as { slug: string }[]).map((item) => item.slug)).toEqual([other.slug, main.slug])

    await mustRead(main.slug, {}, { cookie: reader.cookie }) // simple réouverture

    const { json: after } = await request("/api/bookmark", "GET", undefined, reader.cookie)
    expect((after.data as { slug: string }[]).map((item) => item.slug)).toEqual([main.slug, other.slug])
  })
})

// -------------------------------------------------------------------------------------------------- jeton

describe("POST /api/read/{slug} — jeton d'état (visiteur sans compte) et adoption à la connexion", () => {
  it("un jeton falsifié, illisible ou d'une AUTRE histoire est ignoré : lecture depuis le début, jamais d'erreur", async () => {
    // Même graphe dans deux histoires : un jeton de l'une ne doit pas être accepté par l'autre
    const twin = await publishStory(author, "Jumelle", readerGraph())
    const first = await mustRead(main.slug)
    const lit = await mustRead(main.slug, { state: first.state!, choice: "c_lanterne" }) // jeton à « lumiere »
    const twinFirst = await mustRead(twin.slug)
    const twinLit = await mustRead(twin.slug, { state: twinFirst.state!, choice: "c_lanterne" })
    expect((await mustRead(main.slug, { state: lit.state! })).node.id).toBe("lumiere") // garde-fou : le vrai jeton fonctionne

    for (const [label, state] of [
      ["falsifié", tamper(lit.state!)],
      ["illisible", "n'importe quoi"],
      ["d'une autre histoire", twinLit.state!],
    ] as const) {
      const page = await mustRead(main.slug, { state })
      expect(page.node.id, `jeton ${label}`).toBe("p1")
    }
  })

  it("« recommencer » ignore le jeton", async () => {
    const first = await mustRead(main.slug)
    const lit = await mustRead(main.slug, { state: first.state!, choice: "c_lanterne" })

    const page = await mustRead(main.slug, { state: lit.state!, restart: true })

    expect(page.node.id).toBe("p1")
    expect(choiceIds(page)).toContain("c_lanterne")
  })

  it("connexion en cours de lecture : sans marque-page, la progression du navigateur (jeton) devient celui du compte", async () => {
    const first = await mustRead(main.slug)
    const lit = await mustRead(main.slug, { state: first.state!, choice: "c_lanterne" }) // visiteur à « lumiere »
    const reader = await createTestUser("readadopt")
    expect(await getBookmark(reader, main.slug)).toBeNull()

    const page = await mustRead(main.slug, { state: lit.state! }, { cookie: reader.cookie })

    expect(page.node.id).toBe("lumiere")
    expect(page.state).toBeNull()
    expect(await getBookmark(reader, main.slug)).toMatchObject({
      nodeId: "lumiere",
      variables: { v_courage: 1, v_lanterne: true, v_cle: false, v_nom: "Mara" },
      taken: ["c_lanterne"],
    })
  })

  it("connexion : le choix s'applique à la progression adoptée", async () => {
    const first = await mustRead(main.slug)
    const lit = await mustRead(main.slug, { state: first.state!, choice: "c_lanterne" })
    const reader = await createTestUser("readadoptchoice")

    const page = await mustRead(main.slug, { state: lit.state!, choice: "c_monter_l" }, { cookie: reader.cookie })

    expect(page.node.id).toBe("e1")
    expect(await getBookmark(reader, main.slug)).toMatchObject({ nodeId: "e1", taken: ["c_lanterne"] })
  })

  it("connexion : un compte qui a DÉJÀ un marque-page garde le sien (le jeton du navigateur est ignoré)", async () => {
    const reader = await createTestUser("readkeep")
    await mustRead(main.slug, {}, { cookie: reader.cookie })
    await mustRead(main.slug, { choice: "c_entrer" }, { cookie: reader.cookie }) // compte à « ombre »
    const first = await mustRead(main.slug)
    const lit = await mustRead(main.slug, { state: first.state!, choice: "c_lanterne" }) // navigateur à « lumiere »

    const page = await mustRead(main.slug, { state: lit.state! }, { cookie: reader.cookie })

    expect(page.node.id).toBe("ombre")
    expect(await getBookmark(reader, main.slug)).toMatchObject({ nodeId: "ombre", taken: [] })
  })

  it("« recommencer » ignore aussi le marque-page : retour au début, marque-page remis au début", async () => {
    const reader = await createTestUser("readrestarttoken")
    await mustRead(main.slug, {}, { cookie: reader.cookie })
    await mustRead(main.slug, { choice: "c_entrer" }, { cookie: reader.cookie })
    const first = await mustRead(main.slug)
    const lit = await mustRead(main.slug, { state: first.state!, choice: "c_lanterne" })

    const page = await mustRead(main.slug, { state: lit.state!, restart: true }, { cookie: reader.cookie })

    expect(page.node.id).toBe("p1")
    expect(await getBookmark(reader, main.slug)).toMatchObject({ nodeId: "p1", taken: [] })
  })

  it("connecté avec un jeton invalide : ignoré (début), pas d'erreur", async () => {
    const reader = await createTestUser("readbadtoken")
    const page = await mustRead(main.slug, { state: "jeton-bidon" }, { cookie: reader.cookie })
    expect(page.node.id).toBe("p1")
  })
})

// -------------------------------------------------------------------------------------------------- fuites

describe("POST /api/read/{slug} — aucune fuite du graphe", () => {
  it("la réponse ne contient que la page courante : ni graphe, ni autre page, ni choix masqué, ni variable cachée, ni branche non choisie", async () => {
    const { json, page } = await readStory(main.slug)

    // Forme exacte (une clé de plus = une fuite possible)
    expect(Object.keys(json.data).sort()).toEqual(["choices", "node", "state", "variables"])
    expect(Object.keys(page!.node).sort()).toEqual(["blocks", "id", "kind", "title", "type"])
    page!.choices.forEach((choice) => expect(Object.keys(choice).sort()).toEqual(["id", "label", "reason", "status"]))
    page!.variables.forEach((entry) => expect(Object.keys(entry).sort()).toEqual(["name", "value"]))

    const raw = JSON.stringify(json)
    const unreached = [READER.texts.lumiere, READER.texts.ombre, READER.texts.end, "Passage secret", "La lanterne brille", "{{", "{{si"]
    unreached.forEach((text) => expect(raw, `« ${text} » ne doit pas être dans la réponse`).not.toContain(text))
    ;["conditions", "whenUnmet", "effects", "edges", "v_lanterne", "v_courage"].forEach((word) => expect(raw).not.toContain(word))
    // La variable cachée n'est pas listée
    expect(page!.variables.map((entry) => entry.name)).not.toContain("lanterne")
  })

  it("le jeton est opaque : il ne contient ni texte, ni identifiant, ni structure du graphe", async () => {
    const first = await mustRead(main.slug)
    const lit = await mustRead(main.slug, { state: first.state!, choice: "c_lanterne" })

    for (const token of [first.state!, lit.state!]) {
      // Jeton lu tel quel puis décodé (chaque segment « . » en base64 / base64url), au cas où il embarquerait du JSON
      const decoded = token.split(".").flatMap((part) => [Buffer.from(part, "base64url").toString("utf8"), Buffer.from(part, "base64").toString("utf8")])
      const everything = [token, ...decoded].join("\n")
      const graphWords = [READER.texts.lumiere, READER.texts.ombre, READER.texts.end, "Passage secret", "Prendre la lanterne", "whenUnmet", "edges", "route"]
      graphWords.forEach((word) => expect(everything).not.toContain(word))
      expect(token.length).toBeLessThan(2000)
    }
  })

  it("la page d'une fin ne laisse apparaître que ses propres blocs", async () => {
    const first = await mustRead(main.slug)
    const dark = await mustRead(main.slug, { state: first.state!, choice: "c_entrer" })
    const end = await mustRead(main.slug, { state: dark.state!, choice: "c_monter_o" })

    const raw = JSON.stringify(end)
    expect(raw).not.toContain(READER.texts.ombre)
    expect(raw).not.toContain(READER.texts.p1Dark)
  })
})

// -------------------------------------------------------------------------------------------------- médias

describe("POST /api/read/{slug} — blocs image et son", () => {
  /** Téléverse un média (3 étapes) dans la médiathèque de l'histoire et renvoie son id et son URL publique. */
  async function uploadMedia(slug: string, name: string, mime: string, bytes: Uint8Array) {
    const { res, json } = await post(`/api/story/${slug}/media`, { name, mime, size: bytes.length }, authorB.cookie)
    expect(res.status, `POST /api/story/${slug}/media « ${name} »`).toBe(201)
    const sent = await fetch(json.data.uploadUrl, { method: "PUT", headers: { "Content-Type": json.data.mime }, body: Buffer.from(bytes) })
    expect(sent.ok, `envoi de « ${name} » → ${sent.status}`).toBe(true)
    const { res: ready, json: readyJson } = await request(`/api/story/${slug}/media/${json.data.id}`, "PUT", { status: "ready" }, authorB.cookie)
    expect(ready.status).toBe(200)
    return { id: json.data.id as string, url: readyJson.data.url as string }
  }

  it("image (URL publique + texte alternatif), son (type, boucle) et « arrêter l'ambiance » : tels que l'auteur les a placés, dans l'ordre", async () => {
    const story = await publishStory(authorB, "Médias", publishableGraph())
    const png = await uploadMedia(story.slug, "phare.png", "image/png", tinyPng())
    const mp3 = await uploadMedia(story.slug, "vagues.mp3", "audio/mpeg", tinyMp3())
    const graph = graphWithBlocks([
      textBlock("b1", "Avant."),
      imageBlock("b2", png.id, "Un phare sous la pluie"),
      soundBlock("b3", mp3.id, "ambience", true),
      soundBlock("b4", mp3.id, "effect", false),
      stopAmbienceBlock("b5"),
      textBlock("b6", "Après."),
    ])
    const { res } = await request(`/api/story/${story.slug}`, "PUT", { graph }, authorB.cookie)
    expect(res.status).toBe(200)

    const page = await mustRead(story.slug)

    expect(page.node.blocks).toEqual([
      { type: "text", text: "Avant." },
      { type: "image", url: png.url, alt: "Un phare sous la pluie" },
      { type: "sound", url: mp3.url, mode: "ambience", loop: true },
      { type: "sound", url: mp3.url, mode: "effect", loop: false },
      { type: "stop-ambience" },
      { type: "text", text: "Après." },
    ])
  })

  it("un bloc image ou son dont le média n'existe plus est absent (le lecteur n'affiche jamais un média cassé)", async () => {
    const story = await publishStory(authorB, "Médias disparus", publishableGraph())
    const ghost = "00000000-0000-4000-8000-000000000000"
    // Injecté en base : l'API refuse un bloc qui cite un média inconnu
    await setStoryGraph(
      story.slug,
      graphWithBlocks([textBlock("b1", "Avant."), imageBlock("b2", ghost), soundBlock("b3", ghost, "ambience", true), stopAmbienceBlock("b4"), textBlock("b5", "Après.")]),
    )

    const page = await mustRead(story.slug)

    expect(page.node.blocks).toEqual([{ type: "text", text: "Avant." }, { type: "stop-ambience" }, { type: "text", text: "Après." }])
  })
})

// -------------------------------------------------------------------------------------------------- graphe modifié

describe("POST /api/read/{slug} — histoire modifiée par l'auteur après une lecture", () => {
  it("le marque-page d'une page qui n'existe plus : retour au début de l'histoire modifiée (pas d'erreur)", async () => {
    const story = await publishStory(authorB, "Modifiée", readerGraph())
    const reader = await createTestUser("readchanged")
    await mustRead(story.slug, {}, { cookie: reader.cookie })
    await mustRead(story.slug, { choice: "c_lanterne" }, { cookie: reader.cookie }) // lecteur à « lumiere »
    const { res } = await request(`/api/story/${story.slug}`, "PUT", { graph: otherPublishableGraph() }, authorB.cookie)
    expect(res.status).toBe(200)

    const page = await mustRead(story.slug, {}, { cookie: reader.cookie })

    expect(page.node.id).toBe("intro") // première page du nouveau graphe
    expect(await getBookmark(reader, story.slug)).toMatchObject({ nodeId: "intro" })
  })
})

// -------------------------------------------------------------------------------------------------- rate limit

describe("POST /api/read/{slug} — rate limit", () => {
  /** Envoie `count` lectures par lots (le compteur est atomique côté serveur) et renvoie leurs statuts. */
  async function burst(count: number, send: () => Promise<{ res: Response }>) {
    const statuses: number[] = []
    for (let sent = 0; sent < count; sent += 20) {
      const batch = await Promise.all(Array.from({ length: Math.min(20, count - sent) }, send))
      statuses.push(...batch.map(({ res }) => res.status))
    }
    return statuses
  }

  it("429 + Retry-After au-delà de la limite par minute — sans compte, par IP", async () => {
    const ip = randomIp() // IP dédiée : ne pollue le compteur d'aucun autre test
    const statuses = await burst(READ_LIMIT, () => readStory(main.slug, {}, { ip }))
    expect(statuses.every((status) => status === 200)).toBe(true)

    const { res } = await readStory(main.slug, {}, { ip })

    expect(res.status).toBe(429)
    expect(res.headers.get("retry-after")).not.toBeNull()
    // Une autre IP n'est pas touchée
    expect((await readStory(main.slug)).res.status).toBe(200)
  }, 120_000)

  it("429 + Retry-After — connecté, par utilisateur", async () => {
    const reader = await createTestUser("readlimit")
    const statuses = await burst(READ_LIMIT, () => readStory(main.slug, {}, { cookie: reader.cookie }))
    expect(statuses.every((status) => status === 200)).toBe(true)

    const { res } = await readStory(main.slug, {}, { cookie: reader.cookie })

    expect(res.status).toBe(429)
    expect(res.headers.get("retry-after")).not.toBeNull()
  }, 120_000)
})
