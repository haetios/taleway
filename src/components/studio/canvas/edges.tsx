'use client'

import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps, type EdgeTypes } from "@xyflow/react"
import type { ReactNode } from "react"
import { Icon } from "@/components/ui/Icon"
import { cn } from "@/lib/cn"
import { describeConditions, describeEffect } from "@/story/describe"
import { useCanvas } from "./context"
import type { ChoiceFlowEdge, NextFlowEdge, RouteFlowEdge } from "./flow"

/**
 * Liens du canevas : orthogonaux (smoothstep, rayon 12), flèche fermée. Choix = pastille cliquable au milieu
 * (icônes à gauche du libellé — conditionnel : pointillés + cadenas ou œil ; effet : éclair ; unique : ①) ; sortie d'aiguillage = pastille
 * « numéro · condition » ou « sinon » ; Début → premier nœud : trait simple. Clic sur une pastille = sélection, double-clic = panneau,
 * clic droit = menu contextuel (la pastille est hors du tracé : xyflow ne lui transmet pas ces événements).
 */

function path(props: EdgeProps) {
    return getSmoothStepPath({
        sourceX: props.sourceX, sourceY: props.sourceY, sourcePosition: props.sourcePosition,
        targetX: props.targetX, targetY: props.targetY, targetPosition: props.targetPosition,
        borderRadius: 12,
    })
}

function Pill(
    { id, x, y, selected, tone, label, title, children }:
    { id: string, x: number, y: number, selected: boolean, tone: 'choice' | 'route', label: string, title?: string, children: ReactNode }
) {
    const { selectEdge, openInPanel, openMenu } = useCanvas()
    return (
        <EdgeLabelRenderer>
            <button
                type="button"
                aria-label={label}
                title={title}
                onClick={() => selectEdge(id)}
                onDoubleClick={() => openInPanel({ kind: 'edge', id })}
                onContextMenu={(event) => openMenu(event, { kind: 'edge', id })}
                style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}
                className={cn(
                    'nodrag nopan pointer-events-auto absolute inline-flex max-w-50 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium shadow-sm transition-colors duration-150',
                    tone === 'route' ? 'bg-[color-mix(in_oklab,var(--node-router)_10%,var(--surface))]' : 'bg-surface',
                    selected ? 'border-primary-text text-primary-text ring-3 ring-ring' : 'border-border-strong hover:border-muted',
                )}
            >
                {children}
            </button>
        </EdgeLabelRenderer>
    )
}

function ChoiceEdgeView(props: EdgeProps<ChoiceFlowEdge>) {
    const { variables } = useCanvas()
    const [edgePath, labelX, labelY] = path(props)
    const data = props.data
    if (!data) return null
    const conditional = data.conditions.length > 0
    const label = data.label || 'Choix sans libellé'
    const title = [
        conditional && `Condition : ${describeConditions(data.conditions, variables)} (${data.whenUnmet === 'hidden' ? 'masqué' : 'verrouillé'} sinon)`,
        data.effects.length > 0 && `Effets : ${data.effects.map((effect) => describeEffect(effect, variables)).join(', ')}`,
        data.once && 'Choix unique',
    ].filter(Boolean).join('\n')

    return (
        <>
            <BaseEdge id={props.id} path={edgePath} markerEnd={props.markerEnd} style={conditional ? { strokeDasharray: '6 5' } : undefined} />
            <Pill id={props.id} x={labelX} y={labelY} selected={Boolean(props.selected)} tone="choice" label={label} title={title || undefined}>
                {/* Toutes les icônes à gauche du libellé (retour du PO 2026-12-04) */}
                {conditional && <Icon name={data.whenUnmet === 'hidden' ? 'eye' : 'lock'} size={11} className="shrink-0 text-warning" />}
                {data.effects.length > 0 && <Icon name="zap" size={11} className="shrink-0 text-accent" />}
                {data.once && <span aria-hidden="true" className="shrink-0 font-mono text-[10px] text-muted">①</span>}
                <span className="truncate">{label}</span>
            </Pill>
        </>
    )
}

function RouteEdgeView(props: EdgeProps<RouteFlowEdge>) {
    const { variables } = useCanvas()
    const [edgePath, labelX, labelY] = path(props)
    const data = props.data
    if (!data) return null
    const label = data.default ? 'sinon' : describeConditions(data.conditions, variables) || 'toujours'
    return (
        <>
            <BaseEdge id={props.id} path={edgePath} markerEnd={props.markerEnd} style={{ stroke: 'var(--node-router)' }} />
            <Pill id={props.id} x={labelX} y={labelY} selected={Boolean(props.selected)} tone="route" label={label}>
                {!data.default && <span className="font-mono text-[10px] text-muted">{data.order + 1}</span>}
                <span className="truncate">{label}</span>
            </Pill>
        </>
    )
}

function NextEdgeView(props: EdgeProps<NextFlowEdge>) {
    const [edgePath] = path(props)
    return <BaseEdge id={props.id} path={edgePath} markerEnd={props.markerEnd} />
}

export const edgeTypes: EdgeTypes = {
    choice: ChoiceEdgeView,
    route: RouteEdgeView,
    next: NextEdgeView,
}
