'use client'

import { Handle, Position, type NodeProps, type NodeTypes } from "@xyflow/react"
import type { CSSProperties, ReactNode } from "react"
import { Icon, type IconName } from "@/components/ui/Icon"
import { cn } from "@/lib/cn"
import { END_KIND_LABELS, NODE_TYPE_LABELS, type Block, type EndKind, type StoryNodeType } from "@/story/format"
import { useCanvas } from "./context"
import { DIAGNOSTIC_LABELS } from "./diagnostic-labels"
import type { EndFlowNode, NoteFlowNode, PageFlowNode, RouterFlowNode, StartFlowNode } from "./flow"

/**
 * Nœuds du canevas (docs/DESIGN.md §5 « Studio ») : carte 224 px (Début / fin / aiguillage 190 px), en-tête teinté
 * de la couleur du type avec numéro et alerte, titre, extrait sur 2 lignes, pied. Poignées « Entrée » à gauche,
 * « Sortie » à droite ; pas d'entrée sur le Début, pas de sortie sur une fin, aucune sur une note.
 * Le nom accessible du nœud est posé par xyflow (`ariaLabel`, cf. flow.ts).
 */

const TYPE_COLOR: Record<StoryNodeType, string> = {
    start: 'var(--node-start)',
    page: 'var(--node-page)',
    end: 'var(--node-end)',
    router: 'var(--node-router)',
    note: 'var(--node-note)',
}

const TYPE_ICON: Record<StoryNodeType, IconName> = {
    start: 'play',
    page: 'file-text',
    end: 'flag',
    router: 'git-branch',
    note: 'sticky-note',
}

const END_TONE: Record<EndKind, string> = {
    victory: 'text-success',
    defeat: 'text-danger',
    neutral: 'text-muted',
    secret: 'text-accent',
}

const HANDLE = '!size-2.5 !border-[1.5px]'

function excerpt(blocks: Block[]): string {
    const first = blocks.find((block) => block.type === 'text' && block.text.trim() !== '')
    return first?.type === 'text' ? first.text : ''
}

