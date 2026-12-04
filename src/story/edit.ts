import {
    EDGE_ENDPOINTS, type ChoiceEdge, type Position, type RouteEdge, type StoryEdge, type StoryGraph, type StoryNode,
} from "./format"

/**
 * Opérations d'édition du graphe (studio, import Twine) — fonctions pures : l'entrée n'est jamais modifiée,
 * le résultat reste conforme à `storyGraphSchema` (docs/STORY-GRAPH.md, docs/DESIGN.md « Étape canevas »).
 */

export type AddableNodeType = Exclude<StoryNode['type'], 'start'>

/** Id aléatoire court (`page-k3x9a2fq`) : `crypto.getRandomValues` existe aussi hors contexte sécurisé. */
function newId(prefix: string): string {
    const bytes = crypto.getRandomValues(new Uint8Array(8))
    return `${prefix}-${Array.from(bytes, (byte) => (byte % 36).toString(36)).join('')}`
}

/** Nouveau nœud avec ses valeurs par défaut, à `position`. */
export function createNode(type: AddableNodeType, position: Position): StoryNode {
    const base = { id: newId(type), position: { ...position } }
    switch (type) {
        case 'page':
            return { ...base, type, data: { title: 'Nouvelle page', showTitle: false, blocks: [{ id: newId('b'), type: 'text', text: '' }] } }
        case 'end':
            return { ...base, type, data: { title: 'Nouvelle fin', kind: 'neutral', blocks: [] } }
        case 'router':
            return { ...base, type, data: { title: 'Aiguillage' } }
        case 'note':
            return { ...base, type, data: { text: '' } }
    }
}

/** Le lien `source → target` est-il permis (types des deux bouts, cf. EDGE_ENDPOINTS) ? */
export function canConnect(graph: StoryGraph, sourceId: string, targetId: string): boolean {
    const source = graph.nodes.find((node) => node.id === sourceId)
    const target = graph.nodes.find((node) => node.id === targetId)
    if (!source || !target) return false
    const rule = Object.values(EDGE_ENDPOINTS).find((candidate) => candidate.source === source.type)
    return Boolean(rule?.targets.includes(target.type))
}

/**
 * Ajoute le lien `source → target`, typé selon la source ; `null` si interdit.
 * Début → `next` (remplace l'existant) ; page → choix « Nouveau choix » ; aiguillage → sortie, qui devient
 * le « sinon » si l'aiguillage n'en a pas encore. `order` = nombre de liens déjà sortants du même type.
 */
export function connect(graph: StoryGraph, sourceId: string, targetId: string): StoryGraph | null {
    if (!canConnect(graph, sourceId, targetId)) return null
    const source = graph.nodes.find((node) => node.id === sourceId)!
    const outgoing = graph.edges.filter((edge) => edge.source === sourceId)
    const id = uniqueEdgeId(graph)

    let edge: StoryEdge
    let edges = graph.edges
    if (source.type === 'start') {
        edge = { id, type: 'next', source: sourceId, target: targetId }
        edges = edges.filter((candidate) => candidate.type !== 'next')
    } else if (source.type === 'page') {
        const data: ChoiceEdge['data'] = {
            label: 'Nouveau choix', order: outgoing.length, conditions: [], whenUnmet: 'hidden', once: false, effects: [],
        }
        edge = { id, type: 'choice', source: sourceId, target: targetId, data }
    } else {
        const hasDefault = outgoing.some((candidate) => candidate.type === 'route' && candidate.data.default)
        const data: RouteEdge['data'] = { order: outgoing.length, conditions: [], default: !hasDefault }
        edge = { id, type: 'route', source: sourceId, target: targetId, data }
    }
    return { ...graph, edges: [...edges, edge] }
}

function uniqueEdgeId(graph: StoryGraph): string {
    const taken = new Set(graph.edges.map((edge) => edge.id))
    let id = newId('e')
    while (taken.has(id)) id = newId('e')
    return id
}

/** Retire des nœuds (jamais le Début) avec leurs liens, et des liens. Ids inconnus ignorés. */
export function removeElements(graph: StoryGraph, { nodeIds = [], edgeIds = [] }: { nodeIds?: string[], edgeIds?: string[] }): StoryGraph {
    const removedNodes = new Set(nodeIds.filter((id) => graph.nodes.some((node) => node.id === id && node.type !== 'start')))
    const removedEdges = new Set(edgeIds)
    return {
        ...graph,
        nodes: graph.nodes.filter((node) => !removedNodes.has(node.id)),
        edges: graph.edges.filter((edge) => !removedEdges.has(edge.id) && !removedNodes.has(edge.source) && !removedNodes.has(edge.target)),
    }
}
