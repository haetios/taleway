/**
 * Page vue par le lecteur (ADR 0040, 0042) : ce qu'il voit de l'état courant, jamais le graphe. Pur (ni React ni
 * base) : construit par le serveur pour `POST /api/read/{slug}` et dans le navigateur de l'auteur pour « Tester ».
 */
import { choicesFor, type ReadingState } from "./engine"
import type { Block, EndKind, StoryGraph } from "./format"
import { formatVariableValue, renderText } from "./text"

export type ReaderBlock =
    | { type: 'text', text: string }
    | { type: 'image', url: string, alt: string }
    | { type: 'sound', url: string, mode: 'effect' | 'ambience', loop: boolean }
    | { type: 'stop-ambience' }

export type ReaderPage = {
    node: { id: string, type: 'page' | 'end', title: string | null, kind: EndKind | null, blocks: ReaderBlock[] }
    /** `hidden` : seulement en mode debug (choix masqué dont la condition n'est pas remplie) */
    choices: { id: string, label: string, status: 'available' | 'locked' | 'hidden', reason: string | null }[]
    /** Variables visibles, valeur formatée (« oui » / « non » pour un booléen) */
    variables: { name: string, value: string }[]
    /** Jeton chiffré de l'état : lecteur sans compte seulement (posé par le serveur) */
    state: string | null
}

/** Fichier d'un média de la médiathèque, par id ; `undefined` si absent. */
export type MediaLookup = (id: string) => { kind: 'image' | 'sound', url: string } | undefined

function readerBlock(block: Block, graph: StoryGraph, state: ReadingState, media: MediaLookup): ReaderBlock | null {
    switch (block.type) {
        case 'text': return { type: 'text', text: renderText(block.text, graph.variables, state.variables) }
        case 'stop-ambience': return { type: 'stop-ambience' }
        case 'image': {
            const file = media(block.media)
            return file?.kind === 'image' ? { type: 'image', url: file.url, alt: block.alt } : null
        }
        case 'sound': {
            const file = media(block.media)
            return file?.kind === 'sound' ? { type: 'sound', url: file.url, mode: block.mode, loop: block.loop } : null
        }
    }
}

/**
 * Vue de la page courante : titre de page seulement si l'auteur l'affiche (toujours pour une fin), texte calculé,
 * médias absents retirés, choix dans l'ordre, variables visibles. `debug` : choix masqués inclus (`hidden`).
 */
export function readerView(graph: StoryGraph, state: ReadingState, media: MediaLookup, { debug = false }: { debug?: boolean } = {}): ReaderPage {
    const node = graph.nodes.find((candidate) => candidate.id === state.nodeId)
    if (node?.type !== 'page' && node?.type !== 'end') throw new Error(`Nœud illisible : ${state.nodeId}`)
    return {
        node: {
            id: node.id,
            type: node.type,
            title: node.type === 'end' || node.data.showTitle ? node.data.title : null,
            kind: node.type === 'end' ? node.data.kind : null,
            blocks: node.data.blocks.flatMap((block) => readerBlock(block, graph, state, media) ?? []),
        },
        choices: choicesFor(graph, state, { debug }).map(({ edge, status, reason }) => ({ id: edge.id, label: edge.data.label, status, reason })),
        variables: graph.variables
            .filter((variable) => variable.visible)
            .map((variable) => ({ name: variable.name, value: formatVariableValue(state.variables[variable.id], variable.type) })),
        state: null,
    }
}
