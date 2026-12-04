/**
 * LAB — moteur de lecture (pur, sans React) : partagé par le lecteur, le mode debug et « Tester ».
 * Répond à : quelle page afficher ? quels choix, et dans quel état ? que se passe-t-il au clic ?
 */

import type {
    ChoiceEdge, Comparison, Conditions, Effect, StoryGraph, StoryNode, RouteEdge, Variable, VariableValue,
} from "./format"

export type Variables = Record<string, VariableValue>

export type ReadingState = {
    /** Page ou fin affichée (jamais un début ni un aiguillage : ils sont traversés) */
    nodeId: string
    /** Valeurs par id de variable */
    variables: Variables
    /** Choix uniques déjà pris (ids d'arêtes) */
    taken: string[]
    /** Pages et fins traversées, dans l'ordre */
    history: string[]
}

export type ChoiceView = {
    edge: ChoiceEdge
    /** `hidden` : seulement en mode debug (choix masqué dont la condition n'est pas remplie) */
    status: 'available' | 'locked' | 'hidden'
    /** Condition lisible, pour un choix verrouillé ou masqué (« courage ≥ 2 ») */
    reason?: string
}

/** Garde-fou contre les boucles d'aiguillages (A → B → A sans page). */
const MAX_HOPS = 50

export function nodeById(graph: StoryGraph, id: string): StoryNode | undefined {
    return graph.nodes.find((node) => node.id === id)
}

export function initialVariables(graph: StoryGraph): Variables {
    return Object.fromEntries(graph.variables.map((variable) => [variable.id, variable.initial]))
}

function compare({ op, value }: Comparison, current: VariableValue | undefined): boolean {
    if (current === undefined) return false
    switch (op) {
        case '==': return current === value
        case '!=': return current !== value
        case '>=': return Number(current) >= Number(value)
        case '<=': return Number(current) <= Number(value)
        case '>': return Number(current) > Number(value)
        case '<': return Number(current) < Number(value)
    }
}

export function evaluate(conditions: Conditions, variables: Variables): boolean {
    if (conditions.length === 0) return true
    return conditions.some((group) => group.every((comparison) => compare(comparison, variables[comparison.var])))
}

export function applyEffects(effects: Effect[], variables: Variables): Variables {
    const next = { ...variables }
    for (const { var: id, op, value } of effects) {
        const current = next[id]
        if (op === '=') next[id] = value
        else if (op === '+=') next[id] = Number(current ?? 0) + Number(value)
        else next[id] = Number(current ?? 0) - Number(value)
    }
    return next
}

/** Choix d'une page, dans l'ordre d'affichage. */
export function choicesOf(graph: StoryGraph, nodeId: string): ChoiceEdge[] {
    return graph.edges
        .filter((edge): edge is ChoiceEdge => edge.type === 'choice' && edge.source === nodeId)
        .sort((a, b) => a.data.order - b.data.order)
}

/** Routes d'un aiguillage, dans l'ordre d'évaluation. */
export function routesOf(graph: StoryGraph, nodeId: string): RouteEdge[] {
    return graph.edges
        .filter((edge): edge is RouteEdge => edge.type === 'route' && edge.source === nodeId)
        .sort((a, b) => a.data.order - b.data.order)
}

/**
 * Traverse Début et aiguillages jusqu'à une page ou une fin. `null` si l'histoire est cassée
 * (début sans suite, aiguillage sans route valide ni « sinon », boucle d'aiguillages).
 */
export function settle(graph: StoryGraph, nodeId: string, variables: Variables): string | null {
    let current = nodeId
    for (let hop = 0; hop < MAX_HOPS; hop++) {
        const node = nodeById(graph, current)
        if (!node) return null
        if (node.type === 'page' || node.type === 'end') return node.id
        if (node.type === 'start') {
            const next = graph.edges.find((edge) => edge.type === 'next' && edge.source === node.id)
            if (!next) return null
            current = next.target
            continue
        }
        if (node.type === 'router') {
            const routes = routesOf(graph, node.id)
            const match = routes.find((route) => !route.data.default && evaluate(route.data.conditions, variables))
                ?? routes.find((route) => route.data.default)
            if (!match) return null
            current = match.target
            continue
        }
        return null // note : jamais une destination
    }
    return null
}

