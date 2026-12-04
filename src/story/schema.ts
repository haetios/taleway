import { z } from "zod"
import {
    COMPARISON_OPS, EDGE_ENDPOINTS, EFFECT_OPS, GRAPH_LIMITS as L, NUMERIC_COMPARISON_OPS, NUMERIC_EFFECT_OPS,
    type Comparison, type Effect, type StoryGraph, type VariableType, type VariableValue,
} from "./format"
import { TEXT_KEYWORDS } from "./text"

/**
 * Validation d'un graphe v1 (docs/STORY-GRAPH.md, « Intégrité ») : un graphe enregistré est toujours
 * bien formé — il peut être incomplet (brouillon), les manques relèvent de `diagnose()`.
 *
 * 1. forme et limites (schéma zod ci-dessous) ; 2 à 6. intégrité (`checkIntegrity`, exécutée seulement
 * si la forme est valide). Les clés inconnues (`selected`, `measured`… d'xyflow) sont retirées.
 * Messages en anglais (relayés en `detail` par l'API, pour le debug).
 */

// ----------------------------------------------------------------- 1. Forme

const id = z.string().regex(new RegExp(`^[A-Za-z0-9_-]{1,${L.idLength}}$`), 'Invalid id')
const position = z.object({ x: z.number(), y: z.number() })

const value = z.union([z.number(), z.boolean(), z.string().max(L.textValueLength)])

const comparison = z.object({ var: id, op: z.enum(COMPARISON_OPS), value })
const conditions = z.array(z.array(comparison).min(1, 'Empty condition group').max(L.comparisonsPerGroup)).max(L.conditionGroups)
const effect = z.object({ var: id, op: z.enum(EFFECT_OPS), value })

/** Nom de variable : lettre ou `_`, puis lettres, chiffres, `_` (partagé avec le panneau Variables du studio). */
export const VARIABLE_NAME_PATTERN = new RegExp(`^[\\p{L}_][\\p{L}\\p{N}_]{0,${L.variableNameLength - 1}}$`, 'u')

const variable = z.object({
    id,
    name: z.string().regex(VARIABLE_NAME_PATTERN, 'Invalid variable name')
        .refine((name) => !(TEXT_KEYWORDS as readonly string[]).includes(name), 'Reserved variable name'),
    type: z.enum(['number', 'boolean', 'text']),
    initial: value,
    visible: z.boolean(),
})

/** Image : vide (pas encore choisie) ou URL http(s) — jamais `javascript:` ni `data:`. */
const imageSrc = z.string().max(L.imageSrcLength).refine(
    (src) => src === '' || (URL.canParse(src) && ['http:', 'https:'].includes(new URL(src).protocol)),
    'Image source must be an http(s) URL',
)

const block = z.discriminatedUnion('type', [
    z.object({ id, type: z.literal('text'), text: z.string().max(L.blockTextLength) }),
    z.object({ id, type: z.literal('image'), src: imageSrc, alt: z.string().max(L.imageAltLength) }),
])
const blocks = z.array(block).max(L.blocksPerNode)
const title = z.string().max(L.titleLength)

const node = z.discriminatedUnion('type', [
    z.object({ id, type: z.literal('start'), position, data: z.object({}) }),
    z.object({ id, type: z.literal('page'), position, data: z.object({ title, showTitle: z.boolean(), blocks }) }),
    z.object({
        id, type: z.literal('end'), position,
        data: z.object({ title, kind: z.enum(['victory', 'defeat', 'neutral', 'secret']), blocks }),
    }),
    z.object({ id, type: z.literal('router'), position, data: z.object({ title }) }),
    z.object({ id, type: z.literal('note'), position, data: z.object({ text: z.string().max(L.noteLength) }) }),
])

const order = z.int().min(0)

const edge = z.discriminatedUnion('type', [
    z.object({ id, type: z.literal('next'), source: id, target: id }),
    z.object({
        id, type: z.literal('choice'), source: id, target: id,
        data: z.object({
            label: z.string().max(L.labelLength),
            order,
            conditions,
            whenUnmet: z.enum(['hidden', 'locked']),
            once: z.boolean(),
            effects: z.array(effect).max(L.effectsPerChoice),
        }),
    }),
    z.object({
        id, type: z.literal('route'), source: id, target: id,
        data: z.object({ order, conditions, default: z.boolean() }),
    }),
])

// ----------------------------------------------------------------- 2–6. Intégrité

type Issue = (message: string, path: PropertyKey[]) => void

function matchesType(type: VariableType, candidate: VariableValue) {
    return typeof candidate === (type === 'text' ? 'string' : type)
}

/** Signale chaque id déjà vu (premier doublon de chaque valeur). */
function checkUnique(values: string[], what: string, path: (index: number) => PropertyKey[], issue: Issue) {
    const seen = new Set<string>()
    values.forEach((value, index) => {
        if (seen.has(value)) issue(`Duplicate ${what} "${value}"`, path(index))
        seen.add(value)
    })
}

