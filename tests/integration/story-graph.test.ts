/**
 * Graphe d'une histoire côté API (docs/STORY-GRAPH.md).
 * Décisions PO 2026-12-04 : une nouvelle histoire ne contient que le Début ; un graphe mal formé est
 * refusé (400) ; les diagnostics bloquent la publication (409) : une histoire ne peut ni devenir ni rester
 * publiée tant qu'il en reste, mais un brouillon incomplet se sauvegarde, et dépublier reste possible.
 * Rate limit de création : 10 histoires/h/utilisateur → un utilisateur par describe.
 */

import { beforeAll, describe, expect, it } from "vitest"
import { createTestUser, post, type TestUser } from "../helpers/auth"
import { request } from "../helpers/http"
import { getProfileIdByUsername, insertLegacyDraft } from "../helpers/db"
import {
  choiceEdge,
  endNode,
  graphOf,
  incompleteGraph,
  nextEdge,
  otherPublishableGraph,
  pageNode,
  publishableGraph,
  startNode,
  startOnlyGraph,
  variable,
  type Json,
} from "../helpers/story-graph"

/** Crée une histoire (brouillon, graphe initial) et renvoie son slug. */
async function createStory(user: TestUser, label: string): Promise<string> {
  const { res, json } = await post("/api/story", { title: `${label} ${user.username}` }, user.cookie)
  expect(res.status, `POST /api/story « ${label} »`).toBe(201)
  return json.data.slug as string
}

/** Relit l'histoire (graphe inclus) comme son auteur. */
async function read(user: TestUser, slug: string) {
  const { res, json } = await request(`/api/story/${slug}?withGraph=true`, "GET", undefined, user.cookie)
  expect(res.status, `GET /api/story/${slug}?withGraph=true`).toBe(200)
  return json.data as { status: string; graph: unknown }
}

const put = (user: TestUser, slug: string, body: Json) => request(`/api/story/${slug}`, "PUT", body, user.cookie)

describe("POST /api/story — graphe initial", () => {
  let user: TestUser

  beforeAll(async () => {
    user = await createTestUser("sgcreate")
  })

  it("201 — une nouvelle histoire ne contient que le nœud Début (aucune arête, aucune variable)", async () => {
    const slug = await createStory(user, "Neuve")
    const story = await read(user, slug)
    expect(story.status).toBe("draft")
    expect(story.graph).toEqual(startOnlyGraph())
  })
})