export function startReading(graph: StoryGraph): ReadingState | null {
    const start = graph.nodes.find((node) => node.type === 'start')
    if (!start) return null
    const variables = initialVariables(graph)
    const nodeId = settle(graph, start.id, variables)
    return nodeId ? { nodeId, variables, taken: [], history: [nodeId] } : null
}

/** Choix affichés pour la page courante : masqués exclus (sauf en debug), uniques déjà pris exclus. */
export function choicesFor(graph: StoryGraph, state: ReadingState, { debug = false } = {}): ChoiceView[] {
    return choicesOf(graph, state.nodeId)
        .filter((edge) => !(edge.data.once && state.taken.includes(edge.id)))
        .flatMap((edge): ChoiceView[] => {
            if (evaluate(edge.data.conditions, state.variables)) return [{ edge, status: 'available' }]
            const reason = describeConditions(edge.data.conditions, graph.variables)
            if (edge.data.whenUnmet === 'hidden') return debug ? [{ edge, status: 'hidden', reason }] : []
            return [{ edge, status: 'locked', reason }]
        })
}

/** Applique un choix ; `null` si le choix n'est pas disponible ou mène nulle part. */
export function choose(graph: StoryGraph, state: ReadingState, edgeId: string): ReadingState | null {
    const view = choicesFor(graph, state).find((choice) => choice.edge.id === edgeId)
    if (!view || view.status !== 'available') return null
    const variables = applyEffects(view.edge.data.effects, state.variables)
    const nodeId = settle(graph, view.edge.target, variables)
    if (!nodeId) return null
    return {
        nodeId,
        variables,
        taken: view.edge.data.once ? [...state.taken, view.edge.id] : state.taken,
        history: [...state.history, nodeId],
    }
}

/** Mode debug : aller directement à un nœud (aiguillage traversé avec les variables actuelles). */
export function jumpTo(graph: StoryGraph, state: ReadingState, nodeId: string): ReadingState | null {
    const target = settle(graph, nodeId, state.variables)
    return target ? { ...state, nodeId: target, history: [...state.history, target] } : null
}

/**
 * Remplace `{{nom}}` par la valeur de la variable (décision PO 2026-12-03 : accolades doublées, un auteur
 * peut écrire `{…}` dans son texte). Variable inconnue : laissé tel quel.
 */
export function interpolate(text: string, graph: StoryGraph, variables: Variables): string {
    return text.replace(/\{\{\s*([\p{L}\p{N}_]+)\s*\}\}/gu, (match, name: string) => {
        const variable = graph.variables.find((candidate) => candidate.name === name)
        if (!variable) return match
        return formatValue(variables[variable.id], variable)
    })
}

export function formatValue(value: VariableValue | undefined, variable: Variable): string {
    if (variable.type === 'boolean') return value ? 'oui' : 'non'
    return String(value ?? '')
}

const OP_LABELS: Record<string, string> = { '==': '=', '!=': '≠', '>=': '≥', '<=': '≤', '>': '>', '<': '<' }

/** « courage ≥ 2 et lampe » · « huile ≥ 2 ou clé ». */
export function describeConditions(conditions: Conditions, variables: Variable[]): string {
    return conditions
        .map((group) => group.map((comparison) => describeComparison(comparison, variables)).join(' et '))
        .join(' ou ')
}

function describeComparison({ var: id, op, value }: Comparison, variables: Variable[]): string {
    const variable = variables.find((candidate) => candidate.id === id)
    const name = variable?.name ?? '?'
    if (variable?.type === 'boolean') return (op === '==') === Boolean(value) ? name : `pas de ${name}`
    return `${name} ${OP_LABELS[op]} ${variable?.type === 'text' ? `« ${value} »` : value}`
}

/** « courage + 1 » · « lampe = oui ». */
export function describeEffect({ var: id, op, value }: Effect, variables: Variable[]): string {
    const variable = variables.find((candidate) => candidate.id === id)
    const shown = variable ? formatValue(value, variable) : String(value)
    return `${variable?.name ?? '?'} ${op === '=' ? '=' : op === '+=' ? '+' : '−'} ${shown}`
}
