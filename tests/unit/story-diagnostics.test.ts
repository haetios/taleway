/**
 * diagnose / isPublishable (docs/STORY-GRAPH.md, « Diagnostics ») : alertes bloquantes pour la publication.
 * Ordre des diagnostics non garanti → comparaisons sans ordre.
 */

import { describe, expect, it } from "vitest"
import { diagnose, isPublishable } from "@/story/diagnostics"
import type { StoryGraph } from "@/story/format"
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
  variable,
  type Json,
} from "../helpers/story-graph"

/** Diagnostics triés pour une comparaison indépendante de l'ordre. */
const codes = (graph: Json) =>
  diagnose(graph as unknown as StoryGraph)
    .map((d) => `${d.code}:${d.nodeId}`)
    .sort()

const publishable = (graph: Json) => isPublishable(graph as unknown as StoryGraph)

describe("diagnose — graphe complet", () => {
  it("Début → page → fin : aucun diagnostic, publiable", () => {
    expect(codes(publishableGraph())).toEqual([])
    expect(publishable(publishableGraph())).toBe(true)
  })

  it("Début relié directement à une fin : publiable", () => {
    expect(publishable(graphOf([startNode(), endNode("e1")], [nextEdge("n1", "start", "e1")]))).toBe(true)
  })
})

describe("diagnose — start-not-connected", () => {
  it("signale le Début sans arête `next`", () => {
    expect(codes(startOnlyGraph())).toEqual(["start-not-connected:start"])
  })

  it("signale aussi les nœuds restés inatteignables (Début non relié)", () => {
    const graph = graphOf([startNode(), pageNode("p1"), endNode("e1")], [choiceEdge("c1", "p1", "e1")])
    expect(codes(graph)).toEqual(["start-not-connected:start", "unreachable-node:e1", "unreachable-node:p1"])
  })
})

describe("diagnose — page-without-exit", () => {
  it("signale une page sans aucun choix sortant", () => {
    const graph = graphOf([startNode(), pageNode("p1")], [nextEdge("n1", "start", "p1")])
    expect(codes(graph)).toEqual(["page-without-exit:p1"])
  })

  it("une page qui boucle sur elle-même a une sortie", () => {
    const graph = graphOf([startNode(), pageNode("p1")], [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "p1", { label: "Attendre" })])
    expect(codes(graph)).toEqual([])
  })

  it("une fin n'a pas besoin de sortie", () => {
    expect(codes(graphOf([startNode(), endNode("e1")], [nextEdge("n1", "start", "e1")]))).toEqual([])
  })
})

describe("diagnose — router-without-default", () => {
  const routerGraph = (...routes: Json[]) =>
    graphOf([startNode(), routerNode("r1"), endNode("e1"), endNode("e2")], [nextEdge("n1", "start", "r1"), ...routes])

  it("signale un aiguillage sans sortie « sinon »", () => {
    const graph = routerGraph(routeEdge("a", "r1", "e1"), routeEdge("b", "r1", "e2", { order: 1 }))
    expect(codes(graph)).toEqual(["router-without-default:r1"])
  })

  it("ne signale pas un aiguillage qui a une sortie « sinon »", () => {
    const graph = routerGraph(routeEdge("a", "r1", "e1", { default: true }), routeEdge("b", "r1", "e2", { order: 1 }))
    expect(codes(graph)).toEqual([])
  })
})

describe("diagnose — unreachable-node", () => {
  it("signale page, fin et aiguillage inatteignables depuis le Début", () => {
    const graph = graphOf(
      [startNode(), pageNode("p1"), pageNode("orpheline"), endNode("e1"), endNode("fin-orpheline"), routerNode("r-orphelin")],
      [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1"), routeEdge("rt", "r-orphelin", "e1", { default: true })],
    )
    expect(codes(graph)).toEqual([
      "page-without-exit:orpheline",
      "unreachable-node:fin-orpheline",
      "unreachable-node:orpheline",
      "unreachable-node:r-orphelin",
    ])
  })

  it("signale chaque nœud d'un cycle isolé du Début", () => {
    const graph = graphOf(
      [startNode(), pageNode("p1"), endNode("e1"), pageNode("a"), pageNode("b")],
      [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1"), choiceEdge("ca", "a", "b"), choiceEdge("cb", "b", "a")],
    )
    expect(codes(graph)).toEqual(["unreachable-node:a", "unreachable-node:b"])
  })

  it("suit les arêtes sans tenir compte des conditions (choix conditionnel et route conditionnelle atteignent leur cible)", () => {
    const graph = graphOf(
      [startNode(), pageNode("p1"), routerNode("r1"), endNode("e1"), endNode("e2")],
      [
        nextEdge("n1", "start", "p1"),
        choiceEdge("c1", "p1", "r1", { conditions: [[{ var: "v1", op: ">=", value: 99 }]], whenUnmet: "locked" }),
        routeEdge("ra", "r1", "e1", { conditions: [[{ var: "v1", op: "==", value: -1 }]] }),
        routeEdge("rb", "r1", "e2", { order: 1, default: true }),
      ],
      [variable("v1", "gold", "number", 0)],
    )
    expect(codes(graph)).toEqual([])
  })

  it("atteint une cible à travers un aiguillage", () => {
    const graph = graphOf(
      [startNode(), routerNode("r1"), pageNode("p1"), endNode("e1")],
      [nextEdge("n1", "start", "r1"), routeEdge("rt", "r1", "p1", { default: true }), choiceEdge("c1", "p1", "e1")],
    )
    expect(codes(graph)).toEqual([])
  })
})

describe("diagnose — notes et Début", () => {
  it("une note (jamais reliée) n'est jamais signalée", () => {
    const graph = publishableGraph()
    ;(graph.nodes as Json[]).push(noteNode("note1"))
    expect(codes(graph)).toEqual([])
    expect(publishable(graph)).toBe(true)
  })

  it("le Début n'est jamais « inatteignable »", () => {
    expect(codes(startOnlyGraph()).some((c) => c.startsWith("unreachable-node:start"))).toBe(false)
  })
})

describe("isPublishable", () => {
  it("est vrai exactement quand diagnose ne renvoie rien", () => {
    for (const graph of [publishableGraph(), startOnlyGraph(), graphOf([startNode(), pageNode("p1")], [nextEdge("n1", "start", "p1")])]) {
      expect(publishable(graph)).toBe(codes(graph).length === 0)
    }
  })
})
