/**
 * Fixtures de graphe d'histoire (format v1, cf. docs/STORY-GRAPH.md) pour vitest ET Playwright.
 * Volontairement indépendantes de `src/` : les tests décrivent le format attendu, ils ne réutilisent
 * pas le code testé. Chaque fonction renvoie un objet NEUF (aucun état partagé entre tests).
 */

export type Json = Record<string, unknown>

const at = (x = 0, y = 0) => ({ x, y })

// --- Nœuds -----------------------------------------------------------------------------------------

export const startNode = (id = "start"): Json => ({ id, type: "start", position: at(), data: {} })

export const pageNode = (id: string, data: Json = {}): Json => ({
  id,
  type: "page",
  position: at(200, 0),
  data: { title: `Page ${id}`, showTitle: false, blocks: [{ id: `${id}-b1`, type: "text", text: "Du texte." }], ...data },
})

export const endNode = (id: string, data: Json = {}): Json => ({
  id,
  type: "end",
  position: at(400, 0),
  data: { title: `Fin ${id}`, kind: "neutral", blocks: [], ...data },
})

export const routerNode = (id: string, data: Json = {}): Json => ({
  id,
  type: "router",
  position: at(200, 100),
  data: { title: `Aiguillage ${id}`, ...data },
})

export const noteNode = (id: string, text = "Penser à relire."): Json => ({
  id,
  type: "note",
  position: at(0, 300),
  data: { text },
})

// --- Arêtes ----------------------------------------------------------------------------------------

export const nextEdge = (id: string, source: string, target: string): Json => ({ id, type: "next", source, target })

export const choiceEdge = (id: string, source: string, target: string, data: Json = {}): Json => ({
  id,
  type: "choice",
  source,
  target,
  data: { label: "Continuer", order: 0, conditions: [], whenUnmet: "hidden", once: false, effects: [], ...data },
})

export const routeEdge = (id: string, source: string, target: string, data: Json = {}): Json => ({
  id,
  type: "route",
  source,
  target,
  data: { order: 0, conditions: [], default: false, ...data },
})

// --- Variables et graphes --------------------------------------------------------------------------

export const variable = (id: string, name: string, type: "number" | "boolean" | "text", initial: unknown, visible = false): Json => ({
  id,
  name,
  type,
  initial,
  visible,
})

/** Assemble un graphe v1 (version 1, companion null) à partir de nœuds, d'arêtes et de variables. */
export function graphOf(nodes: Json[], edges: Json[] = [], variables: Json[] = []): Json {
  return { version: 1, variables, nodes, edges, companion: null }
}

/** Graphe d'une nouvelle histoire : le Début seul (spec « Nouvelle histoire »). */
export const startOnlyGraph = (): Json => graphOf([startNode()])

/** Graphe publiable minimal : Début → page → fin. Aucun diagnostic. */
export const publishableGraph = (): Json =>
  graphOf(
    [startNode(), pageNode("p1"), endNode("e1")],
    [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1")],
  )

/** Autre graphe publiable (pour vérifier qu'un PUT remplace bien le graphe stocké). */
export const otherPublishableGraph = (): Json =>
  graphOf(
    [startNode(), pageNode("intro"), pageNode("suite"), endNode("fin")],
    [nextEdge("n1", "start", "intro"), choiceEdge("c1", "intro", "suite"), choiceEdge("c2", "suite", "fin")],
  )

/** Graphe bien formé mais incomplet : la page n'a aucune sortie (diagnostic `page-without-exit`). */
export const incompleteGraph = (): Json =>
  graphOf([startNode(), pageNode("p1")], [nextEdge("n1", "start", "p1")])
