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
import { MenuItem, Tooltip } from "@/components/ui/Overlay"
import { cn } from "@/lib/cn"
import { diagnose, type DiagnosticCode } from "@/story/diagnostics"
import { canConnect, connect, createNode, removeElements, type AddableNodeType } from "@/story/edit"
import type { Position, StoryGraph, Variable } from "@/story/format"
import { removeMedia } from "@/story/media"
import { storyGraphSchema } from "@/story/schema"
import type { MediaDto, MediaQuota } from "@/services/story-media"
import { PanelContext, type PanelActions } from "../panel/context"
import { MediaContext, useMediaLibrary } from "../panel/media"
import type { Selection } from "../panel/ElementPanel"
import { SidePanel, type PanelTab } from "../panel/SidePanel"
import { variableNameError } from "../panel/VariablesPanel"
import { StoryTester, type TestStart } from "../test/StoryTester"
import { CanvasContext, type CanvasContextValue, type CanvasTarget } from "./context"
import { ContextMenu } from "./ContextMenu"
import { DIAGNOSTIC_LABELS } from "./diagnostic-labels"
import { edgeTypes } from "./edges"
import { MARKER, nodeLabel, nodeTitle, toFlowEdge, toFlowNode, toGraph, type FlowEdge, type FlowNode } from "./flow"
import { minimapColor, nodeTypes } from "./nodes"
import { SaveStatus } from "./SaveStatus"
import { useAutosave } from "./useAutosave"
import { useHistory } from "./useHistory"

/**
 * Studio (docs/DESIGN.md §5 « Studio », étapes « canevas » et « panneau latéral ») : placement des nœuds au clic,
 * liens par glisser-déposer, suppression, panneau d'édition (élément sélectionné, variables), annuler / rétablir,
 * alertes du moteur, sauvegarde automatique, souris et menu contextuel (ADR 0028).
 * L'état vit dans les nœuds / liens xyflow + les variables ; le graphe (`toGraph`) en est dérivé pour les règles du
 * moteur (`@/story/edit`, `@/story/diagnostics`) et l'enregistrement. Toute modification produit un nouveau graphe,
 * appliqué par `apply` (une étape d'annulation par `commit`).
 */
export function StudioEditor(
    { slug, title, graph, media }:
    { slug: string, title: string, graph: StoryGraph, media: { data: MediaDto[], meta: MediaQuota } }
) {
    return (
        <ReactFlowProvider>
            <Editor slug={slug} title={title} initialGraph={graph} initialMedia={media} />
        </ReactFlowProvider>
    )
}

type Snapshot = { nodes: FlowNode[], edges: FlowEdge[], variables: Variable[] }
/** Placement en cours (décision PO 2026-12-03 : l'auteur choisit où poser un nouveau nœud) ; `from` : à relier depuis ce nœud. */
type Placing = { type: AddableNodeType, from?: string }
/** Menu contextuel ouvert (`x`, `y` : point du clic à l'écran) : sur le canevas (`at` : ce point dans le graphe) ou sur un élément. */
type ContextMenuState = { x: number, y: number, target: { kind: 'pane', at: Position } | CanvasTarget }

/** `here` : entrée du menu contextuel du canevas qui pose ce nœud au point du clic. */
const TOOLS: { type: AddableNodeType, label: string, here: string, icon: IconName, key: string }[] = [
    { type: 'page', label: 'Page', here: 'Nouvelle page ici', icon: 'file-text', key: 'P' },
    { type: 'end', label: 'Fin', here: 'Nouvelle fin ici', icon: 'flag', key: 'F' },
    { type: 'router', label: 'Aiguillage', here: 'Nouvel aiguillage ici', icon: 'git-branch', key: 'A' },
    { type: 'note', label: 'Note', here: 'Nouvelle note ici', icon: 'sticky-note', key: 'N' },
]

/** Premier champ de saisie du panneau : il prend le focus au double-clic sur un élément. */
const FIRST_FIELD = 'aside[aria-label="Panneau"] :is(input:not([type="hidden"]), textarea, select):not(:disabled)'

const PLACING_HINT: Record<AddableNodeType, string> = { page: 'la page', end: 'la fin', router: "l'aiguillage", note: 'la note' }

/** Le curseur pointe l'en-tête du nœud posé (coin haut-gauche légèrement décalé). */
const PLACE_OFFSET = { x: 20, y: 14 }

function isTyping(target: EventTarget | null): boolean {
    return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
}

