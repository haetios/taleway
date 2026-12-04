/**
 * Fonctions d'édition du graphe (`@/story/edit`) : createNode, connect, removeElements.
 * Spécification : docs/STORY-GRAPH.md (format, règles des arêtes) et docs/DESIGN.md §5, « Étape canevas ».
 * Fonctions pures : l'entrée n'est jamais modifiée, le résultat reste bien formé (storyGraphSchema).
 */

import { describe, expect, it } from "vitest"
import { connect, createNode, removeElements } from "@/story/edit"
import type { StoryGraph } from "@/story/format"
import { storyGraphSchema } from "@/story/schema"
import {
  choiceEdge,
  endNode,
  graphOf,
  nextEdge,
  noteNode,
  pageNode,
  publishableGraph,
  routeEdge,
  routerNode,
  startNode,
  startOnlyGraph,
  type Json,
} from "../helpers/story-graph"

const asGraph = (graph: Json) => graph as unknown as StoryGraph
const ID_FORMAT = /^[A-Za-z0-9_-]{1,64}$/
const isValid = (graph: unknown) => storyGraphSchema.safeParse(graph).success

/** Données d'une arête (choix / sortie) : `Json` pour accéder aux champs sans dépendre des types internes. */
const dataOf = (edge: unknown) => (edge as { data: Json }).data
const edgesOf = (graph: StoryGraph | null) => (graph?.edges ?? []) as unknown as Json[]

describe("createNode", () => {
  const at = { x: 120, y: -40 }

  it("page : « Nouvelle page », titre masqué au lecteur, un bloc texte vide, à la position donnée", () => {
    const node = createNode("page", at) as unknown as Json
    expect(node.type).toBe("page")
    expect(node.position).toEqual(at)
    const data = node.data as { title: string; showTitle: boolean; blocks: { id: string; type: string; text: string }[] }
    expect(data.title).toBe("Nouvelle page")
    expect(data.showTitle).toBe(false)
    expect(data.blocks).toHaveLength(1)
    expect(data.blocks[0]).toMatchObject({ type: "text", text: "" })
    expect(data.blocks[0].id).toMatch(ID_FORMAT)
  })

  it("fin : « Nouvelle fin », neutre, sans bloc", () => {
    const node = createNode("end", at) as unknown as Json
    expect(node.type).toBe("end")
    expect(node.position).toEqual(at)
    expect(node.data).toEqual({ title: "Nouvelle fin", kind: "neutral", blocks: [] })
  })

  it("aiguillage : « Aiguillage »", () => {
    const node = createNode("router", at) as unknown as Json
    expect(node.type).toBe("router")
    expect(node.position).toEqual(at)
    expect(node.data).toEqual({ title: "Aiguillage" })
  })

  it("note : texte vide", () => {
    const node = createNode("note", at) as unknown as Json
    expect(node.type).toBe("note")
    expect(node.position).toEqual(at)
    expect(node.data).toEqual({ text: "" })
  })

  it("id neuf à chaque appel et conforme au format (1–64 caractères [A-Za-z0-9_-])", () => {
    const ids = (["page", "end", "router", "note"] as const).flatMap((type) =>
      Array.from({ length: 25 }, () => createNode(type, at).id),
    )
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(ID_FORMAT)
  })

  it("chaque type de nœud créé est accepté par storyGraphSchema une fois ajouté au graphe", () => {
    for (const type of ["page", "end", "router", "note"] as const) {
      const graph = asGraph(startOnlyGraph())
      const next = { ...graph, nodes: [...graph.nodes, createNode(type, at)] }
      expect(isValid(next), type).toBe(true)
    }
  })
})

