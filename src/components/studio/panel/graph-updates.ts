import type { StoryEdge, StoryGraph, StoryNode } from "@/story/format"

/**
 * Mises à jour simples des données d'un nœud ou d'un lien (champs du panneau). Pures : nouvel objet, entrée
 * intacte. Les règles (cibles, ordre, « sinon », variables) passent par `@/story/edit`.
 */

export function updateNodeData<T extends StoryNode>(graph: StoryGraph, nodeId: string, patch: Partial<T['data']>): StoryGraph {
    return {
        ...graph,
        nodes: graph.nodes.map((node) => (node.id === nodeId ? { ...node, data: { ...node.data, ...patch } } as StoryNode : node)),
    }
}

export function updateEdgeData<T extends Exclude<StoryEdge, { type: 'next' }>>(
    graph: StoryGraph,
    edgeId: string,
    patch: Partial<T['data']>,
): StoryGraph {
    return {
        ...graph,
        edges: graph.edges.map((edge) => (edge.id === edgeId && edge.type !== 'next' ? { ...edge, data: { ...edge.data, ...patch } } as StoryEdge : edge)),
    }
}
