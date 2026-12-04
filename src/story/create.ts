import type { StoryGraph } from "./format"

/** Id du nœud Début d'une nouvelle histoire. */
const START_NODE_ID = 'start'

/**
 * Graphe d'une nouvelle histoire : le Début seul, à l'origine du canevas (décision PO 2026-12-04).
 * Objet neuf à chaque appel. Non publiable tel quel (`start-not-connected`).
 */
export function createStoryGraph(): StoryGraph {
    return {
        version: 1,
        variables: [],
        nodes: [{ id: START_NODE_ID, type: 'start', position: { x: 0, y: 0 }, data: {} }],
        edges: [],
        companion: null,
    }
}