describe("connect — type d'arête selon la source", () => {
  it("Début → page : arête `next`", () => {
    const graph = asGraph(graphOf([startNode(), pageNode("p1")]))
    const result = connect(graph, "start", "p1")
    expect(result).not.toBeNull()
    const edges = edgesOf(result)
    expect(edges).toHaveLength(1)
    expect(edges[0]).toMatchObject({ type: "next", source: "start", target: "p1" })
    expect(String(edges[0].id)).toMatch(ID_FORMAT)
    expect(isValid(result)).toBe(true)
  })

  it("un nouveau lien du Début remplace l'ancien : une seule arête `next` reste", () => {
    const graph = asGraph(graphOf([startNode(), pageNode("p1"), endNode("e1")], [nextEdge("n1", "start", "p1")]))
    const result = connect(graph, "start", "e1")
    const nexts = edgesOf(result).filter((e) => e.type === "next")
    expect(nexts).toHaveLength(1)
    expect(nexts[0]).toMatchObject({ source: "start", target: "e1" })
    expect(isValid(result)).toBe(true)
  })

  it("page → fin : choix « Nouveau choix », order 0, sans condition ni effet, masqué si non rempli, non unique", () => {
    const graph = asGraph(graphOf([startNode(), pageNode("p1"), endNode("e1")]))
    const result = connect(graph, "p1", "e1")
    const edges = edgesOf(result)
    expect(edges).toHaveLength(1)
    expect(edges[0]).toMatchObject({ type: "choice", source: "p1", target: "e1" })
    expect(dataOf(edges[0])).toEqual({
      label: "Nouveau choix",
      order: 0,
      conditions: [],
      whenUnmet: "hidden",
      once: false,
      effects: [],
    })
    expect(isValid(result)).toBe(true)
  })

  it("`order` d'un choix = nombre de choix déjà sortants de CETTE page (les autres pages ne comptent pas)", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), pageNode("p1"), pageNode("p2"), endNode("e1")],
        [choiceEdge("c1", "p1", "e1", { order: 0 }), choiceEdge("c2", "p1", "p2", { order: 1 }), choiceEdge("c3", "p2", "e1", { order: 0 })],
      ),
    )
    const result = connect(graph, "p1", "e1")
    const added = edgesOf(result).filter((e) => !["c1", "c2", "c3"].includes(String(e.id)))
    expect(added).toHaveLength(1)
    expect(dataOf(added[0]).order).toBe(2)
    expect(isValid(result)).toBe(true)
  })

  it("une page peut se cibler elle-même, et plusieurs choix peuvent relier les deux mêmes nœuds", () => {
    const graph = asGraph(graphOf([startNode(), pageNode("p1")]))
    const loop = connect(graph, "p1", "p1")
    expect(loop).not.toBeNull()
    const twice = connect(loop!, "p1", "p1")
    expect(edgesOf(twice)).toHaveLength(2)
    expect(new Set(edgesOf(twice).map((e) => e.id)).size).toBe(2)
    expect(isValid(twice)).toBe(true)
  })

  it("aiguillage → page : la première sortie est le « sinon » (default: true, order 0, sans condition)", () => {
    const graph = asGraph(graphOf([startNode(), routerNode("r1"), pageNode("p1")]))
    const result = connect(graph, "r1", "p1")
    const edges = edgesOf(result)
    expect(edges).toHaveLength(1)
    expect(edges[0]).toMatchObject({ type: "route", source: "r1", target: "p1" })
    expect(dataOf(edges[0])).toEqual({ order: 0, conditions: [], default: true })
    expect(isValid(result)).toBe(true)
  })

  it("aiguillage sans « sinon » : la nouvelle sortie le devient, même s'il a déjà d'autres sorties (order = nombre de sorties)", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), routerNode("r1"), pageNode("p1"), pageNode("p2")],
        [routeEdge("r-a", "r1", "p1", { order: 0, default: false })],
      ),
    )
    const result = connect(graph, "r1", "p2")
    const added = edgesOf(result).find((e) => e.id !== "r-a")!
    expect(dataOf(added)).toMatchObject({ order: 1, default: true })
    expect(isValid(result)).toBe(true)
  })

  it("aiguillage ayant déjà un « sinon » : la nouvelle sortie n'en est pas un (default: false, order = nombre de sorties)", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), routerNode("r1"), pageNode("p1"), pageNode("p2")],
        [routeEdge("r-a", "r1", "p1", { order: 0, default: true })],
      ),
    )
    const result = connect(graph, "r1", "p2")
    const added = edgesOf(result).find((e) => e.id !== "r-a")!
    expect(dataOf(added)).toMatchObject({ order: 1, default: false, conditions: [] })
    expect(edgesOf(result).filter((e) => dataOf(e).default === true)).toHaveLength(1)
    expect(isValid(result)).toBe(true)
  })

  it("aiguillage → aiguillage et Début → aiguillage sont permis", () => {
    const graph = asGraph(graphOf([startNode(), routerNode("r1"), routerNode("r2")]))
    expect(connect(graph, "r1", "r2")).not.toBeNull()
    expect(connect(graph, "start", "r1")).not.toBeNull()
  })

  it("ids d'arêtes uniques même après plusieurs liens", () => {
    let graph: StoryGraph | null = asGraph(graphOf([startNode(), pageNode("p1"), pageNode("p2"), endNode("e1")]))
    for (const [from, to] of [["start", "p1"], ["p1", "p2"], ["p1", "e1"], ["p2", "e1"], ["p2", "p1"]]) {
      graph = connect(graph!, from, to)
      expect(graph).not.toBeNull()
    }
    const ids = edgesOf(graph).map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(isValid(graph)).toBe(true)
  })
})

