'use client'

import {
    Background, BackgroundVariant, Controls, MiniMap, Panel, ReactFlow, ReactFlowProvider,
    useEdgesState, useNodesState, useReactFlow,
    type Connection, type FinalConnectionState, type IsValidConnection, type OnBeforeDelete,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react"
import { Button } from "@/components/ui/Button"
import { Icon, type IconName } from "@/components/ui/Icon"
import { Tooltip } from "@/components/ui/Overlay"
import { cn } from "@/lib/cn"
import { diagnose, type DiagnosticCode } from "@/story/diagnostics"
import { canConnect, connect, createNode, removeElements, type AddableNodeType } from "@/story/edit"
import type { Position, StoryGraph } from "@/story/format"
import { CanvasContext, type CanvasContextValue } from "./context"
import { DIAGNOSTIC_LABELS } from "./diagnostic-labels"
import { edgeTypes } from "./edges"
import { MARKER, nodeTitle, toFlowEdge, toFlowNode, toGraph, type FlowEdge, type FlowNode } from "./flow"
import { minimapColor, nodeTypes } from "./nodes"
import { SaveStatus } from "./SaveStatus"
import { useAutosave } from "./useAutosave"
import { useHistory } from "./useHistory"

/**
 * Canevas du studio (docs/DESIGN.md §5 « Studio », « Étape canevas ») : placement des nœuds au clic, liens par
 * glisser-déposer, suppression, annuler / rétablir, alertes du moteur, sauvegarde automatique.
 * L'état vit dans les nœuds / liens xyflow ; le graphe (`toGraph`) en est dérivé pour les règles du moteur
 * (`@/story/edit`, `@/story/diagnostics`) et l'enregistrement.
 */
export function StudioEditor({ slug, title, graph }: { slug: string, title: string, graph: StoryGraph }) {
    return (
        <ReactFlowProvider>
            <Editor slug={slug} title={title} initialGraph={graph} />
        </ReactFlowProvider>
    )
}

type Snapshot = { nodes: FlowNode[], edges: FlowEdge[] }
/** Placement en cours (décision PO 2026-12-03 : l'auteur choisit où poser un nouveau nœud). */
type Placing = { type: AddableNodeType }

const TOOLS: { type: AddableNodeType, label: string, icon: IconName, key: string }[] = [
    { type: 'page', label: 'Page', icon: 'file-text', key: 'P' },
    { type: 'end', label: 'Fin', icon: 'flag', key: 'F' },
    { type: 'router', label: 'Aiguillage', icon: 'git-branch', key: 'A' },
    { type: 'note', label: 'Note', icon: 'sticky-note', key: 'N' },
]

const PLACING_HINT: Record<AddableNodeType, string> = { page: 'la page', end: 'la fin', router: "l'aiguillage", note: 'la note' }

/** Le curseur pointe l'en-tête du nœud posé (coin haut-gauche légèrement décalé). */
const PLACE_OFFSET = { x: 20, y: 14 }

function isTyping(target: EventTarget | null): boolean {
    return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
}

function Editor({ slug, title, initialGraph }: { slug: string, title: string, initialGraph: StoryGraph }) {
    const flow = useReactFlow<FlowNode, FlowEdge>()
    const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initialGraph.nodes.map(toFlowNode))
    const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(initialGraph.edges.map(toFlowEdge))
    const [placing, setPlacing] = useState<Placing | null>(null)
    /** Position du curseur dans le canevas (aperçu du nœud à placer) */
    const [ghost, setGhost] = useState<{ x: number, y: number } | null>(null)
    const [alertsOpen, setAlertsOpen] = useState(false)

    // Variables, version… inchangées à cette étape : seuls nœuds et liens sont édités sur le canevas
    const graph = useMemo(() => toGraph(initialGraph, nodes, edges), [initialGraph, nodes, edges])
    const latestGraph = useRef(graph)
    useEffect(() => {
        latestGraph.current = graph
    })

    const autosave = useAutosave(slug, graph)
    const history = useHistory<Snapshot>({ nodes, edges }, (snapshot) => {
        setNodes(snapshot.nodes)
        setEdges(snapshot.edges)
    })
    const { commit } = history

    // ------------------------------------------------------------- Dérivés

    const diagnostics = useMemo(() => diagnose(graph), [graph])
    const warnings = useMemo(() => {
        const byNode = new Map<string, DiagnosticCode[]>()
        for (const { code, nodeId } of diagnostics) byNode.set(nodeId, [...(byNode.get(nodeId) ?? []), code])
        return byNode
    }, [diagnostics])

    const numbers = useMemo(() => {
        const counters: Record<string, number> = {}
        return Object.fromEntries(nodes.map((node) => {
            counters[node.type] = (counters[node.type] ?? 0) + 1
            return [node.id, counters[node.type]]
        }))
    }, [nodes])

    const outCounts = useMemo(() => {
        const counts: Record<string, number> = {}
        for (const edge of edges) if (edge.type !== 'next') counts[edge.source] = (counts[edge.source] ?? 0) + 1
        return counts
    }, [edges])

    // ------------------------------------------------------------- Actions

    /**
     * Applique un graphe produit par le moteur : les nœuds / liens déjà présents gardent leur objet xyflow
     * (dimensions mesurées, sélection), les nouveaux sont ajoutés. `select` : nouvelle sélection.
     */
    const apply = useCallback((next: StoryGraph, select?: string[]) => {
        const selected = (id: string, previous?: boolean) => (select ? select.includes(id) : Boolean(previous))
        setNodes((all) => {
            const byId = new Map(all.map((node) => [node.id, node]))
            return next.nodes.map((node) => {
                const existing = byId.get(node.id) ?? toFlowNode(node)
                return { ...existing, selected: selected(node.id, existing.selected) }
            })
        })
        setEdges((all) => {
            const byId = new Map(all.map((edge) => [edge.id, edge]))
            return next.edges.map((edge) => {
                const existing = byId.get(edge.id) ?? toFlowEdge(edge)
                return { ...existing, selected: selected(edge.id, existing.selected) }
            })
        })
    }, [setNodes, setEdges])

    const selectEdge = useCallback((id: string) => {
        setPlacing(null)
        setEdges((all) => all.map((edge) => ({ ...edge, selected: edge.id === id })))
        setNodes((all) => all.map((node) => (node.selected ? { ...node, selected: false } : node)))
    }, [setNodes, setEdges])

    const centerOnNode = useCallback((id: string) => {
        setNodes((all) => all.map((node) => ({ ...node, selected: node.id === id })))
        const node = flow.getNode(id)
        if (node) void flow.setCenter(node.position.x + 112, node.position.y + 50, { zoom: flow.getZoom(), duration: 300 })
    }, [flow, setNodes])

    /** Pose un nouveau nœud ; `from` : le relie depuis ce nœud (lien lâché dans le vide). Une seule étape d'annulation. */
    const addNode = useCallback((type: AddableNodeType, at: Position, from?: string) => {
        const node = createNode(type, at)
        const withNode = { ...latestGraph.current, nodes: [...latestGraph.current.nodes, node] }
        commit()
        apply((from && connect(withNode, from, node.id)) || withNode, [node.id])
    }, [apply, commit])

    const onConnect = useCallback((connection: Connection) => {
        const next = connect(latestGraph.current, connection.source, connection.target)
        if (!next) return
        commit()
        apply(next)
    }, [apply, commit])

    const isValidConnection: IsValidConnection<FlowEdge> = useCallback(
        (connection) => canConnect(latestGraph.current, connection.source, connection.target),
        [],
    )

    /** Lien lâché dans le vide : nouvelle page à cet endroit, reliée. */
    const onConnectEnd = useCallback((event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
        if (state.isValid || !state.fromNode || state.toNode || state.fromHandle?.type !== 'source') return
        const point = 'changedTouches' in event ? event.changedTouches[0] : event
        const at = flow.screenToFlowPosition({ x: point.clientX, y: point.clientY })
        addNode('page', { x: at.x - PLACE_OFFSET.x, y: at.y - 40 }, state.fromNode.id)
    }, [addNode, flow])

    /** Suppression (Suppr / Retour arrière) : règles du moteur (le Début reste, les liens d'un nœud partent avec lui). */
    const onBeforeDelete: OnBeforeDelete<FlowNode, FlowEdge> = useCallback(async ({ nodes: removed, edges: removedEdges }) => {
        const next = removeElements(latestGraph.current, {
            nodeIds: removed.map((node) => node.id),
            edgeIds: removedEdges.map((edge) => edge.id),
        })
        commit()
        apply(next)
        return false
    }, [apply, commit])

    function place(event: ReactMouseEvent) {
        if (!placing) return
        const at = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY })
        addNode(placing.type, { x: at.x - PLACE_OFFSET.x, y: at.y - PLACE_OFFSET.y })
        // Outil à usage unique (décision PO 2026-12-04)
        setPlacing(null)
        setGhost(null)
    }

    // ------------------------------------------------------------- Raccourcis clavier

    const shortcuts = useRef({ undo: history.undo, redo: history.redo })
    useEffect(() => {
        shortcuts.current = { undo: history.undo, redo: history.redo }
    })
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (isTyping(event.target)) return
            const key = event.key.toLowerCase()
            if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
                event.preventDefault()
                if (key === 'y' || event.shiftKey) shortcuts.current.redo()
                else shortcuts.current.undo()
                return
            }
            if (event.ctrlKey || event.metaKey || event.altKey) return
            if (key === 'escape') {
                setPlacing(null)
                setGhost(null)
                return
            }
            const tool = TOOLS.find((candidate) => candidate.key.toLowerCase() === key)
            if (tool) setPlacing((current) => (current?.type === tool.type ? null : { type: tool.type }))
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [])

    const context: CanvasContextValue = useMemo(
        () => ({ numbers, outCounts, warnings, variables: initialGraph.variables, selectEdge }),
        [numbers, outCounts, warnings, initialGraph.variables, selectEdge],
    )

    const pageCount = nodes.filter((node) => node.type === 'page').length
    const choiceCount = edges.filter((edge) => edge.type === 'choice').length

    return (
        <CanvasContext.Provider value={context}>
            <div className="flex h-dvh flex-col bg-background text-foreground">
                {/* Barre supérieure (52 px) */}
                <div className="flex h-13 shrink-0 items-center gap-3 border-b border-border bg-surface px-3">
                    {/* Navigation client : pas de `beforeunload`, la confirmation est demandée ici */}
                    <span
                        className="contents"
                        onClickCapture={(event) => {
                            if (autosave.dirty && !window.confirm('Des modifications ne sont pas encore enregistrées. Quitter quand même ?')) event.preventDefault()
                        }}
                    >
                        <Button variant="ghost" size="sm" icon="arrow-left" href="/studio">Mes histoires</Button>
                    </span>
                    <span className="h-5.5 w-px bg-border" />
                    <div className="flex min-w-0 flex-col leading-tight">
                        <span className="truncate text-sm font-semibold">{title}</span>
                        <SaveStatus state={autosave.state} error={autosave.error} savedAt={autosave.savedAt} onRetry={autosave.retry} />
                    </div>
                    <div className="ml-auto flex items-center gap-1.5">
                        <Tooltip content="Annuler" shortcut="Ctrl Z" side="bottom">
                            <Button variant="ghost" size="sm" icon="undo-2" aria-label="Annuler" disabled={!history.canUndo} onClick={history.undo} />
                        </Tooltip>
                        <Tooltip content="Rétablir" shortcut="Ctrl Y" side="bottom">
                            <Button variant="ghost" size="sm" icon="redo-2" aria-label="Rétablir" disabled={!history.canRedo} onClick={history.redo} />
                        </Tooltip>
                    </div>
                </div>

                <div
                    role="region"
                    aria-label="Canevas"
                    className="relative min-h-0 flex-1"
                    onMouseMove={placing ? (event) => {
                        const bounds = event.currentTarget.getBoundingClientRect()
                        setGhost({ x: event.clientX - bounds.left, y: event.clientY - bounds.top })
                    } : undefined}
                    onMouseLeave={() => setGhost(null)}
                >
                    <ReactFlow<FlowNode, FlowEdge>
                        nodes={nodes}
                        edges={edges}
                        onNodesChange={onNodesChange}
                        onEdgesChange={onEdgesChange}
                        nodeTypes={nodeTypes}
                        edgeTypes={edgeTypes}
                        onConnect={onConnect}
                        onConnectEnd={onConnectEnd}
                        isValidConnection={isValidConnection}
                        onNodeDragStart={() => commit()}
                        onBeforeDelete={onBeforeDelete}
                        onNodeClick={() => setPlacing(null)}
                        onEdgeClick={() => setPlacing(null)}
                        onPaneClick={(event) => {
                            setAlertsOpen(false)
                            place(event)
                        }}
                        deleteKeyCode={['Delete', 'Backspace']}
                        // Un seul outil (décision PO 2026-12-03) : glisser = déplacer le canevas, Maj + glisser = sélection
                        // par zone, Maj + clic = sélection multiple, molette = zoom
                        panOnDrag
                        selectionKeyCode="Shift"
                        multiSelectionKeyCode="Shift"
                        zoomOnScroll
                        panOnScroll={false}
                        defaultEdgeOptions={{ markerEnd: MARKER }}
                        fitView
                        fitViewOptions={{ padding: 0.12, minZoom: 0.6, maxZoom: 1 }}
                        minZoom={0.2}
                        // Mention « React Flow » masquée (demande PO 2026-12-04 ; xyflow est sous licence MIT)
                        proOptions={{ hideAttribution: true }}
                        className={cn(placing && '[&_.react-flow__pane]:cursor-crosshair')}
                    >
                        <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} />
                        <Controls position="bottom-left" showInteractive={false} />
                        <MiniMap position="bottom-right" pannable zoomable nodeColor={minimapColor} style={{ width: 170, height: 110 }} />

                        {/* Barre d'outils verticale : un outil = un nœud à placer */}
                        <Panel position="top-left">
                            <div role="toolbar" aria-label="Outils" aria-orientation="vertical" className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-1 shadow-md">
                                {TOOLS.map((tool) => (
                                    <Tooltip key={tool.type} content={`Placer : ${tool.label}`} shortcut={tool.key} side="right">
                                        <button
                                            type="button"
                                            aria-label={tool.label}
                                            aria-pressed={placing?.type === tool.type}
                                            onClick={() => setPlacing(placing?.type === tool.type ? null : { type: tool.type })}
                                            className="grid size-8 cursor-pointer place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-hover hover:text-foreground aria-pressed:bg-primary-soft aria-pressed:text-primary-text"
                                        >
                                            <Icon name={tool.icon} size={16} />
                                        </button>
                                    </Tooltip>
                                ))}
                            </div>
                        </Panel>

                        {/* Statistiques + alertes (diagnostics du moteur) */}
                        <Panel position="top-right">
                            <div className="relative">
                                <button
                                    type="button"
                                    aria-expanded={alertsOpen}
                                    disabled={diagnostics.length === 0}
                                    onClick={() => setAlertsOpen((open) => !open)}
                                    className="inline-flex h-8 cursor-pointer items-center gap-2.5 rounded-md border border-border bg-surface px-3 text-small shadow-md disabled:cursor-default"
                                >
                                    <span><strong>{pageCount}</strong> page{pageCount > 1 ? 's' : ''}</span>
                                    <span><strong>{choiceCount}</strong> choix</span>
                                    <span className={cn('inline-flex items-center gap-1', diagnostics.length ? 'text-warning' : 'text-success')}>
                                        <Icon name={diagnostics.length ? 'triangle-alert' : 'circle-check'} size={14} />
                                        {diagnostics.length === 0 ? 'Aucune alerte' : `${diagnostics.length} alerte${diagnostics.length > 1 ? 's' : ''}`}
                                    </span>
                                </button>
                                {alertsOpen && diagnostics.length > 0 && (
                                    <ul className="absolute top-full right-0 mt-2 flex w-80 flex-col rounded-lg border border-border bg-surface p-1 shadow-lg">
                                        {diagnostics.map(({ code, nodeId }) => {
                                            const node = nodes.find((candidate) => candidate.id === nodeId)
                                            return (
                                                <li key={`${code}-${nodeId}`}>
                                                    <button
                                                        type="button"
                                                        onClick={() => { centerOnNode(nodeId); setAlertsOpen(false) }}
                                                        className="flex w-full cursor-pointer items-start gap-2 rounded-md px-2.5 py-2 text-left text-small hover:bg-hover"
                                                    >
                                                        <Icon name="triangle-alert" size={14} className="mt-0.5 shrink-0 text-warning" />
                                                        <span>{node && node.type !== 'start' ? `« ${nodeTitle(node)} » : ` : ''}{DIAGNOSTIC_LABELS[code]}</span>
                                                    </button>
                                                </li>
                                            )
                                        })}
                                    </ul>
                                )}
                            </div>
                        </Panel>
                    </ReactFlow>

                    {placing && (
                        <>
                            <div className="pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2 rounded-md bg-foreground px-3 py-1.5 text-small text-background shadow-md">
                                Clique sur le canevas pour placer {PLACING_HINT[placing.type]} · Échap pour annuler
                            </div>
                            {ghost && (
                                <div
                                    aria-hidden="true"
                                    style={{
                                        left: ghost.x - PLACE_OFFSET.x * flow.getZoom(),
                                        top: ghost.y - PLACE_OFFSET.y * flow.getZoom(),
                                        width: 224 * flow.getZoom(),
                                        height: 96 * flow.getZoom(),
                                    }}
                                    className="pointer-events-none absolute z-10 rounded-node border-2 border-dashed border-primary-text bg-primary-soft"
                                />
                            )}
                        </>
                    )}
                </div>
            </div>
        </CanvasContext.Provider>
    )
}
