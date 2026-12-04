/**
 * Moteur de lecture (docs/STORY-GRAPH.md « Lecture », ADR 0023 et 0040) : quelle page afficher, quels choix et
 * dans quel état, que se passe-t-il au clic. Pur (ni React ni base) : il tourne côté serveur, le lecteur ne reçoit
 * jamais le graphe. Aucune fonction ne modifie ses entrées.
 */
import { describeConditions } from "./describe"
import type { ChoiceEdge, Comparison, Conditions, Effect, RouteEdge, StoryGraph, StoryNode, VariableValue } from "./format"

/** Valeurs des variables, par id. */
export type ReadingValues = Record<string, VariableValue>

/** État de lecture = marque-page : page ou fin affichée (jamais un Début ni un aiguillage, toujours traversés). */
export type ReadingState = {
    nodeId: string
    variables: ReadingValues
    /** Choix uniques (`once`) déjà pris : ids d'arêtes */
    taken: string[]
}

/**
 * Choix de la page courante tel que le lecteur le voit. Un choix masqué non rempli n'apparaît pas, sauf en mode
 * debug de l'auteur (`hidden`, ADR 0042).
 */
export type ChoiceView = {
    edge: ChoiceEdge
    status: 'available' | 'locked' | 'hidden'
    /** Condition lisible d'un choix verrouillé ou masqué (« courage ≥ 2 et lanterne ») ; null s'il est disponible */
    reason: string | null
}

/** Garde-fou contre les boucles d'aiguillages (A → B → A sans page). */
const MAX_HOPS = 50

const nodeById = (graph: StoryGraph, id: string): StoryNode | undefined => graph.nodes.find((node) => node.id === id)

const isReadable = (node: StoryNode | undefined) => node?.type === 'page' || node?.type === 'end'