function checkIntegrity(graph: StoryGraph, ctx: z.RefinementCtx) {
    const issue: Issue = (message, path) => ctx.addIssue({ code: 'custom', message, path })

    // 2. Exactement un Début
    if (graph.nodes.filter((candidate) => candidate.type === 'start').length !== 1) {
        issue('Graph must contain exactly one start node', ['nodes'])
    }

    // 3. Unicité des ids (nœuds, arêtes, variables, blocs d'un même nœud) et des noms de variables
    checkUnique(graph.nodes.map((candidate) => candidate.id), 'node id', (i) => ['nodes', i, 'id'], issue)
    checkUnique(graph.edges.map((candidate) => candidate.id), 'edge id', (i) => ['edges', i, 'id'], issue)
    checkUnique(graph.variables.map((candidate) => candidate.id), 'variable id', (i) => ['variables', i, 'id'], issue)
    checkUnique(graph.variables.map((candidate) => candidate.name), 'variable name', (i) => ['variables', i, 'name'], issue)
    graph.nodes.forEach((candidate, n) => {
        if (candidate.type === 'page' || candidate.type === 'end') {
            checkUnique(candidate.data.blocks.map((b) => b.id), 'block id', (i) => ['nodes', n, 'data', 'blocks', i, 'id'], issue)
        }
    })

    // 4. Arêtes entre nœuds existants, selon EDGE_ENDPOINTS ; une seule arête `next`
    const nodes = new Map(graph.nodes.map((candidate) => [candidate.id, candidate]))
    graph.edges.forEach((candidate, i) => {
        const source = nodes.get(candidate.source)
        const target = nodes.get(candidate.target)
        if (!source || !target) {
            issue(`Edge "${candidate.id}" references an unknown node`, ['edges', i])
            return
        }
        const allowed = EDGE_ENDPOINTS[candidate.type]
        if (source.type !== allowed.source || !allowed.targets.includes(target.type)) {
            issue(`A ${candidate.type} edge cannot link ${source.type} to ${target.type}`, ['edges', i])
        }
    })
    if (graph.edges.filter((candidate) => candidate.type === 'next').length > 1) {
        issue('Graph must contain at most one next edge', ['edges'])
    }

    // 5. Conditions, effets et valeurs initiales typés
    const variables = new Map(graph.variables.map((candidate) => [candidate.id, candidate]))
    graph.variables.forEach((candidate, i) => {
        if (!matchesType(candidate.type, candidate.initial)) {
            issue(`Initial value of "${candidate.name}" must be of type ${candidate.type}`, ['variables', i, 'initial'])
        }
    })

    const checkOperation = (operation: Comparison | Effect, numericOps: readonly string[], path: PropertyKey[]) => {
        const target = variables.get(operation.var)
        if (!target) issue(`Unknown variable "${operation.var}"`, [...path, 'var'])
        else if (!matchesType(target.type, operation.value)) issue(`Value for "${target.name}" must be of type ${target.type}`, [...path, 'value'])
        else if (target.type !== 'number' && numericOps.includes(operation.op)) {
            issue(`Operator ${operation.op} requires a number variable ("${target.name}")`, [...path, 'op'])
        }
    }
    const checkConditions = (groups: Comparison[][], path: PropertyKey[]) => groups.forEach((group, g) => group.forEach(
        (comparison, c) => checkOperation(comparison, NUMERIC_COMPARISON_OPS, [...path, g, c]),
    ))

    graph.edges.forEach((candidate, i) => {
        if (candidate.type === 'choice') {
            checkConditions(candidate.data.conditions, ['edges', i, 'data', 'conditions'])
            candidate.data.effects.forEach((e, k) => checkOperation(e, NUMERIC_EFFECT_OPS, ['edges', i, 'data', 'effects', k]))
        } else if (candidate.type === 'route') {
            checkConditions(candidate.data.conditions, ['edges', i, 'data', 'conditions'])
        }
    })

    // 6. Aiguillage : au plus une sortie « sinon », sans condition
    const defaults = new Map<string, number>()
    graph.edges.forEach((candidate, i) => {
        if (candidate.type !== 'route' || !candidate.data.default) return
        if (candidate.data.conditions.length > 0) issue(`Default route "${candidate.id}" cannot have conditions`, ['edges', i, 'data', 'conditions'])
        const count = (defaults.get(candidate.source) ?? 0) + 1
        defaults.set(candidate.source, count)
        if (count === 2) issue(`Router "${candidate.source}" has more than one default route`, ['edges', i, 'data', 'default'])
    })
}

// ----------------------------------------------------------------- Schéma public

export const storyGraphSchema: z.ZodType<StoryGraph> = z.object({
    version: z.literal(1),
    variables: z.array(variable).max(L.variables),
    nodes: z.array(node).max(L.nodes),
    edges: z.array(edge).max(L.edges),
    companion: z.null(),
}).superRefine(checkIntegrity)
