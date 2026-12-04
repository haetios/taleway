import { MarkerType, type Edge, type Node } from "@xyflow/react"
import type {
    ChoiceEdge, EndNode, NoteNode, PageNode, RouteEdge, RouterNode, StartNode, StoryEdge, StoryGraph, StoryNode,
} from "../_lib/format"

/**
 * LAB — le format A est déjà « à la xyflow » : un nœud du graphe EST un nœud xyflow (même id, type,
 * position, data). Ici seulement les types xyflow correspondants et l'aller-retour (retrait des champs
 * d'interface : sélection, dimensions mesurées…).
 */

export type StartFlowNode = Node<StartNode['data'], 'start'>
export type PageFlowNode = Node<PageNode['data'], 'page'>
export type EndFlowNode = Node<EndNode['data'], 'end'>
export type NoteFlowNode = Node<NoteNode['data'], 'note'>
export type RouterFlowNode = Node<RouterNode['data'], 'router'>
export type FlowNode = StartFlowNode | PageFlowNode | EndFlowNode | NoteFlowNode | RouterFlowNode

export type NextFlowEdge = Edge<Record<string, never>, 'next'>
export type ChoiceFlowEdge = Edge<ChoiceEdge['data'], 'choice'>
export type RouteFlowEdge = Edge<RouteEdge['data'], 'route'>
export type FlowEdge = NextFlowEdge | ChoiceFlowEdge | RouteFlowEdge

export const MARKER = { type: MarkerType.ArrowClosed, width: 16, height: 16 } as const

export function toFlowNodes(graph: StoryGraph): FlowNode[] {
    // Début : non supprimable (décision PO)
    return graph.nodes.map((node) => ({ ...node, ...(node.type === 'start' ? { deletable: false } : {}) }) as FlowNode)
}

export function toFlowEdges(graph: StoryGraph): FlowEdge[] {
    return graph.edges.map((edge) => ({
        ...edge,
        data: 'data' in edge ? edge.data : {},
        markerEnd: MARKER,
    }) as FlowEdge)
}

export function toGraph(base: StoryGraph, nodes: FlowNode[], edges: FlowEdge[]): StoryGraph {
    return {
        ...base,
        nodes: nodes.map(({ id, type, position, data }) => ({ id, type, position, data }) as StoryNode),
        edges: edges.map((edge): StoryEdge => {
            if (edge.type === 'next') return { id: edge.id, type: 'next', source: edge.source, target: edge.target }
            return { id: edge.id, type: edge.type, source: edge.source, target: edge.target, data: edge.data } as StoryEdge
        }),
    }
}

/** Titre lisible d'un nœud (listes, sélecteurs de cible, liens de retour). */
export function nodeTitle(node: FlowNode | undefined): string {
    if (!node) return '?'
    switch (node.type) {
        case 'start': return 'Début'
        case 'note': return 'Note'
        default: return node.data.title || 'Sans titre'
    }
}

/** Identifiant court et unique pour un nouvel élément. */
export function newId(prefix: string): string {
    return `${prefix}-${Math.random().toString(36).slice(2, 8)}`
}

/** Clé sessionStorage : graphe du studio passé au lecteur (« Tester », « Tester d'ici »). */
export const LAB_STORAGE_KEY = 'taleway-lab-story'