/** Valeurs initiales des variables (début de lecture, « Tester d'ici »). */
export function initialValues(graph: StoryGraph): ReadingValues {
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

/** OU de groupes ET ; `[]` = toujours vrai. */
function evaluate(conditions: Conditions, values: ReadingValues): boolean {
    if (conditions.length === 0) return true
    return conditions.some((group) => group.every((comparison) => compare(comparison, values[comparison.var])))
}

function applyEffects(effects: Effect[], values: ReadingValues): ReadingValues {
    const next = { ...values }
    for (const { var: id, op, value } of effects) {
        if (op === '=') next[id] = value
        else next[id] = Number(next[id] ?? 0) + (op === '+=' ? 1 : -1) * Number(value)
    }
    return next
}

const byOrder = (a: { data: { order: number } }, b: { data: { order: number } }) => a.data.order - b.data.order

/**
 * Traverse Début et aiguillages jusqu'à une page ou une fin. Aiguillage : première sortie (par `order`) non
 * « sinon » dont la condition est vraie, sinon la sortie « sinon ». `null` si la lecture est impossible.
 */
function settle(graph: StoryGraph, nodeId: string, values: ReadingValues): string | null {
    let current = nodeId
    for (let hop = 0; hop < MAX_HOPS; hop++) {
        const node = nodeById(graph, current)
        if (!node) return null
        if (isReadable(node)) return node.id
        if (node.type === 'start') {
            const next = graph.edges.find((edge) => edge.type === 'next' && edge.source === node.id)
            if (!next) return null
            current = next.target
        } else if (node.type === 'router') {
            const routes = graph.edges
                .filter((edge): edge is RouteEdge => edge.type === 'route' && edge.source === node.id)
                .sort(byOrder)
            const match = routes.find((route) => !route.data.default && evaluate(route.data.conditions, values))
                ?? routes.find((route) => route.data.default)
            if (!match) return null
            current = match.target
        } else {
            return null // note : jamais une destination
        }
    }
    return null
}

/** Début de la lecture (valeurs initiales) ; `null` si l'histoire ne mène à aucune page. */
export function startReading(graph: StoryGraph): ReadingState | null {
    const start = graph.nodes.find((node) => node.type === 'start')
    if (!start) return null
    const variables = initialValues(graph)
    const nodeId = settle(graph, start.id, variables)
    return nodeId ? { nodeId, variables, taken: [] } : null
}

/**
 * Choix de la page courante, dans l'ordre : uniques déjà pris exclus ; masqués non remplis exclus, sauf en
 * `debug` (rendus `hidden`, jamais disponibles).
 */
export function choicesFor(graph: StoryGraph, state: ReadingState, { debug = false }: { debug?: boolean } = {}): ChoiceView[] {
    return graph.edges
        .filter((edge): edge is ChoiceEdge => edge.type === 'choice' && edge.source === state.nodeId)
        .sort(byOrder)
        .filter((edge) => !(edge.data.once && state.taken.includes(edge.id)))
        .flatMap((edge): ChoiceView[] => {
            if (evaluate(edge.data.conditions, state.variables)) return [{ edge, status: 'available', reason: null }]
            const reason = describeConditions(edge.data.conditions, graph.variables)
            if (edge.data.whenUnmet === 'hidden') return debug ? [{ edge, status: 'hidden', reason }] : []
            return [{ edge, status: 'locked', reason }]
        })
}

/** Applique un choix de la page courante ; `null` s'il n'est pas disponible ou ne mène à aucune page. */
export function choose(graph: StoryGraph, state: ReadingState, edgeId: string): ReadingState | null {
    const view = choicesFor(graph, state).find((choice) => choice.edge.id === edgeId)
    if (view?.status !== 'available') return null
    const variables = applyEffects(view.edge.data.effects, state.variables)
    const nodeId = settle(graph, view.edge.target, variables)
    if (!nodeId) return null
    return { nodeId, variables, taken: view.edge.data.once ? [...state.taken, view.edge.id] : [...state.taken] }
}

/**
 * Mode debug (ADR 0042) : va au nœud `nodeId` en gardant variables et choix uniques pris ; un Début ou un
 * aiguillage est traversé avec les valeurs actuelles. `null` si le nœud n'existe pas, est une note ou ne mène à
 * aucune page.
 */
export function jumpTo(graph: StoryGraph, state: ReadingState, nodeId: string): ReadingState | null {
    const target = settle(graph, nodeId, state.variables)
    return target ? { nodeId: target, variables: { ...state.variables }, taken: [...state.taken] } : null
}

const VALUE_TYPES = { number: 'number', boolean: 'boolean', text: 'string' } as const

/**
 * Reprise d'un état sauvegardé (marque-page, jeton du navigateur) sur un graphe qui a pu changer depuis.
 * `null` si la forme est invalide ou si le nœud n'est plus une page ni une fin. Variables : valeur gardée si
 * la variable existe encore avec ce type, sinon valeur initiale ; choix uniques : seulement ceux qui existent.
 */
export function resumeReading(graph: StoryGraph, saved: unknown): ReadingState | null {
    if (!saved || typeof saved !== 'object') return null
    const { nodeId, variables, taken } = saved as Record<string, unknown>
    if (typeof nodeId !== 'string' || !isReadable(nodeById(graph, nodeId))) return null
    if (!variables || typeof variables !== 'object' || Array.isArray(variables)) return null
    if (!Array.isArray(taken)) return null

    const stored = variables as Record<string, unknown>
    const values: ReadingValues = {}
    for (const variable of graph.variables) {
        const value = stored[variable.id]
        const valid = Object.hasOwn(stored, variable.id) && typeof value === VALUE_TYPES[variable.type]
            && (typeof value !== 'number' || Number.isFinite(value))
        values[variable.id] = valid ? value as VariableValue : variable.initial
    }
    const choiceIds = new Set(graph.edges.filter((edge) => edge.type === 'choice').map((edge) => edge.id))
    return { nodeId, variables: values, taken: taken.filter((id): id is string => typeof id === 'string' && choiceIds.has(id)) }
}