function Editor(
    { slug, title, initialGraph, initialMedia }:
    { slug: string, title: string, initialGraph: StoryGraph, initialMedia: { data: MediaDto[], meta: MediaQuota } }
) {
    const flow = useReactFlow<FlowNode, FlowEdge>()
    const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initialGraph.nodes.map(toFlowNode))
    const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(initialGraph.edges.map(toFlowEdge))
    const [variables, setVariables] = useState<Variable[]>(initialGraph.variables)
    const [tab, setTab] = useState<PanelTab>('element')
    const [collapsed, setCollapsed] = useState(false)
    /** Lien créé depuis le panneau : son libellé prend le focus */
    const [focusEdgeId, setFocusEdgeId] = useState<string | null>(null)
    /** Noms de variables invalides en cours de saisie (le graphe garde le dernier nom valide) */
    const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({})
    const [placing, setPlacing] = useState<Placing | null>(null)
    /** Position du curseur dans le canevas (aperçu du nœud à placer) */
    const [ghost, setGhost] = useState<{ x: number, y: number } | null>(null)
    const [alertsOpen, setAlertsOpen] = useState(false)
    const [menu, setMenu] = useState<ContextMenuState | null>(null)
    /** Demande de focus sur le premier champ du panneau (incrémentée à chaque double-clic) */
    const [focusRequest, setFocusRequest] = useState(0)
    /** Test en cours (ADR 0042) : graphe figé au clic (modifications non enregistrées comprises) et point de départ */
    const [testing, setTesting] = useState<(TestStart & { graph: StoryGraph }) | null>(null)
    const testingRef = useRef(false)
    useEffect(() => {
        testingRef.current = testing !== null
    })

    const graph = useMemo(() => toGraph({ ...initialGraph, variables }, nodes, edges), [initialGraph, variables, nodes, edges])
    const latestGraph = useRef(graph)
    useEffect(() => {
        latestGraph.current = graph
    })

    // Saisie invalide dans le panneau (ou graphe que l'API refuserait) : rien n'est envoyé
    const invalid = useMemo(
        () => Object.entries(nameDrafts).some(([id, draft]) => variables.some((variable) => variable.id === id)
            && variableNameError(draft, id, variables) !== null)
            || !storyGraphSchema.safeParse(graph).success,
        [nameDrafts, variables, graph],
    )
    const autosave = useAutosave(slug, graph, { blocked: invalid })
    const history = useHistory<Snapshot>({ nodes, edges, variables }, (snapshot) => {
        setNodes(snapshot.nodes)
        setEdges(snapshot.edges)
        setVariables(snapshot.variables)
        // Les brouillons de noms se rapportent à l'état quitté : on repart des noms enregistrés
        setNameDrafts({})
    })
    const { commit, rewrite } = history

    // Média supprimé partout (ADR 0039) : l'API a déjà retiré ses blocs du graphe enregistré ; on les retire de
    // l'état et de tous les instantanés d'annulation (ils citeraient un média disparu : sauvegarde refusée).
    const withoutMedia = useCallback((list: FlowNode[], mediaId: string) => (
        removeMedia({ ...initialGraph, nodes: list } as StoryGraph, mediaId).nodes as FlowNode[]
    ), [initialGraph])
    const onMediaRemoved = useCallback((mediaId: string) => {
        setNodes((current) => withoutMedia(current, mediaId))
        rewrite((snapshot) => ({ ...snapshot, nodes: withoutMedia(snapshot.nodes, mediaId) }))
    }, [setNodes, rewrite, withoutMedia])
    const media = useMediaLibrary(slug, initialMedia, onMediaRemoved)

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
     * Applique un graphe produit par le moteur ou le panneau : les nœuds / liens déjà présents gardent leur objet
     * xyflow (dimensions mesurées, sélection) avec leurs nouvelles données ; les nouveaux sont ajoutés, les absents
     * retirés. `select` : nouvelle sélection (sinon, celle d'avant).
     */
    const apply = useCallback((next: StoryGraph, select?: string[]) => {
        const selected = (id: string, previous?: boolean) => (select ? select.includes(id) : Boolean(previous))
        setNodes((all) => {
            const byId = new Map(all.map((node) => [node.id, node]))
            return next.nodes.map((node) => {
                const existing = byId.get(node.id)
                const updated = !existing ? toFlowNode(node)
                    : existing.data === node.data ? existing
                        : { ...existing, data: node.data, ariaLabel: nodeLabel(node) } as FlowNode
                return { ...updated, selected: selected(node.id, existing?.selected) }
            })
        })
        setEdges((all) => {
            const byId = new Map(all.map((edge) => [edge.id, edge]))
            return next.edges.map((edge) => {
                const existing = byId.get(edge.id)
                const updated = !existing ? toFlowEdge(edge)
                    : { ...existing, target: edge.target, ...('data' in edge ? { data: edge.data } : {}) } as FlowEdge
                return { ...updated, selected: selected(edge.id, existing?.selected) }
            })
        })
        if (next.variables !== latestGraph.current.variables) {
            setVariables(next.variables)
            // Liste des variables changée (ajout, suppression, renommage valide) : un brouillon invalide est
            // abandonné, le champ réaffiche le nom enregistré (évite un brouillon devenu valide mais jamais appliqué)
            setNameDrafts({})
        }
    }, [setNodes, setEdges])

    const selectEdge = useCallback((id: string) => {
        setPlacing(null)
        setTab('element')
        setEdges((all) => all.map((edge) => ({ ...edge, selected: edge.id === id })))
        setNodes((all) => all.map((node) => (node.selected ? { ...node, selected: false } : node)))
    }, [setNodes, setEdges])

    const selectNode = useCallback((id: string) => {
        setPlacing(null)
        setTab('element')
        setNodes((all) => all.map((node) => ({ ...node, selected: node.id === id })))
        setEdges((all) => all.map((edge) => (edge.selected ? { ...edge, selected: false } : edge)))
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

    // ------------------------------------------------------------- Souris : double-clic, clic droit (ADR 0028)

    /** Sélectionne l'élément, ouvre le panneau (onglet Élément) et met le focus sur son premier champ. */
    const openInPanel = useCallback((target: CanvasTarget) => {
        if (target.kind === 'node') selectNode(target.id)
        else selectEdge(target.id)
        setCollapsed(false)
        setFocusRequest((count) => count + 1)
    }, [selectNode, selectEdge])

    // Après le rendu du panneau sur l'élément : focus sur son premier champ (« Titre », « Texte du choix »…)
    useEffect(() => {
        if (focusRequest === 0) return
        const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>(FIRST_FIELD)?.focus())
        return () => cancelAnimationFrame(frame)
    }, [focusRequest])

    const openMenu = useCallback((event: ReactMouseEvent | MouseEvent, target: ContextMenuState['target']) => {
        event.preventDefault()
        setPlacing(null)
        setGhost(null)
        setAlertsOpen(false)
        setMenu({ x: event.clientX, y: event.clientY, target })
    }, [])

    /** Menu contextuel du canevas : point du clic dans le graphe, curseur sur l'en-tête du nœud posé (comme le placement). */
    const openPaneMenu = useCallback((event: ReactMouseEvent | MouseEvent) => {
        const at = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY })
        openMenu(event, { kind: 'pane', at: { x: at.x - PLACE_OFFSET.x, y: at.y - PLACE_OFFSET.y } })
    }, [flow, openMenu])

    /** « Supprimer » du menu contextuel : mêmes règles que `Suppr` (le Début reste, les liens d'un nœud partent avec lui). */
    const removeTarget = useCallback((target: CanvasTarget) => {
        const next = removeElements(latestGraph.current, target.kind === 'node' ? { nodeIds: [target.id] } : { edgeIds: [target.id] })
        commit()
        apply(next)
    }, [apply, commit])

    function place(event: ReactMouseEvent) {
        if (!placing) return
        const at = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY })
        addNode(placing.type, { x: at.x - PLACE_OFFSET.x, y: at.y - PLACE_OFFSET.y }, placing.from)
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
            // Test ouvert par-dessus le canevas : ses touches (1–9, Échap…) ne pilotent pas l'éditeur
            if (testingRef.current || isTyping(event.target)) return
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
        () => ({ numbers, outCounts, warnings, variables, selectEdge, openInPanel, openMenu }),
        [numbers, outCounts, warnings, variables, selectEdge, openInPanel, openMenu],
    )

    // ------------------------------------------------------------- Panneau latéral

    /** Élément affiché par le panneau : un seul nœud ou un seul lien sélectionné. */
    const selection: Selection = useMemo(() => {
        const selectedNodes = nodes.filter((node) => node.selected)
        const selectedEdges = edges.filter((edge) => edge.selected)
        if (selectedNodes.length === 1 && selectedEdges.length === 0) return { kind: 'node', id: selectedNodes[0].id }
        if (selectedEdges.length === 1 && selectedNodes.length === 0) return { kind: 'edge', id: selectedEdges[0].id }
        return null
    }, [nodes, edges])

    const panel: PanelActions = useMemo(() => ({
        graph,
        numbers,
        change: (next, { key, select } = {}) => {
            if (!next) return
            commit(key)
            apply(next, select)
            const created = select?.length === 1 && next.edges.some((edge) => edge.id === select[0]) ? select[0] : null
            if (created && !graph.edges.some((edge) => edge.id === created)) setFocusEdgeId(created)
        },
        selectNode,
        selectEdge,
        focusEdgeId,
        clearFocusEdge: () => setFocusEdgeId(null),
        placePageFrom: (sourceId) => setPlacing({ type: 'page', from: sourceId }),
        testFrom: (nodeId) => setTesting({ from: nodeId, graph }),
        nameDrafts,
        setNameDraft: (variableId, draft) => setNameDrafts((current) => {
            const rest = Object.fromEntries(Object.entries(current).filter(([id]) => id !== variableId))
            return draft === null ? rest : { ...rest, [variableId]: draft }
        }),
    }), [graph, numbers, commit, apply, selectNode, selectEdge, focusEdgeId, nameDrafts])

    /** Entrées du menu contextuel : canevas = poser un nœud au point du clic ; élément = ouvrir, supprimer (pas le Début). */
    function menuItems(target: ContextMenuState['target']) {
        if (target.kind === 'pane') {
            return TOOLS.map((tool) => (
                <MenuItem key={tool.type} icon={tool.icon} onClick={() => addNode(tool.type, target.at)}>{tool.here}</MenuItem>
            ))
        }
        const isStart = target.kind === 'node' && nodes.some((node) => node.id === target.id && node.type === 'start')
        return (
            <>
                <MenuItem icon="pen-tool" onClick={() => openInPanel(target)}>Ouvrir dans le panneau</MenuItem>
                {!isStart && <MenuItem icon="trash-2" danger onClick={() => removeTarget(target)}>Supprimer</MenuItem>}
            </>
        )
    }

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
                        <Button variant="secondary" size="sm" icon="play" onClick={() => setTesting({ from: null, graph })}>Tester</Button>
                        <span className="mx-1 h-5.5 w-px bg-border" />
                        <Tooltip content="Annuler" shortcut="Ctrl Z" side="bottom">
                            <Button variant="ghost" size="sm" icon="undo-2" aria-label="Annuler" disabled={!history.canUndo} onClick={history.undo} />
                        </Tooltip>
                        <Tooltip content="Rétablir" shortcut="Ctrl Y" side="bottom">
                            <Button variant="ghost" size="sm" icon="redo-2" aria-label="Rétablir" disabled={!history.canRedo} onClick={history.redo} />
                        </Tooltip>
                    </div>
                </div>

                <div className="flex min-h-0 flex-1">
                    <div
                        role="region"
                        aria-label="Canevas"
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
                            onBeforeDelete={onBeforeDelete}
                            onNodeClick={() => { setPlacing(null); setTab('element') }}
                            onEdgeClick={() => { setPlacing(null); setTab('element') }}
                            onPaneClick={(event) => {
                                setAlertsOpen(false)
                                place(event)
                            }}
                            onNodeDoubleClick={(_, node) => openInPanel({ kind: 'node', id: node.id })}
                            onEdgeDoubleClick={(_, edge) => openInPanel({ kind: 'edge', id: edge.id })}
                            onPaneContextMenu={openPaneMenu}
                            onNodeContextMenu={(event, node) => openMenu(event, { kind: 'node', id: node.id })}
                            onEdgeContextMenu={(event, edge) => openMenu(event, { kind: 'edge', id: edge.id })}
                            deleteKeyCode={testing ? null : ['Delete', 'Backspace']}
                            // Souris (ADR 0028) : clic = sélection (Maj + clic = multiple), glisser dans le vide = sélection
                            // par zone, clic molette glissé ou Espace + glisser = déplacer, molette = zoom, double-clic = panneau
                            selectionOnDrag
                            // Seuls le clic molette et Espace + glisser déplacent le canevas : pas de défilement automatique
                            // quand le rectangle de sélection approche du bord
                            autoPanOnSelection={false}
                            panOnDrag={[1]}
                            panActivationKeyCode="Space"
                            multiSelectionKeyCode="Shift"
                            zoomOnScroll
                            zoomOnDoubleClick={false}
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
                                    Clique sur le canevas pour placer {PLACING_HINT[placing.type]}
                                    {placing.from && ' (elle sera reliée)'} · Échap pour annuler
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

                        {menu && (
                            <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>
                                {menuItems(menu.target)}
                            </ContextMenu>
                        )}
                    </div>

                    <PanelContext.Provider value={panel}>
                        <MediaContext.Provider value={media}>
                            <SidePanel selection={selection} tab={tab} onTab={setTab} collapsed={collapsed} onCollapse={setCollapsed} />
                        </MediaContext.Provider>
                    </PanelContext.Provider>
                </div>
            </div>

            {testing && (
                <StoryTester
                    title={title}
                    graph={testing.graph}
                    media={media.items}
                    start={testing}
                    onClose={(nodeId) => {
                        setTesting(null)
                        // « Éditer » : le nœud courant du test est sélectionné et ouvert dans le panneau
                        if (nodeId && nodes.some((node) => node.id === nodeId)) {
                            selectNode(nodeId)
                            setCollapsed(false)
                        }
                    }}
                />
            )}
        </CanvasContext.Provider>
    )
}
