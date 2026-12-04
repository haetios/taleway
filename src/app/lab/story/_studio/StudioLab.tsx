'use client'

import {
    Background, BackgroundVariant, Controls, MiniMap, Panel, ReactFlow, ReactFlowProvider,
    useEdgesState, useNodesState, useReactFlow,
    type Connection, type FinalConnectionState, type IsValidConnection,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/Button"
import { Icon, type IconName } from "@/components/ui/Icon"
import { Tooltip } from "@/components/ui/Overlay"
import { useToast } from "@/components/ui/Toast"
import { cn } from "@/lib/cn"
import { DEMO_STORY } from "../_lib/demo-story"
import type { StoryGraph, StoryNodeType, Variable } from "../_lib/format"
import { StudioContext, type StudioContextValue } from "./context"
import { edgeTypes } from "./edges"
import {
    LAB_STORAGE_KEY, MARKER, newId, nodeTitle, toFlowEdges, toFlowNodes, toGraph, type FlowEdge, type FlowNode,
} from "./flow"
import { minimapColor, nodeTypes } from "./nodes"
import { SidePanel, type PanelTab, type Selection, type StudioActions } from "./panels"

/**
 * LAB — studio « Atelier » (docs/DESIGN.md §5 « Studio ») sur l'histoire de démonstration.
 * Tout est local : rien n'est enregistré en base. « Tester » passe le graphe au lecteur du lab
 * (sessionStorage), qui le relit au retour.
 */
export function StudioLab() {
    // Rendu client seulement : l'état initial lit sessionStorage (retour du lecteur) et l'URL
    const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false)
    // Next 16 garde l'état des pages déjà visitées : nouvelle URL (« Éditer » depuis le lecteur) = nouveau studio
    const key = useSearchParams().toString()
    if (!mounted) return <div className="h-dvh bg-canvas" aria-busy="true" />
    return (
        <ReactFlowProvider key={key}>
            <Studio />
        </ReactFlowProvider>
    )
}

const noopSubscribe = () => () => { }

/** Graphe de départ : celui laissé par « Tester » (sessionStorage), sinon la démo. */
function initialGraph(): StoryGraph {
    const saved = sessionStorage.getItem(LAB_STORAGE_KEY)
    if (!saved) return DEMO_STORY
    try {
        return JSON.parse(saved) as StoryGraph
    } catch {
        sessionStorage.removeItem(LAB_STORAGE_KEY)
        return DEMO_STORY
    }
}

type Snapshot = { nodes: FlowNode[], edges: FlowEdge[], variables: Variable[], meta: { title: string, blurb: string } }
type Alert = { nodeId: string, text: string }
type AddableType = Exclude<StoryNodeType, 'start'>
/** Placement en cours (décision PO 2026-12-03 : l'auteur choisit où poser un nouveau nœud) ; `from` : à relier depuis ce nœud */
type Placing = { type: AddableType, from?: string }

const ADDABLE: { type: AddableType, label: string, icon: IconName, key: string }[] = [
    { type: 'page', label: 'Page', icon: 'file-text', key: 'P' },
    { type: 'end', label: 'Fin', icon: 'flag', key: 'F' },
    { type: 'router', label: 'Aiguillage', icon: 'git-branch', key: 'A' },
    { type: 'note', label: 'Note', icon: 'sticky-note', key: 'N' },
]

function newNode(type: Exclude<StoryNodeType, 'start'>, position: { x: number, y: number }): FlowNode {
    const id = newId(type === 'page' ? 'p' : type === 'end' ? 'e' : type === 'router' ? 'r' : 'n')
    switch (type) {
        case 'page': return { id, type, position, data: { title: 'Nouvelle page', showTitle: false, blocks: [{ id: newId('b'), type: 'text', text: '' }] } }
        case 'end': return { id, type, position, data: { title: 'Nouvelle fin', kind: 'neutral', blocks: [] } }
        case 'router': return { id, type, position, data: { title: 'Nouvel aiguillage' } }
        case 'note': return { id, type, position, data: { text: '' } }
    }
}