describe("connect — liens interdits (null)", () => {
  const graph = asGraph(
    graphOf([startNode(), pageNode("p1"), endNode("e1"), routerNode("r1"), noteNode("note1")]),
  )

  it.each([
    ["rien vers le Début (depuis une page)", "p1", "start"],
    ["rien vers le Début (depuis un aiguillage)", "r1", "start"],
    ["rien vers le Début (depuis lui-même)", "start", "start"],
    ["rien depuis une fin", "e1", "p1"],
    ["rien depuis une fin (vers une autre fin)", "e1", "e1"],
    ["une note n'est jamais source", "note1", "p1"],
    ["une note n'est jamais cible (depuis une page)", "p1", "note1"],
    ["une note n'est jamais cible (depuis le Début)", "start", "note1"],
    ["source inconnue", "inconnu", "p1"],
    ["cible inconnue", "p1", "inconnu"],
  ])("%s → null", (_label, source, target) => {
    expect(connect(graph, source, target)).toBeNull()
  })
})

describe("connect — pureté", () => {
  it("ne modifie pas le graphe reçu et renvoie un nouvel objet", () => {
    const graph = asGraph(publishableGraph())
    const snapshot = structuredClone(graph)
    const result = connect(graph, "p1", "p1")
    expect(result).not.toBeNull()
    expect(result).not.toBe(graph)
    expect(graph).toEqual(snapshot)
  })

  it("un lien refusé ne modifie pas non plus le graphe reçu", () => {
    const graph = asGraph(publishableGraph())
    const snapshot = structuredClone(graph)
    expect(connect(graph, "e1", "p1")).toBeNull()
    expect(graph).toEqual(snapshot)
  })
})

describe("removeElements", () => {
  const sample = () =>
    asGraph(
      graphOf(
        [startNode(), pageNode("p1"), pageNode("p2"), endNode("e1"), noteNode("note1")],
        [
          nextEdge("n1", "start", "p1"),
          choiceEdge("c1", "p1", "p2", { order: 0 }),
          choiceEdge("c2", "p1", "e1", { order: 1 }),
          choiceEdge("c3", "p2", "e1", { order: 0 }),
        ],
      ),
    )
  const ids = (items: { id: string }[]) => items.map((i) => i.id).sort()

  it("retire un nœud et tous ses liens entrants et sortants", () => {
    const result = removeElements(sample(), { nodeIds: ["p2"], edgeIds: [] })
    expect(ids(result.nodes)).toEqual(["e1", "note1", "p1", "start"])
    expect(ids(result.edges)).toEqual(["c2", "n1"]) // c1 (entrant) et c3 (sortant) retirés
    expect(isValid(result)).toBe(true)
  })

  it("retire uniquement les liens listés (les nœuds restent)", () => {
    const result = removeElements(sample(), { nodeIds: [], edgeIds: ["c1", "c3"] })
    expect(result.nodes).toHaveLength(5)
    expect(ids(result.edges)).toEqual(["c2", "n1"])
  })

  it("cumule nœuds et liens listés", () => {
    const result = removeElements(sample(), { nodeIds: ["e1"], edgeIds: ["n1"] })
    expect(ids(result.nodes)).toEqual(["note1", "p1", "p2", "start"])
    expect(ids(result.edges)).toEqual(["c1"]) // c2 et c3 menaient à e1, n1 listé
    expect(isValid(result)).toBe(true)
  })

  it("le Début ne se supprime pas : il est ignoré (ses liens restent)", () => {
    const graph = sample()
    const result = removeElements(graph, { nodeIds: ["start"], edgeIds: [] })
    expect(result).toEqual(graph)
  })

  it("le Début est ignoré mais les autres nœuds listés sont bien retirés", () => {
    const result = removeElements(sample(), { nodeIds: ["start", "p1"], edgeIds: [] })
    expect(ids(result.nodes)).toEqual(["e1", "note1", "p2", "start"])
    expect(ids(result.edges)).toEqual(["c3"])
  })

  it("ids inconnus ignorés ; sélection vide = graphe équivalent", () => {
    const graph = sample()
    expect(removeElements(graph, { nodeIds: ["inconnu"], edgeIds: ["inconnu"] })).toEqual(graph)
    expect(removeElements(graph, { nodeIds: [], edgeIds: [] })).toEqual(graph)
  })

  it("ne modifie pas le graphe reçu", () => {
    const graph = sample()
    const snapshot = structuredClone(graph)
    removeElements(graph, { nodeIds: ["p1"], edgeIds: ["c3"] })
    expect(graph).toEqual(snapshot)
  })
})
