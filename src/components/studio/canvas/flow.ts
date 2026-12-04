import { MarkerType, type Edge, type Node } from "@xyflow/react"
import {
    NODE_TYPE_LABELS, type ChoiceEdge, type EndNode, type NoteNode, type PageNode, type RouteEdge, type RouterNode,
    type StartNode, type StoryEdge, type StoryGraph, type StoryNode,
} from "@/story/format"

/**
 * Pont graphe ↔ xyflow. Le format v1 est déjà « à la xyflow » : un nœud du graphe EST un nœud xyflow (même id,
 * type, position, data). Ici : les types xyflow, l'ajout des champs d'interface (nom accessible, flèche, Début non
 * supprimable) et leur retrait pour l'enregistrement (`toGraph`).
 */

export type StartFlowNode = Node<StartNode['data'], 'start'>
export type PageFlowNode = Node<PageNode['data'], 'page'>
export type EndFlowNode = Node<EndNode['data'], 'end'>
export type RouterFlowNode = Node<RouterNode['data'], 'router'>
export type NoteFlowNode = Node<NoteNode['data'], 'note'>
export type FlowNode = StartFlowNode | PageFlowNode | EndFlowNode | RouterFlowNode | NoteFlowNode

export type NextFlowEdge = Edge<Record<string, never>, 'next'>
export type ChoiceFlowEdge = Edge<ChoiceEdge['data'], 'choice'>
export type RouteFlowEdge = Edge<RouteEdge['data'], 'route'>
export type FlowEdge = NextFlowEdge | ChoiceFlowEdge | RouteFlowEdge

export const MARKER = { type: MarkerType.ArrowClosed, width: 16, height: 16 } as const

/** Titre lisible d'un nœud (« Nouvelle page », « Début », « Note »). */
export function nodeTitle(node: StoryNode | FlowNode): string {
    if (node.type === 'start' || node.type === 'note') return NODE_TYPE_LABELS[node.type]
    return node.data.title || 'Sans titre'
}

/** Nom accessible d'un nœud : « Page Nouvelle page », « Fin Nouvelle fin », « Début », « Note ». */
export function nodeLabel(node: StoryNode): string {
    if (node.type === 'start' || node.type === 'note') return NODE_TYPE_LABELS[node.type]
    return `${NODE_TYPE_LABELS[node.type]} ${nodeTitle(node)}`
}

export function toFlowNode(node: StoryNode): FlowNode {
    // Début : non supprimable (décision PO)
    return { ...node, ariaLabel: nodeLabel(node), ...(node.type === 'start' ? { deletable: false } : {}) } as FlowNode
}

export function toFlowEdge(edge: StoryEdge): FlowEdge {
    return { ...edge, data: 'data' in edge ? edge.data : {}, markerEnd: MARKER } as FlowEdge
}

/** Graphe à enregistrer : retire les champs d'interface (sélection, dimensions mesurées, nom accessible…). */
export function toGraph(base: StoryGraph, nodes: FlowNode[], edges: FlowEdge[]): StoryGraph {
    return {
        ...base,
        nodes: nodes.map(({ id, type, position, data }) => ({ id, type, position: { x: position.x, y: position.y }, data }) as StoryNode),
        edges: edges.map((edge): StoryEdge => edge.type === 'next'
            ? { id: edge.id, type: 'next', source: edge.source, target: edge.target }
            : { id: edge.id, type: edge.type, source: edge.source, target: edge.target, data: edge.data } as StoryEdge),
    }
}
