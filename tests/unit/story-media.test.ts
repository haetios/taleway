/**
 * `@/story/media` (docs/STORY-GRAPH.md, règle 7 ; ADR 0039) : `mediaUsage` (blocs qui citent chaque média) et
 * `removeMedia` (supprimer un média le retire partout : tous ses blocs, pages et fins).
 */

import { describe, expect, it } from "vitest"
import { mediaUsage, removeMedia } from "@/story/media"
import { storyGraphSchema } from "@/story/schema"
import type { StoryGraph } from "@/story/format"
import {
  graphWithBlocks,
  imageBlock,
  soundBlock,
  startOnlyGraph,
  stopAmbienceBlock,
  textBlock,
  type Json,
} from "../helpers/story-graph"

const PHARE = "media-phare"
const VAGUES = "media-vagues"

const asGraph = (graph: Json) => graph as unknown as StoryGraph
/** Blocs d'un nœud du graphe retourné. */
const blocksOf = (graph: StoryGraph, nodeId: string) =>
  ((graph.nodes.find((n) => n.id === nodeId) as unknown as { data: { blocks: Json[] } }).data.blocks)

describe("mediaUsage", () => {
  it("graphe sans média : aucune entrée", () => {
    expect(mediaUsage(asGraph(startOnlyGraph())).size).toBe(0)
    expect(mediaUsage(asGraph(graphWithBlocks([textBlock("t1")]))).size).toBe(0)
  })

  it("compte les blocs image et son qui citent chaque média, pages et fins confondues", () => {
    const graph = graphWithBlocks(
      [imageBlock("b1", PHARE), textBlock("t1"), soundBlock("b2", VAGUES, "ambience", true), stopAmbienceBlock("b3")],
      [imageBlock("b4", PHARE), soundBlock("b5", VAGUES)],
    )
    expect(Object.fromEntries(mediaUsage(asGraph(graph)))).toEqual({ [PHARE]: 2, [VAGUES]: 2 })
  })

  it("compte deux blocs d'un même nœud qui citent le même média", () => {
    const graph = graphWithBlocks([imageBlock("b1", PHARE), imageBlock("b2", PHARE, "Autre texte")])
    expect(mediaUsage(asGraph(graph)).get(PHARE)).toBe(2)
  })
})

describe("removeMedia", () => {
  const graph = () =>
    graphWithBlocks(
      [textBlock("t1"), imageBlock("b1", PHARE), soundBlock("b2", VAGUES), imageBlock("b3", PHARE, "Encore")],
      [stopAmbienceBlock("b4"), imageBlock("b5", PHARE)],
    )

  it("retire tous les blocs du média, sur les pages et sur les fins, et garde le reste dans l'ordre", () => {
    const result = removeMedia(asGraph(graph()), PHARE)

    expect(blocksOf(result, "p1").map((b) => b.id)).toEqual(["t1", "b2"])
    expect(blocksOf(result, "e1").map((b) => b.id)).toEqual(["b4"])
    expect(mediaUsage(result).get(PHARE)).toBeUndefined()
    expect(mediaUsage(result).get(VAGUES)).toBe(1)
  })

  it("n'altère pas le graphe d'entrée", () => {
    const input = graph()
    const snapshot = structuredClone(input)

    removeMedia(asGraph(input), PHARE)

    expect(input).toEqual(snapshot)
  })

  it("le résultat est un graphe conforme au schéma", () => {
    const result = removeMedia(asGraph(graph()), PHARE)
    const parsed = storyGraphSchema.safeParse(result)
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true)
  })

  it("média absent du graphe : graphe équivalent", () => {
    expect(removeMedia(asGraph(graph()), "inconnu")).toEqual(graph())
  })
})