describe("PUT /api/story/{slug} — graphe mal formé", () => {
  let user: TestUser
  let slug: string

  beforeAll(async () => {
    user = await createTestUser("sgmalformed")
    slug = await createStory(user, "Cible")
  })

  const twoStarts = graphOf([startNode("start"), startNode("start2")])
  const edgeToUnknown = graphOf([startNode(), pageNode("p1")], [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "fantome")])
  const effectOnUnknownVariable = graphOf(
    [startNode(), pageNode("p1"), endNode("e1")],
    [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1", { effects: [{ var: "inconnue", op: "=", value: 1 }] })],
  )
  const effectWrongType = graphOf(
    [startNode(), pageNode("p1"), endNode("e1")],
    [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1", { effects: [{ var: "v1", op: "+=", value: 1 }] })],
    [variable("v1", "nom", "text", "")],
  )

  it.each([
    ["deux nœuds Début", twoStarts],
    ["une arête vers un nœud inexistant", edgeToUnknown],
    ["un effet sur une variable inconnue", effectOnUnknownVariable],
    ["un effet de mauvais type pour la variable", effectWrongType],
    ["un ancien graphe vide `{}`", {}],
  ])("400 — refuse %s, le graphe stocké reste inchangé", async (_name, graph) => {
    const { res, json } = await put(user, slug, { graph })
    expect(res.status).toBe(400)
    expect(json.status).toBe(400) // problem+json
    expect((await read(user, slug)).graph).toEqual(startOnlyGraph())
  })
})

describe("PUT /api/story/{slug} — brouillon", () => {
  let user: TestUser

  beforeAll(async () => {
    user = await createTestUser("sgdraft")
  })

  it("200 — enregistre un graphe incomplet et le renvoie sans les clés inconnues (ex. `selected` de xyflow)", async () => {
    const slug = await createStory(user, "Incomplet")
    const graph = incompleteGraph() as { nodes: Json[] } & Json
    graph.nodes[1] = { ...graph.nodes[1], selected: true }

    const { res, json } = await put(user, slug, { graph })
    expect(res.status).toBe(200)
    expect(json.data.graph).toEqual(incompleteGraph())

    const story = await read(user, slug)
    expect(story.status).toBe("draft")
    expect(story.graph).toEqual(incompleteGraph())
  })

  it("409 — publier une histoire neuve (Début non relié) est refusé, elle reste en brouillon", async () => {
    const slug = await createStory(user, "Neuve à publier")
    const { res, json } = await put(user, slug, { status: "published" })
    expect(res.status).toBe(409)
    expect(json.status).toBe(409) // problem+json
    expect((await read(user, slug)).status).toBe("draft")
  })

  it("409 — publier un graphe qui a des diagnostics (page sans sortie) est refusé", async () => {
    const slug = await createStory(user, "Page sans sortie")
    const { res } = await put(user, slug, { graph: incompleteGraph() })
    expect(res.status).toBe(200)

    const { res: publish } = await put(user, slug, { status: "published" })
    expect(publish.status).toBe(409)
    expect((await read(user, slug)).status).toBe("draft")
  })

  it("409 — un graphe `{}` hérité d'avant le moteur n'est pas publiable", async () => {
    const slug = await insertLegacyDraft(await getProfileIdByUsername(user.username), `Héritée ${user.username}`)
    const { res } = await put(user, slug, { status: "published" })
    expect(res.status).toBe(409)
  })

  it("404 — publier l'histoire d'un autre auteur reste un 404 (aucune fuite sur son contenu)", async () => {
    const slug = await createStory(user, "Pas à toi")
    const intrus = await createTestUser("sgintrus")
    const { res } = await put(intrus, slug, { status: "published" })
    expect(res.status).toBe(404)
  })
})

describe("PUT /api/story/{slug} — publication", () => {
  let user: TestUser
  let slug: string

  beforeAll(async () => {
    user = await createTestUser("sgpublish")
    slug = await createStory(user, "Publiable")
  })

  it("200 — publie quand le graphe envoyé dans la même requête est publiable", async () => {
    const { res, json } = await put(user, slug, { graph: publishableGraph(), status: "published" })
    expect(res.status).toBe(200)
    expect(json.data.status).toBe("published")

    const story = await read(user, slug)
    expect(story.status).toBe("published")
    expect(story.graph).toEqual(publishableGraph())
  })

  it("200 — modifier un autre champ d'une histoire publiée ne touche pas à son graphe", async () => {
    const { res } = await put(user, slug, { blurb: "Une quatrième de couverture" })
    expect(res.status).toBe(200)
    expect((await read(user, slug)).graph).toEqual(publishableGraph())
  })

  it("200 — remplacer le graphe d'une histoire publiée par un autre graphe publiable", async () => {
    const { res } = await put(user, slug, { graph: otherPublishableGraph() })
    expect(res.status).toBe(200)
    const story = await read(user, slug)
    expect(story.status).toBe("published")
    expect(story.graph).toEqual(otherPublishableGraph())
  })

  it("409 — un graphe non publiable est refusé sur une histoire publiée : graphe inchangé, toujours publiée", async () => {
    const { res } = await put(user, slug, { graph: incompleteGraph() })
    expect(res.status).toBe(409)
    const story = await read(user, slug)
    expect(story.status).toBe("published")
    expect(story.graph).toEqual(otherPublishableGraph())
  })

  it("200 — dépublier avec un graphe non publiable reste possible", async () => {
    const { res } = await put(user, slug, { status: "draft", graph: incompleteGraph() })
    expect(res.status).toBe(200)
    const story = await read(user, slug)
    expect(story.status).toBe("draft")
    expect(story.graph).toEqual(incompleteGraph())
  })
})
