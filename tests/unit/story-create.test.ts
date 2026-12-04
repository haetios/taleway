/** createStoryGraph : graphe d'une nouvelle histoire = le Début seul (docs/STORY-GRAPH.md, « Nouvelle histoire »). */

import { describe, expect, it } from "vitest"
import { createStoryGraph } from "@/story/create"
import { storyGraphSchema } from "@/story/schema"
import { diagnose, isPublishable } from "@/story/diagnostics"

describe("createStoryGraph", () => {
  it("renvoie exactement le graphe de la spec : un nœud Début, aucune arête ni variable", () => {
    expect(createStoryGraph()).toEqual({
      version: 1,
      variables: [],
      nodes: [{ id: "start", type: "start", position: { x: 0, y: 0 }, data: {} }],
      edges: [],
      companion: null,
    })
  })

  it("est accepté tel quel par storyGraphSchema", () => {
    expect(storyGraphSchema.safeParse(createStoryGraph()).success).toBe(true)
  })

  it("n'est pas publiable : le Début n'est relié à rien", () => {
    const graph = createStoryGraph()
    expect(diagnose(graph)).toEqual([{ code: "start-not-connected", nodeId: "start" }])
    expect(isPublishable(graph)).toBe(false)
  })

  it("renvoie un objet neuf à chaque appel (modifier l'un n'altère pas l'autre)", () => {
    const first = createStoryGraph()
    first.nodes.pop()
    expect(createStoryGraph().nodes).toHaveLength(1)
  })
})