/** Sortie créée depuis `source` : choix (page), route (aiguillage) ou suite du début. */
function newOut(source: FlowNode, target: string, edges: FlowEdge[]): FlowEdge | null {
    const siblings = edges.filter((edge) => edge.source === source.id && (edge.type === 'choice' || edge.type === 'route'))
    const order = Math.max(0, ...siblings.map((edge) => (edge.type === 'next' ? 0 : edge.data?.order ?? 0))) + 1
    if (source.type === 'page') {
        return {
            id: newId('c'), type: 'choice', source: source.id, target, markerEnd: MARKER,
            data: { label: 'Nouveau choix', order, conditions: [], whenUnmet: 'locked', once: false, effects: [] },
        }
    }
    if (source.type === 'router') {
        const hasDefault = siblings.some((edge) => edge.type === 'route' && edge.data?.default)
        return {
            id: newId('r'), type: 'route', source: source.id, target, markerEnd: MARKER,
            data: { order, conditions: [], default: !hasDefault },
        }
    }
    if (source.type === 'start') return { id: newId('x'), type: 'next', source: source.id, target, markerEnd: MARKER, data: {} }
    return null
}

function isTyping(target: EventTarget | null): boolean {
    return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
}

function Studio() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const toast = useToast()
    const flow = useReactFlow<FlowNode, FlowEdge>()
    const canvasRef = useRef<HTMLDivElement>(null)

    // Sélection initiale par l'URL (?select=id) : lien « Panneau latéral » de l'index du lab
    const [initial] = useState(() => {
        const graph = initialGraph()
        const select = searchParams.get('select')
        return {
            graph,
            nodes: toFlowNodes(graph).map((node) => ({ ...node, selected: node.id === select })),
            edges: toFlowEdges(graph).map((edge) => ({ ...edge, selected: edge.id === select })),
        }
    })
    const [initialFocus] = useState(() => {
        const selected = initial.nodes.find((node) => node.selected)
        return selected ? [{ id: selected.id }] : undefined
    })
    const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initial.nodes)
    const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(initial.edges)
    const [variables, setVariablesState] = useState<Variable[]>(initial.graph.variables)
    const [meta, setMetaState] = useState({ title: initial.graph.title, blurb: initial.graph.blurb })
    const [tab, setTab] = useState<PanelTab>('element')
    const [collapsed, setCollapsed] = useState(false)
    const [placing, setPlacing] = useState<Placing | null>(null)
    /** Position du curseur dans le canevas (aperçu du nœud à placer) */
    const [ghost, setGhost] = useState<{ x: number, y: number } | null>(null)
    const [alertsOpen, setAlertsOpen] = useState(false)
    const [focusEdgeId, setFocusEdgeId] = useState<string | null>(null)

    // ------------------------------------------------------------- Annuler / rétablir

    const past = useRef<Snapshot[]>([])
    const future = useRef<Snapshot[]>([])
    const lastCommit = useRef<{ key: string, at: number }>({ key: '', at: 0 })
    const [history, setHistory] = useState({ undo: 0, redo: 0 })
    const syncHistory = useCallback(() => setHistory({ undo: past.current.length, redo: future.current.length }), [])
    // État courant lisible par les callbacks (mis à jour après chaque rendu)
    const current = useRef<Snapshot>({ nodes, edges, variables, meta })
    useEffect(() => {
        current.current = { nodes, edges, variables, meta }
    })

    /** Mémorise l'état AVANT une modification. Frappes successives sur le même champ (< 1 s) = une seule étape. */
    const commit = useCallback((key = '') => {
        const now = Date.now()
        if (key && key === lastCommit.current.key && now - lastCommit.current.at < 1000) {
            lastCommit.current.at = now
            return
        }
        lastCommit.current = { key, at: now }
        past.current = [...past.current.slice(-99), current.current]
        future.current = []
        syncHistory()
    }, [syncHistory])

    const restore = useCallback((snapshot: Snapshot) => {
        setNodes(snapshot.nodes)
        setEdges(snapshot.edges)
        setVariablesState(snapshot.variables)
        setMetaState(snapshot.meta)
        lastCommit.current = { key: '', at: 0 }
        syncHistory()
    }, [setNodes, setEdges, syncHistory])

    const undo = useCallback(() => {
        const previous = past.current.at(-1)
        if (!previous) return
        past.current = past.current.slice(0, -1)
        future.current = [current.current, ...future.current]
        restore(previous)
    }, [restore])

    const redo = useCallback(() => {
        const [next, ...rest] = future.current
        if (!next) return
        future.current = rest
        past.current = [...past.current, current.current]
        restore(next)
    }, [restore])

    // ------------------------------------------------------------- Dérivés

    const selection: Selection = useMemo(() => {
        const selectedNodes = nodes.filter((node) => node.selected)
        const selectedEdges = edges.filter((edge) => edge.selected)
        if (selectedNodes.length === 1 && selectedEdges.length === 0) return { kind: 'node', id: selectedNodes[0].id }
        if (selectedEdges.length === 1 && selectedNodes.length === 0) return { kind: 'edge', id: selectedEdges[0].id }
        return null
    }, [nodes, edges])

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

    const alerts = useMemo<Alert[]>(() => {
        const list: Alert[] = []
        const start = nodes.find((node) => node.type === 'start')
        const reachable = new Set<string>()
        const queue = start ? [start.id] : []
        while (queue.length) {
            const id = queue.shift()!
            if (reachable.has(id)) continue
            reachable.add(id)
            for (const edge of edges) if (edge.source === id) queue.push(edge.target)
        }
        for (const node of nodes) {
            if (node.type === 'start' && !edges.some((edge) => edge.type === 'next' && edge.source === node.id)) {
                list.push({ nodeId: node.id, text: 'Le début ne mène à aucune page' })
            }
            if (node.type === 'page' && !outCounts[node.id]) list.push({ nodeId: node.id, text: `« ${nodeTitle(node)} » : page sans issue` })
            if (node.type === 'router' && !edges.some((edge) => edge.type === 'route' && edge.source === node.id && edge.data?.default)) {
                list.push({ nodeId: node.id, text: `« ${nodeTitle(node)} » : aiguillage sans « sinon »` })
            }
            if (node.type !== 'start' && node.type !== 'note' && !reachable.has(node.id)) {
                list.push({ nodeId: node.id, text: `« ${nodeTitle(node)} » : jamais atteinte` })
            }
        }
        return list
    }, [nodes, edges, outCounts])

    // ------------------------------------------------------------- Actions

    const selectNode = useCallback((id: string) => {
        setNodes((all) => all.map((node) => ({ ...node, selected: node.id === id })))
        setEdges((all) => all.map((edge) => (edge.selected ? { ...edge, selected: false } : edge)))
        setTab('element')
        setCollapsed(false)
    }, [setNodes, setEdges])

    const selectEdge = useCallback((id: string) => {
        setEdges((all) => all.map((edge) => ({ ...edge, selected: edge.id === id })))
        setNodes((all) => all.map((node) => (node.selected ? { ...node, selected: false } : node)))
        setTab('element')
        setCollapsed(false)
    }, [setNodes, setEdges])

    /** Depuis le panneau : sélectionne l'arête et recentre le canvas sur son milieu. */
    const focusEdge = useCallback((id: string) => {
        selectEdge(id)
        const edge = current.current.edges.find((candidate) => candidate.id === id)
        const source = edge && flow.getNode(edge.source)
        const target = edge && flow.getNode(edge.target)
        if (source && target) {
            const x = (source.position.x + (source.measured?.width ?? 224) + target.position.x) / 2
            const y = (source.position.y + target.position.y) / 2 + 40
            void flow.setCenter(x, y, { zoom: flow.getZoom(), duration: 300 })
        }
    }, [flow, selectEdge])

    const centerOnNode = useCallback((id: string) => {
        selectNode(id)
        const node = flow.getNode(id)
        if (node) void flow.setCenter(node.position.x + 112, node.position.y + 50, { zoom: flow.getZoom(), duration: 300 })
    }, [flow, selectNode])

    const addNode = useCallback((type: AddableType, at: { x: number, y: number }) => {
        commit()
        const node = newNode(type, at)
        setNodes((all) => [...all.map((candidate) => ({ ...candidate, selected: false })), { ...node, selected: true }])
        setEdges((all) => all.map((edge) => (edge.selected ? { ...edge, selected: false } : edge)))
        setTab('element')
        return node
    }, [commit, setNodes, setEdges])

    /** `afterAdd` : suit un addNode de la même action, déjà mémorisé (une seule étape d'annulation) */
    const connect = useCallback((sourceId: string, targetId: string, { afterAdd = false } = {}) => {
        const source = current.current.nodes.find((node) => node.id === sourceId)
        if (!source) return
        const edge = newOut(source, targetId, current.current.edges)
        if (!edge) return
        if (!afterAdd) commit()
        setEdges((all) => {
            // Le début n'a qu'une suite : la nouvelle remplace l'ancienne
            const kept = source.type === 'start' ? all.filter((candidate) => !(candidate.type === 'next' && candidate.source === source.id)) : all
            return [...kept.map((candidate) => ({ ...candidate, selected: false })), { ...edge, selected: true }]
        })
        setNodes((all) => all.map((node) => (node.selected ? { ...node, selected: false } : node)))
        setFocusEdgeId(edge.id)
        setTab('element')
        setCollapsed(false)
    }, [commit, setEdges, setNodes])

    const isValidConnection: IsValidConnection<FlowEdge> = useCallback((connection) => {
        const source = current.current.nodes.find((node) => node.id === connection.source)
        const target = current.current.nodes.find((node) => node.id === connection.target)
        if (!source || !target || source.id === target.id) return false
        return ['start', 'page', 'router'].includes(source.type) && !['start', 'note'].includes(target.type)
    }, [])

    const onConnect = useCallback((connection: Connection) => connect(connection.source, connection.target), [connect])

    /** Lien lâché dans le vide : nouvelle page à cet endroit, reliée. */
    const onConnectEnd = useCallback((event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
        if (state.isValid || !state.fromNode || state.toNode || state.fromHandle?.type !== 'source') return
        const point = 'changedTouches' in event ? event.changedTouches[0] : event
        const page = addNode('page', flow.screenToFlowPosition({ x: point.clientX, y: point.clientY - 40 }))
        connect(state.fromNode.id, page.id, { afterAdd: true })
    }, [addNode, connect, flow])

    /** Pose le nœud en attente là où l'auteur a cliqué (coin haut-gauche légèrement décalé : le curseur tombe sur l'en-tête). */
    function place(event: { clientX: number, clientY: number }) {
        if (!placing) return
        const at = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY })
        const node = addNode(placing.type, { x: at.x - 20, y: at.y - 14 })
        if (placing.from) connect(placing.from, node.id, { afterAdd: true })
        setPlacing(null)
        setGhost(null)
    }

    const actions: StudioActions = {
        nodes, edges, variables, meta, numbers, focusEdgeId,
        selectNode,
        selectEdge: focusEdge,
        clearFocusEdge: () => setFocusEdgeId(null),
        updateNodeData: (id, update) => {
            commit(`node:${id}`)
            setNodes((all) => all.map((node) => (node.id === id ? { ...node, data: update(node.data as never) } as FlowNode : node)))
        },
        updateEdgeData: (id, update) => {
            commit(`edge:${id}`)
            setEdges((all) => all.map((edge) => (edge.id === id ? { ...edge, data: update(edge.data as never) } as FlowEdge : edge)))
        },
        setEdgeTarget: (id, target) => {
            commit()
            setEdges((all) => all.map((edge) => (edge.id === id ? { ...edge, target } : edge)))
        },
        addOut: (sourceId, target) => {
            if (target !== 'new-page') return connect(sourceId, target)
            // « Nouvelle page » : l'auteur clique où la poser, elle est reliée ensuite
            setPlacing({ type: 'page', from: sourceId })
        },
        moveOut: (edgeId, delta) => {
            const edge = current.current.edges.find((candidate) => candidate.id === edgeId)
            if (!edge || edge.type === 'next') return
            const siblings = current.current.edges
                .filter((candidate) => candidate.source === edge.source && candidate.type === edge.type && !(candidate.type === 'route' && candidate.data?.default))
                .sort((a, b) => ((a.type !== 'next' && a.data?.order) || 0) - ((b.type !== 'next' && b.data?.order) || 0))
            const index = siblings.findIndex((candidate) => candidate.id === edgeId)
            const swap = siblings[index + delta]
            if (!swap) return
            commit()
            // Renumérote toute la liste (1, 2, 3…) après l'échange
            const ordered = [...siblings]
            ordered[index] = swap
            ordered[index + delta] = edge
            const orders = new Map(ordered.map((candidate, position) => [candidate.id, position + 1]))
            setEdges((all) => all.map((candidate) => (orders.has(candidate.id) && candidate.type !== 'next'
                ? { ...candidate, data: { ...candidate.data, order: orders.get(candidate.id)! } } as FlowEdge
                : candidate)))
        },
        remove: (target) => {
            if (target.kind === 'node') {
                const node = current.current.nodes.find((candidate) => candidate.id === target.id)
                if (!node || node.type === 'start') return
                void flow.deleteElements({ nodes: [{ id: target.id }] })
            } else {
                void flow.deleteElements({ edges: [{ id: target.id }] })
            }
        },
        setVariables: (next) => {
            commit('variables')
            setVariablesState(next)
        },
        setMeta: (next) => {
            commit('meta')
            setMetaState(next)
        },
        testFrom: (nodeId) => test(nodeId),
    }

    const graph = () => toGraph({ ...DEMO_STORY, ...meta, variables }, nodes, edges)

    function test(from?: string) {
        sessionStorage.setItem(LAB_STORAGE_KEY, JSON.stringify(graph()))
        // `t` : URL unique par test, le lecteur repart du graphe qui vient d'être enregistré
        router.push(`/lab/story/reader?source=studio&t=${Date.now()}${from ? `&from=${encodeURIComponent(from)}` : ''}`)
    }

    function publish() {
        if (alerts.length === 0) {
            toast({ tone: 'success', title: 'Prête à publier', description: 'Lab : rien n’est publié.' })
            return
        }
        setAlertsOpen(true)
        toast({ tone: 'warning', title: `${alerts.length} alerte${alerts.length > 1 ? 's' : ''} à corriger avant de publier` })
    }

    function resetDemo() {
        commit()
        sessionStorage.removeItem(LAB_STORAGE_KEY)
        setNodes(toFlowNodes(DEMO_STORY))
        setEdges(toFlowEdges(DEMO_STORY))
        setVariablesState(DEMO_STORY.variables)
        setMetaState({ title: DEMO_STORY.title, blurb: DEMO_STORY.blurb })
        void flow.fitView({ duration: 300 })
    }

    // ------------------------------------------------------------- Raccourcis clavier

    const shortcuts = useRef({ undo, redo })
    useEffect(() => {
        shortcuts.current = { undo, redo }
    })
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (isTyping(event.target)) return
            const key = event.key.toLowerCase()
            if ((event.ctrlKey || event.metaKey) && key === 'z') {
                event.preventDefault()
                if (event.shiftKey) shortcuts.current.redo()
                else shortcuts.current.undo()
                return
            }
            if ((event.ctrlKey || event.metaKey) && key === 'y') {
                event.preventDefault()
                shortcuts.current.redo()
                return
            }
            if (event.ctrlKey || event.metaKey || event.altKey) return
            if (key === 'escape') setPlacing(null)
            const addable = ADDABLE.find((item) => item.key.toLowerCase() === key)
            if (addable) setPlacing((current) => (current?.type === addable.type && !current.from ? null : { type: addable.type }))
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [])

    const context: StudioContextValue = useMemo(() => ({
        numbers,
        outCounts,
        warnings: new Set(alerts.map((alert) => alert.nodeId)),
        variables,
        selectEdge,
    }), [numbers, outCounts, alerts, variables, selectEdge])

    const pageCount = nodes.filter((node) => node.type === 'page').length
    const choiceCount = edges.filter((edge) => edge.type === 'choice').length

    return (
        <StudioContext.Provider value={context}>
            <div className="flex h-dvh flex-col bg-background text-foreground">
                {/* Barre supérieure (52 px) */}
                <header className="flex h-13 shrink-0 items-center gap-3 border-b border-border bg-surface px-3">
                    <Button variant="ghost" size="sm" icon="arrow-left" href="/lab/story">Mes histoires</Button>
                    <span className="h-5.5 w-px bg-border" />
                    <div className="flex min-w-0 flex-col leading-tight">
                        <span className="truncate text-sm font-semibold">{meta.title}</span>
                        <span className="inline-flex items-center gap-1 text-xs text-muted">
                            <Icon name="cloud-check" size={12} /> Brouillon · lab, rien n&apos;est enregistré
                        </span>
                    </div>
                    <div className="ml-auto flex items-center gap-1.5">
                        <Button variant="ghost" size="sm" onClick={resetDemo}>Réinitialiser la démo</Button>
                        <Tooltip content="Annuler" shortcut="Ctrl Z" side="bottom">
                            <Button variant="ghost" size="sm" icon="undo-2" aria-label="Annuler" disabled={history.undo === 0} onClick={undo} />
                        </Tooltip>
                        <Tooltip content="Rétablir" shortcut="Ctrl Y" side="bottom">
                            <Button variant="ghost" size="sm" icon="redo-2" aria-label="Rétablir" disabled={history.redo === 0} onClick={redo} />
                        </Tooltip>
                        <span className="mx-1 h-5.5 w-px bg-border" />
                        <Button variant="secondary" size="sm" icon="play" onClick={() => test()}>Tester</Button>
                        <Button size="sm" icon="upload" onClick={publish}>Publier</Button>
                    </div>
                </header>

                <div className="flex min-h-0 flex-1">
                    <div
                        ref={canvasRef}
                        className="relative min-w-0 flex-1"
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
                            onBeforeDelete={async () => {
                                // Le début n'est jamais supprimé : `deletable: false` (toFlowNodes) l'exclut de toute suppression
                                commit()
                                return true
                            }}
                            onNodeClick={() => { setPlacing(null); setTab('element') }}
                            onEdgeClick={() => { setPlacing(null); setTab('element') }}
                            onPaneClick={(event) => {
                                setAlertsOpen(false)
                                if (placing) place(event)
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
                            // Vue initiale lisible (zoom ≥ 0,6) ; centrée sur l'élément de ?select= s'il y en a un
                            fitViewOptions={{ padding: 0.12, minZoom: 0.6, maxZoom: 1, nodes: initialFocus }}
                            minZoom={0.2}
                            className={cn(placing && '[&_.react-flow__pane]:cursor-crosshair')}
                        >
                            <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} />
                            <Controls position="bottom-left" showInteractive={false} />
                            <MiniMap position="bottom-right" pannable zoomable nodeColor={minimapColor} style={{ width: 170, height: 110 }} />

                            {/* Barre d'outils verticale */}
                            <Panel position="top-left">
                                <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-1 shadow-md">
                                    {ADDABLE.map((item) => (
                                        <ToolButton
                                            key={item.type}
                                            icon={item.icon}
                                            label={`Placer : ${item.label}`}
                                            shortcut={item.key}
                                            active={placing?.type === item.type}
                                            onClick={() => setPlacing(placing?.type === item.type ? null : { type: item.type })}
                                        />
                                    ))}
                                </div>
                            </Panel>

                            {/* Statistiques + alertes */}
                            <Panel position="top-right">
                                <div className="relative">
                                    <button
                                        type="button"
                                        aria-expanded={alertsOpen}
                                        onClick={() => setAlertsOpen((open) => !open)}
                                        className="inline-flex h-8 cursor-pointer items-center gap-2.5 rounded-md border border-border bg-surface px-3 text-small shadow-md"
                                    >
                                        <span><strong>{pageCount}</strong> pages</span>
                                        <span><strong>{choiceCount}</strong> choix</span>
                                        <span className={cn('inline-flex items-center gap-1', alerts.length ? 'text-warning' : 'text-success')}>
                                            <Icon name={alerts.length ? 'triangle-alert' : 'circle-check'} size={14} />
                                            {alerts.length ? `${alerts.length} alerte${alerts.length > 1 ? 's' : ''}` : 'aucune alerte'}
                                        </span>
                                    </button>
                                    {alertsOpen && alerts.length > 0 && (
                                        <ul className="absolute top-full right-0 mt-2 flex w-80 flex-col rounded-lg border border-border bg-surface p-1 shadow-lg">
                                            {alerts.map((alert, index) => (
                                                <li key={index}>
                                                    <button
                                                        type="button"
                                                        onClick={() => { centerOnNode(alert.nodeId); setAlertsOpen(false) }}
                                                        className="flex w-full cursor-pointer items-start gap-2 rounded-md px-2.5 py-2 text-left text-small hover:bg-hover"
                                                    >
                                                        <Icon name="triangle-alert" size={14} className="mt-0.5 shrink-0 text-warning" /> {alert.text}
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </Panel>
                        </ReactFlow>

                        {placing && (
                            <>
                                <div className="pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2 rounded-md bg-foreground px-3 py-1.5 text-small text-background shadow-md">
                                    Clique sur le canevas pour placer {placing.type === 'end' ? 'la fin' : placing.type === 'router' ? "l'aiguillage" : placing.type === 'note' ? 'la note' : 'la page'}
                                    {placing.from && ' (elle sera reliée par un nouveau choix)'} · Échap pour annuler
                                </div>
                                {ghost && (
                                    <div
                                        aria-hidden="true"
                                        style={{ left: ghost.x - 20 * flow.getZoom(), top: ghost.y - 14 * flow.getZoom(), width: 224 * flow.getZoom(), height: 96 * flow.getZoom() }}
                                        className="pointer-events-none absolute z-10 rounded-node border-2 border-dashed border-primary-text bg-primary-soft"
                                    />
                                )}
                            </>
                        )}
                    </div>

                    <SidePanel
                        selection={selection}
                        tab={tab}
                        onTab={setTab}
                        collapsed={collapsed}
                        onCollapse={setCollapsed}
                        actions={actions}
                    />
                </div>
            </div>
        </StudioContext.Provider>
    )
}

function ToolButton(
    { icon, label, shortcut, active, onClick }:
    { icon: IconName, label: string, shortcut: string, /** Outil (bascule) ; absent pour une action */ active?: boolean, onClick: () => void }
) {
    return (
        <Tooltip content={label} shortcut={shortcut} side="right">
            <button
                type="button"
                aria-label={label}
                aria-pressed={active}
                onClick={onClick}
                className="grid size-8 cursor-pointer place-items-center rounded-md text-muted transition-colors duration-150 hover:bg-hover hover:text-foreground aria-pressed:bg-primary-soft aria-pressed:text-primary-text"
            >
                <Icon name={icon} size={16} />
            </button>
        </Tooltip>
    )
}
