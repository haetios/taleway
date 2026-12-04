import {
    EDGE_ENDPOINTS, type ChoiceEdge, type Conditions, type Position, type RouteEdge, type StoryEdge, type StoryGraph,
    type StoryNode, type Variable, type VariableType, type VariableValue,
} from "./format"
import { renameInText, textVariables } from "./text"

/**
 * Opérations d'édition du graphe (studio, import Twine) — fonctions pures : l'entrée n'est jamais modifiée,
 * le résultat reste conforme à `storyGraphSchema` (docs/STORY-GRAPH.md, docs/DESIGN.md « Étape canevas »).
 */

export type AddableNodeType = Exclude<StoryNode['type'], 'start'>

/** Id aléatoire court (`page-k3x9a2fq`) : `crypto.getRandomValues` existe aussi hors contexte sécurisé. */
export function newId(prefix: string): string {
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

// ----------------------------------------------------------------- Liens (panneau latéral)

/** Change la cible d'un lien en gardant son type et ses données ; `null` si le lien est inconnu ou la cible interdite. */
export function retarget(graph: StoryGraph, edgeId: string, targetId: string): StoryGraph | null {
    const edge = graph.edges.find((candidate) => candidate.id === edgeId)
    if (!edge || !canConnect(graph, edge.source, targetId)) return null
    return { ...graph, edges: graph.edges.map((candidate) => (candidate.id === edgeId ? { ...candidate, target: targetId } : candidate)) }
}

type OrderedEdge = ChoiceEdge | RouteEdge

/** Liens ordonnés d'une source (choix d'une page, ou sorties d'un aiguillage), « sinon » toujours en dernier. */
function orderedOutgoing(graph: StoryGraph, sourceId: string): OrderedEdge[] {
    const isDefault = (edge: OrderedEdge) => edge.type === 'route' && edge.data.default
    return graph.edges
        .filter((edge): edge is OrderedEdge => edge.source === sourceId && edge.type !== 'next')
        .sort((a, b) => Number(isDefault(a)) - Number(isDefault(b)) || a.data.order - b.data.order)
}

/** Remplace les liens ordonnés d'une source par `ordered`, avec `order` renuméroté 0..n-1. */
function withOrder(graph: StoryGraph, ordered: OrderedEdge[]): StoryGraph {
    const orders = new Map(ordered.map((edge, index) => [edge.id, index]))
    return {
        ...graph,
        edges: graph.edges.map((edge) => {
            const order = orders.get(edge.id)
            return order === undefined || edge.type === 'next' ? edge : { ...edge, data: { ...edge.data, order } } as StoryEdge
        }),
    }
}

/**
 * Échange un choix (ou une sortie d'aiguillage) avec son voisin, puis renumérote `order` en 0..n-1.
 * Sans voisin, graphe inchangé ; le « sinon » reste en dernier et ne bouge pas.
 */
export function moveOutgoing(graph: StoryGraph, edgeId: string, delta: -1 | 1): StoryGraph {
    const edge = graph.edges.find((candidate) => candidate.id === edgeId)
    if (!edge || edge.type === 'next' || (edge.type === 'route' && edge.data.default)) return graph
    const ordered = orderedOutgoing(graph, edge.source)
    const index = ordered.findIndex((candidate) => candidate.id === edgeId)
    const neighbour = ordered[index + delta]
    if (!neighbour || (neighbour.type === 'route' && neighbour.data.default)) return graph
    const swapped = [...ordered]
    swapped[index] = neighbour
    swapped[index + delta] = edge
    return withOrder(graph, swapped)
}

/** `on` : la sortie devient le « sinon » de son aiguillage (sans condition, seule) ; `off` : sortie normale. */
export function setDefaultRoute(graph: StoryGraph, edgeId: string, on: boolean): StoryGraph {
    const target = graph.edges.find((candidate) => candidate.id === edgeId)
    if (target?.type !== 'route') return graph
    return {
        ...graph,
        edges: graph.edges.map((edge) => {
            if (edge.type !== 'route' || edge.source !== target.source) return edge
            if (edge.id === edgeId) return { ...edge, data: { ...edge.data, default: on, conditions: on ? [] : edge.data.conditions } }
            return on && edge.data.default ? { ...edge, data: { ...edge.data, default: false } } : edge
        }),
    }
}

// ----------------------------------------------------------------- Variables

/** Valeur par défaut d'un type de variable (création, changement de type). */
export function defaultValue(type: VariableType): VariableValue {
    return type === 'number' ? 0 : type === 'boolean' ? true : ''
}

/** Ajoute `variableN` (premier N libre) : nombre, 0, cachée au lecteur. */
export function addVariable(graph: StoryGraph): { graph: StoryGraph, variable: Variable } {
    const names = new Set(graph.variables.map((variable) => variable.name))
    const ids = new Set(graph.variables.map((variable) => variable.id))
    let n = 1
    while (names.has(`variable${n}`)) n++
    let id = newId('v')
    while (ids.has(id)) id = newId('v')
    const variable: Variable = { id, name: `variable${n}`, type: 'number', initial: 0, visible: false }
    return { graph: { ...graph, variables: [...graph.variables, variable] }, variable }
}

/** Blocs texte du graphe (pages et fins). */
function textBlocks(graph: StoryGraph): string[] {
    return graph.nodes.flatMap((node) => (node.type === 'page' || node.type === 'end'
        ? node.data.blocks.flatMap((block) => (block.type === 'text' ? [block.text] : []))
        : []))
}

/** La variable apparaît-elle dans une condition, un effet, un `{{nom}}` ou une condition `{{si}}` du texte ? */
export function isVariableUsed(graph: StoryGraph, variableId: string): boolean {
    const variable = graph.variables.find((candidate) => candidate.id === variableId)
    if (!variable) return false
    const inConditions = (conditions: Conditions) => conditions.some((group) => group.some((comparison) => comparison.var === variableId))
    return graph.edges.some((edge) => edge.type !== 'next' && (
        inConditions(edge.data.conditions) || (edge.type === 'choice' && edge.data.effects.some((effect) => effect.var === variableId))
    )) || textBlocks(graph).some((text) => textVariables(text).includes(variable.name))
}

/**
 * Modifie une variable. Renommer réécrit ses `{{ancien}}` et ses conditions `{{si}}` dans les textes (les conditions et effets la
 * référencent par id) ; changer de type remet `initial` à la valeur par défaut du type. Toucher au type
 * d'une variable utilisée est refusé (`null`) : ses conditions et effets deviendraient invalides.
 */
export function updateVariable(
    graph: StoryGraph,
    variableId: string,
    patch: Partial<Pick<Variable, 'name' | 'type' | 'initial' | 'visible'>>,
): StoryGraph | null {
    const current = graph.variables.find((candidate) => candidate.id === variableId)
    if (!current) return null
    // Type verrouillé dès que la variable est utilisée (champ « Type » désactivé dans le studio)
    if (patch.type !== undefined && isVariableUsed(graph, variableId)) return null
    const typeChanged = patch.type !== undefined && patch.type !== current.type

    const next: Variable = { ...current, ...patch }
    if (typeChanged) next.initial = defaultValue(next.type)
    const renamed = patch.name !== undefined && patch.name !== current.name

    return {
        ...graph,
        variables: graph.variables.map((variable) => (variable.id === variableId ? next : variable)),
        nodes: renamed ? graph.nodes.map((node) => renameInNode(node, current.name, next.name)) : graph.nodes,
    }
}

function renameInNode(node: StoryNode, oldName: string, newName: string): StoryNode {
    if (node.type !== 'page' && node.type !== 'end') return node
    const blocks = node.data.blocks.map((block) => (block.type === 'text' ? { ...block, text: renameInText(block.text, oldName, newName) } : block))
    return { ...node, data: { ...node.data, blocks } } as StoryNode
}

/** Supprime une variable ; `null` si elle est utilisée (condition, effet ou texte). */
export function removeVariable(graph: StoryGraph, variableId: string): StoryGraph | null {
    if (isVariableUsed(graph, variableId)) return null
    return { ...graph, variables: graph.variables.filter((variable) => variable.id !== variableId) }
}
