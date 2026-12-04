import type { Block, StoryGraph, StoryNode } from "./format"

/**
 * Médias cités par les blocs d'un graphe (ADR 0039, docs/STORY-GRAPH.md « Intégrité » 7). Module pur :
 * partagé par l'API (contrôle des médias, suppression partout) et le studio (« Utilisé dans N blocs »).
 */

const blocksOf = (node: StoryNode): Block[] => (node.type === 'page' || node.type === 'end' ? node.data.blocks : [])

/** Nombre de blocs image / son qui citent chaque média (pages et fins). Média absent = pas d'entrée. */
export function mediaUsage(graph: StoryGraph): Map<string, number> {
    const usage = new Map<string, number>()
    for (const node of graph.nodes) {
        for (const block of blocksOf(node)) {
            if (block.type === 'image' || block.type === 'sound') usage.set(block.media, (usage.get(block.media) ?? 0) + 1)
        }
    }
    return usage
}

/** Graphe sans aucun bloc citant `mediaId` (l'entrée n'est pas modifiée). */
export function removeMedia(graph: StoryGraph, mediaId: string): StoryGraph {
    const cites = (block: Block) => (block.type === 'image' || block.type === 'sound') && block.media === mediaId
    return {
        ...graph,
        nodes: graph.nodes.map((node) => (
            (node.type === 'page' || node.type === 'end') && node.data.blocks.some(cites)
                ? { ...node, data: { ...node.data, blocks: node.data.blocks.filter((block) => !cites(block)) } } as StoryNode
                : node
        )),
    }
}