function NodeShell(
    { id, type, selected, wide = true, input = true, output = true, footer, children }:
    {
        id: string
        type: StoryNodeType
        selected: boolean
        wide?: boolean
        input?: boolean
        output?: boolean
        footer?: ReactNode
        children: ReactNode
    }
) {
    const { numbers, warnings } = useCanvas()
    const alerts = warnings.get(id)
    return (
        <div
            style={{ '--tone': TYPE_COLOR[type] } as CSSProperties}
            className={cn(
                'overflow-hidden rounded-node border bg-surface text-left shadow-sm transition-[border-color,box-shadow] duration-150',
                wide ? 'w-56' : 'w-47.5',
                selected ? 'border-primary-text ring-3 ring-ring' : 'border-border-strong hover:shadow-md',
            )}
        >
            {input && <Handle type="target" position={Position.Left} className={HANDLE} aria-label="Entrée" />}
            <div className="flex items-center gap-1.5 bg-[color-mix(in_oklab,var(--tone)_10%,transparent)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[color-mix(in_oklab,var(--tone)_80%,var(--foreground))]">
                <Icon name={TYPE_ICON[type]} size={12} />
                {NODE_TYPE_LABELS[type]}
                {type !== 'start' && <span className="font-mono font-medium opacity-70">#{numbers[id]}</span>}
                {alerts && (
                    <span
                        role="img"
                        aria-label={`Alerte : ${alerts.map((code) => DIAGNOSTIC_LABELS[code]).join(', ')}`}
                        title={alerts.map((code) => DIAGNOSTIC_LABELS[code]).join('\n')}
                        className="ml-auto text-warning"
                    >
                        <Icon name="triangle-alert" size={13} />
                    </span>
                )}
            </div>
            <div className="px-2.5 pt-2 pb-2.5">{children}</div>
            {footer && <div className="flex items-center gap-3 border-t border-border px-2.5 py-1.5 text-xs text-muted">{footer}</div>}
            {output && <Handle type="source" position={Position.Right} className={HANDLE} aria-label="Sortie" />}
        </div>
    )
}

function Title({ children }: { children: ReactNode }) {
    return <div className="line-clamp-2 text-sm font-semibold leading-snug">{children}</div>
}

function Excerpt({ children }: { children: ReactNode }) {
    return <p className="mt-1 line-clamp-2 text-xs leading-normal text-muted">{children}</p>
}

function StartNodeView({ id, selected }: NodeProps<StartFlowNode>) {
    return (
        <NodeShell id={id} type="start" selected={selected} wide={false} input={false}>
            <Title>Début de l&apos;histoire</Title>
            <Excerpt>Mène à la première page.</Excerpt>
        </NodeShell>
    )
}

function PageNodeView({ id, data, selected }: NodeProps<PageFlowNode>) {
    const { outCounts } = useCanvas()
    const choices = outCounts[id] ?? 0
    return (
        <NodeShell
            id={id}
            type="page"
            selected={selected}
            footer={(
                <>
                    <span className="inline-flex items-center gap-1"><Icon name="layers" size={12} /> {data.blocks.length} bloc{data.blocks.length > 1 ? 's' : ''}</span>
                    <span className={cn('inline-flex items-center gap-1', choices === 0 && 'text-warning')}>
                        <Icon name="git-branch" size={12} /> {choices} choix
                    </span>
                </>
            )}
        >
            <Title>{data.title || 'Sans titre'}</Title>
            <Excerpt>{excerpt(data.blocks) || 'Page vide.'}</Excerpt>
        </NodeShell>
    )
}

function EndNodeView({ id, data, selected }: NodeProps<EndFlowNode>) {
    return (
        <NodeShell
            id={id}
            type="end"
            selected={selected}
            wide={false}
            output={false}
            footer={<span className={cn('inline-flex items-center gap-1 font-medium', END_TONE[data.kind])}><Icon name="flag" size={12} /> {END_KIND_LABELS[data.kind]}</span>}
        >
            <Title>{data.title || 'Sans titre'}</Title>
            {excerpt(data.blocks) && <Excerpt>{excerpt(data.blocks)}</Excerpt>}
        </NodeShell>
    )
}

function RouterNodeView({ id, data, selected }: NodeProps<RouterFlowNode>) {
    const { outCounts } = useCanvas()
    const routes = outCounts[id] ?? 0
    return (
        <NodeShell
            id={id}
            type="router"
            selected={selected}
            wide={false}
            footer={<span className="inline-flex items-center gap-1"><Icon name="route" size={12} /> {routes} sortie{routes > 1 ? 's' : ''} · invisible au lecteur</span>}
        >
            <Title>{data.title || 'Aiguillage'}</Title>
        </NodeShell>
    )
}

function NoteNodeView({ data, selected }: NodeProps<NoteFlowNode>) {
    return (
        <div
            className={cn(
                'w-52 rounded-node border bg-[color-mix(in_oklab,var(--node-note)_12%,var(--surface))] p-3 text-small leading-normal shadow-sm',
                selected ? 'border-primary-text ring-3 ring-ring' : 'border-[color-mix(in_oklab,var(--node-note)_40%,transparent)]',
            )}
        >
            <div className="mb-1 flex items-center gap-1.5 text-[11.5px] font-semibold text-[color-mix(in_oklab,var(--node-note)_75%,var(--foreground))]">
                <Icon name="sticky-note" size={12} /> Note · invisible au lecteur
            </div>
            <p className="line-clamp-5 whitespace-pre-wrap">{data.text || 'Note vide.'}</p>
        </div>
    )
}

export const nodeTypes: NodeTypes = {
    start: StartNodeView,
    page: PageNodeView,
    end: EndNodeView,
    router: RouterNodeView,
    note: NoteNodeView,
}

/** Couleur d'un nœud dans la minimap. */
export function minimapColor(node: { type?: string }): string {
    return TYPE_COLOR[(node.type ?? 'page') as StoryNodeType]
}
