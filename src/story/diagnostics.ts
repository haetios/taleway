import type { StoryGraph } from "./format"
import { textIssues } from "./text"

/**
 * Diagnostics d'un graphe bien formé (docs/STORY-GRAPH.md, « Diagnostics ») : ce qui manque pour que
 * l'histoire soit lisible de bout en bout. Affichés dans le studio ; bloquants pour la publication
 * (décision PO 2026-12-04). Le graphe doit avoir passé `storyGraphSchema`.
 */
export type DiagnosticCode =
    | 'start-not-connected' | 'page-without-exit' | 'router-without-default' | 'unreachable-node'
    /** Un bloc texte d'une page ou d'une fin nomme une variable inexistante (`{{nom}}` ou condition `{{si}}`) */
    | 'unknown-variable'
    /** Un bloc texte d'une page ou d'une fin a une erreur de syntaxe ou de type (`{{si}}` sans `{{fin}}`…) */
    | 'text-syntax-error'
    /** Un bloc image d'une page ou d'une fin a un texte alternatif vide (ADR 0039) */
    | 'image-without-alt'
export type Diagnostic = { code: DiagnosticCode, nodeId: string }

/** Ids des nœuds atteignables depuis le Début, en suivant toutes les arêtes (conditions ignorées). */
function reachableFromStart(graph: StoryGraph): Set<string> {
    const targets = new Map<string, string[]>()
    for (const edge of graph.edges) {
        const list = targets.get(edge.source)
        if (list) list.push(edge.target)
        else targets.set(edge.source, [edge.target])
    }

    const start = graph.nodes.find((node) => node.type === 'start')
    const reached = new Set<string>(start ? [start.id] : [])
    const stack = [...reached]
    let current: string | undefined
    while ((current = stack.pop()) !== undefined) {
        for (const target of targets.get(current) ?? []) {
            if (!reached.has(target)) {
                reached.add(target)
                stack.push(target)
            }
        }
    }
    return reached
}

export function diagnose(graph: StoryGraph): Diagnostic[] {
    const diagnostics: Diagnostic[] = []
    const reached = reachableFromStart(graph)
    // Sources des arêtes, indexées une fois (graphe jusqu'à 2 000 nœuds × 6 000 arêtes)
    const withExit = new Set(graph.edges.filter((edge) => edge.type !== 'route').map((edge) => edge.source))
    const withDefault = new Set(graph.edges.filter((edge) => edge.type === 'route' && edge.data.default).map((edge) => edge.source))

    for (const node of graph.nodes) {
        if (node.type === 'start' && !withExit.has(node.id)) diagnostics.push({ code: 'start-not-connected', nodeId: node.id })
        if (node.type === 'page' && !withExit.has(node.id)) diagnostics.push({ code: 'page-without-exit', nodeId: node.id })
        if (node.type === 'router' && !withDefault.has(node.id)) diagnostics.push({ code: 'router-without-default', nodeId: node.id })
        // Le Début est la racine ; une note n'est jamais reliée
        if (node.type !== 'start' && node.type !== 'note' && !reached.has(node.id)) {
            diagnostics.push({ code: 'unreachable-node', nodeId: node.id })
        }
        if (node.type === 'page' || node.type === 'end') {
            // Chaque bloc est lu seul ; un diagnostic de chaque sorte au plus par nœud
            const codes = new Set(node.data.blocks.flatMap((block) => (block.type === 'text' ? textIssues(block.text, graph.variables) : []))
                .map((issue) => issue.code))
            if (codes.has('syntax')) diagnostics.push({ code: 'text-syntax-error', nodeId: node.id })
            if (codes.has('unknown-variable')) diagnostics.push({ code: 'unknown-variable', nodeId: node.id })
            if (node.data.blocks.some((block) => block.type === 'image' && block.alt.trim() === '')) {
                diagnostics.push({ code: 'image-without-alt', nodeId: node.id })
            }
        }
    }
    return diagnostics
}

export function isPublishable(graph: StoryGraph): boolean {
    return diagnose(graph).length === 0
}
