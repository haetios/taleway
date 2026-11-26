'use client'

import {
    Background, BackgroundVariant, BaseEdge, Controls, EdgeLabelRenderer, Handle, MarkerType, MiniMap, Position,
    ReactFlow, ReactFlowProvider, getBezierPath, getSmoothStepPath,
    useEdgesState, useNodesState,
    type Edge, type EdgeProps, type Node, type NodeProps,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { createContext, useContext, useMemo, useState } from "react"
import type { LabTheme } from "../_lib/themes"
import { Ic } from "./Ic"

// ----------------------------------------------------------------- Données démo

type Kind = 'start' | 'page' | 'end'
type StoryNodeData = { label: string, kind: Kind, num: number, excerpt: string, blocks: number, choices: number, vertical: boolean, ending?: 'good' | 'bad' }
type ChoiceEdgeData = { label?: string, cond?: string, fx?: string, step: boolean }
type StoryNodeT = Node<StoryNodeData, 'story'>
type ChoiceEdgeT = Edge<ChoiceEdgeData, 'choice'>

const RAW_NODES: { id: string, rank: number, lane: number, label: string, kind: Kind, excerpt: string, blocks: number, ending?: 'good' | 'bad' }[] = [
    { id: 'n1', rank: 0, lane: 1, kind: 'start', label: 'Prologue', excerpt: 'Le ferry vous dépose sur l’île de Kerros à la tombée du jour.', blocks: 3 },
    { id: 'n2', rank: 1, lane: 1, kind: 'page', label: 'La tempête', excerpt: 'Le vent se lève d’un coup. Au loin, le phare est éteint.', blocks: 4 },
    { id: 'n3', rank: 2, lane: 0, kind: 'page', label: 'La porte du phare', excerpt: 'Une porte en chêne, entrouverte, grince au rythme des rafales.', blocks: 2 },
    { id: 'n4', rank: 2, lane: 2, kind: 'page', label: 'Le sentier des falaises', excerpt: 'Le chemin longe le vide. Une trappe rouillée affleure dans l’herbe.', blocks: 3 },
    { id: 'n5', rank: 3, lane: 0, kind: 'page', label: 'L’escalier en colimaçon', excerpt: 'Deux cent douze marches. Vous les comptez pour ne pas penser.', blocks: 2 },
    { id: 'n6', rank: 3, lane: 2, kind: 'page', label: 'La cave inondée', excerpt: 'L’eau monte jusqu’aux genoux. Une vieille lanterne flotte.', blocks: 5 },
    { id: 'n7', rank: 4, lane: 1, kind: 'page', label: 'Le gardien', excerpt: '« Vous n’auriez pas dû venir », murmure le vieil homme.', blocks: 6 },
    { id: 'n8', rank: 5, lane: 0, kind: 'end', label: 'La lumière revient', excerpt: 'Le faisceau balaie la mer. Le ferry rentre au port.', blocks: 2, ending: 'good' },
    { id: 'n9', rank: 5, lane: 2, kind: 'end', label: 'Naufrage', excerpt: 'La mer vous emporte avec le secret de Kerros.', blocks: 2, ending: 'bad' },
]

const RAW_EDGES: { id: string, source: string, target: string, label?: string, cond?: string, fx?: string }[] = [
    { id: 'e1', source: 'n1', target: 'n2' },
    { id: 'e2', source: 'n2', target: 'n3', label: 'Frapper à la porte' },
    { id: 'e3', source: 'n2', target: 'n4', label: 'Longer les falaises' },
    { id: 'e4', source: 'n3', target: 'n5', label: 'Monter l’escalier', fx: 'courage += 1' },
    { id: 'e5', source: 'n4', target: 'n6', label: 'Descendre par la trappe', fx: 'lanterne = vrai' },
    { id: 'e6', source: 'n5', target: 'n7', label: 'Pousser la porte du haut' },
    { id: 'e7', source: 'n6', target: 'n7', label: 'Remonter par le puits', cond: 'lanterne == vrai' },
    { id: 'e8', source: 'n6', target: 'n9', label: 'Nager vers le large' },
    { id: 'e9', source: 'n7', target: 'n8', label: 'Rallumer la lanterne', cond: 'huile ≥ 2', fx: 'fin = "lumière"' },
    { id: 'e10', source: 'n7', target: 'n9', label: 'Fuir dans la tempête' },
]

// ----------------------------------------------------------------- Contexte

const StudioCtx = createContext<{ selectEdge: (id: string) => void }>({ selectEdge: () => { } })

// ----------------------------------------------------------------- Nœud

const KIND_LABEL: Record<Kind, string> = { start: 'Début', page: 'Page', end: 'Fin' }
const KIND_ICON: Record<Kind, string> = { start: 'play', page: 'file-text', end: 'flag' }

function StoryNodeView({ data, selected }: NodeProps<StoryNodeT>) {
    const icon = KIND_ICON[data.kind]
    return (
        <div className={`node ${selected ? 'is-selected' : ''}`} data-kind={data.kind}>
            {data.kind !== 'start' && <Handle type="target" position={data.vertical ? Position.Top : Position.Left} />}
            <div className="node-head">
                <Ic n={icon} size={12} />
                {KIND_LABEL[data.kind]}
                <span className="num">#{data.num}</span>
            </div>
            <div className="node-title">
                <span className="node-icon"><Ic n={icon} size={13} /></span>
                <span>
                    {data.label}
                    <span className="pill-meta">{KIND_LABEL[data.kind]} · {data.kind === 'end' ? (data.ending === 'good' ? 'fin heureuse' : 'fin tragique') : `${data.choices} choix`}</span>
                </span>
            </div>
            <div className="node-excerpt">{data.excerpt}</div>
            <div className="node-foot">
                <span><Ic n="layers" size={12} /> {data.blocks} blocs</span>
                {data.kind !== 'end' && <span><Ic n="git-branch" size={12} /> {data.choices} choix</span>}
                {data.kind === 'end' && (
                    <span style={{ color: data.ending === 'good' ? 'var(--c-success)' : 'var(--c-danger)' }}>
                        <Ic n={data.ending === 'good' ? 'sun' : 'moon'} size={12} /> {data.ending === 'good' ? 'Heureuse' : 'Tragique'}
                    </span>
                )}
            </div>
            {data.kind !== 'end' && <Handle type="source" position={data.vertical ? Position.Bottom : Position.Right} />}
        </div>
    )
}

// ----------------------------------------------------------------- Arête (choix)

function ChoiceEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected, markerEnd }: EdgeProps<ChoiceEdgeT>) {
    const { selectEdge } = useContext(StudioCtx)
    const p = { sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition }
    const [path, lx, ly] = data?.step ? getSmoothStepPath({ ...p, borderRadius: 12 }) : getBezierPath(p)
    return (
        <>
            <BaseEdge id={id} path={path} markerEnd={markerEnd} style={data?.cond ? { strokeDasharray: '6 5' } : undefined} />
            {data?.label && (
                <EdgeLabelRenderer>
                    <div
                        className={`edge-label nodrag nopan ${selected ? 'is-selected' : ''}`}
                        data-cond={data.cond ? 'true' : 'false'}
                        style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)`, cursor: 'pointer' }}
                        onClick={() => selectEdge(id)}
                        title={[data.cond && `Condition : ${data.cond}`, data.fx && `Effet : ${data.fx}`].filter(Boolean).join('\n')}
                    >
                        {data.cond && <Ic n="lock" size={11} className="ico-cond" />}
                        <span className="lbl">{data.label}</span>
                        {data.fx && <Ic n="zap" size={11} className="ico-fx" />}
                    </div>
                </EdgeLabelRenderer>
            )}
        </>
    )
}

const nodeTypes = { story: StoryNodeView }
const edgeTypes = { choice: ChoiceEdge }

// ----------------------------------------------------------------- Studio

type PanelTab = 'page' | 'choice' | 'vars' | 'triggers'

export default function StudioDemo({ theme }: { theme: LabTheme }) {
    return (
        <ReactFlowProvider>
            <Studio theme={theme} />
        </ReactFlowProvider>
    )
}

function Studio({ theme }: { theme: LabTheme }) {
    const L = theme.layout
    const vertical = L.flow === 'vertical'

    const initial = useMemo(() => {
        const nodes: StoryNodeT[] = RAW_NODES.map((n, i) => ({
            id: n.id,
            type: 'story',
            position: vertical ? { x: n.lane * 280, y: n.rank * 185 } : { x: n.rank * 390, y: n.lane * 150 },
            selected: n.id === 'n7',
            data: {
                label: n.label, kind: n.kind, num: i + 1, excerpt: n.excerpt, blocks: n.blocks, ending: n.ending, vertical,
                choices: RAW_EDGES.filter((e) => e.source === n.id).length,
            },
        }))
        const edges: ChoiceEdgeT[] = RAW_EDGES.map((e) => ({
            id: e.id, source: e.source, target: e.target, type: 'choice',
            markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: theme.colors.edge },
            data: { label: e.label, cond: e.cond, fx: e.fx, step: L.edge === 'step' },
        }))
        return { nodes, edges }
    }, [vertical, L.edge, theme.colors.edge])

    const [nodes, , onNodesChange] = useNodesState<StoryNodeT>(initial.nodes)
    const [edges, setEdges, onEdgesChange] = useEdgesState<ChoiceEdgeT>(initial.edges)
    const [tab, setTab] = useState<PanelTab>('page')
    const [collapsed, setCollapsed] = useState(false)
    const [tool, setTool] = useState<'select' | 'pan' | 'page' | 'end' | 'note'>('select')
    const [selNodeId, setSelNodeId] = useState('n7')
    const [selEdgeId, setSelEdgeId] = useState('e9')

    const selNode = nodes.find((n) => n.id === selNodeId) ?? nodes[6]
    const selEdge = edges.find((e) => e.id === selEdgeId) ?? edges[8]

    const ctx = useMemo(() => ({
        selectEdge: (id: string) => {
            setSelEdgeId(id); setTab('choice'); setCollapsed(false)
            setEdges((eds) => eds.map((e) => ({ ...e, selected: e.id === id })))
        },
    }), [setEdges])

    const floating = L.panel === 'floating'
    const panelW = floating ? 392 : 0

    return (
        <StudioCtx.Provider value={ctx}>
            <div className="studio">
                {/* ---------- Barre du studio */}
                <div className="studio-bar">
                    <button className="btn btn-ghost btn-sm"><Ic n="arrow-left" /> Mes histoires</button>
                    <span className="divider" style={{ width: 1, height: 22 }} />
                    <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
                        <span style={{ fontWeight: 600, fontSize: 14 }}>Le Phare de Kerros</span>
                        <span className="muted" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Ic n="cloud-check" size={12} /> Enregistré il y a 12 s · Brouillon
                        </span>
                    </div>
                    <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button className="btn btn-ghost btn-sm btn-icon" title="Annuler (Ctrl+Z)"><Ic n="undo-2" /></button>
                        <button className="btn btn-ghost btn-sm btn-icon" title="Rétablir (Ctrl+Y)"><Ic n="redo-2" /></button>
                        <span className="divider" style={{ width: 1, height: 22, margin: '0 4px' }} />
                        <button className="btn btn-secondary btn-sm"><Ic n="bug" /> Tester</button>
                        <button className="btn btn-primary btn-sm"><Ic n="upload" /> Publier</button>
                    </div>
                </div>

                <div className="studio-body">
                    {/* ---------- Canvas */}
                    <div className="studio-canvas">
                        <ReactFlow
                            nodes={nodes}
                            edges={edges}
                            onNodesChange={onNodesChange}
                            onEdgesChange={onEdgesChange}
                            nodeTypes={nodeTypes}
                            edgeTypes={edgeTypes}
                            onNodeClick={(_, n) => { setSelNodeId(n.id); setTab('page'); setCollapsed(false) }}
                            onEdgeClick={(_, e) => ctx.selectEdge(e.id)}
                            fitView
                            fitViewOptions={{
                                nodes: [{ id: 'n3' }, { id: 'n4' }, { id: 'n5' }, { id: 'n6' }, { id: 'n7' }],
                                padding: { top: '60px', bottom: '60px', left: '70px', right: `${panelW + 40}px` },
                                maxZoom: 1,
                            }}
                            minZoom={0.3}
                            panOnDrag={tool === 'pan' ? true : [1, 2]}
                            selectionOnDrag={tool === 'select'}
                            panOnScroll
                        >
                            <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} />
                            <Controls position="bottom-left" showInteractive={false} />
                            <MiniMap
                                position="bottom-right"
                                style={{ marginRight: panelW + 15, width: 170, height: 110 }}
                                pannable zoomable
                                nodeBorderRadius={4}
                                nodeColor={(n) => {
                                    const k = (n.data as StoryNodeData).kind
                                    return k === 'start' ? theme.colors.kStart : k === 'end' ? theme.colors.kEnd : theme.colors.kPage
                                }}
                            />
                        </ReactFlow>

                        {/* Barre d'outils */}
                        <div className="toolbar" role="toolbar">
                            {([
                                ['select', 'mouse-pointer-2', 'Sélection', 'V'],
                                ['pan', 'hand', 'Déplacer', 'H'],
                            ] as const).map(([k, icon, tip, key]) => (
                                <button key={k} className="tool" aria-pressed={tool === k} onClick={() => setTool(k)}>
                                    <Ic n={icon} size={17} />
                                    <span className="tip tooltip">{tip} <kbd>{key}</kbd></span>
                                </button>
                            ))}
                            <span className="tool-sep" />
                            {([
                                ['page', 'file-text', 'Nouvelle page', 'P'],
                                ['end', 'flag', 'Nouvelle fin', 'F'],
                                ['note', 'sticky-note', 'Note d’auteur', 'N'],
                            ] as const).map(([k, icon, tip, key]) => (
                                <button key={k} className="tool" aria-pressed={tool === k} onClick={() => setTool(k)}>
                                    <Ic n={icon} size={17} />
                                    <span className="tip tooltip">{tip} <kbd>{key}</kbd></span>
                                </button>
                            ))}
                            <span className="tool-sep" />
                            <button className="tool"><Ic n="search" size={17} /><span className="tip tooltip">Rechercher une page <kbd>Ctrl K</kbd></span></button>
                        </div>

                        <div className="canvas-hint">
                            <span><Ic n="git-branch" size={12} /> 9 pages · 10 choix</span>
                            <span style={{ color: 'var(--c-warning)', display: 'inline-flex', alignItems: 'center', gap: 4 }}><Ic n="triangle-alert" size={12} /> 1 page sans issue</span>
                        </div>
                    </div>

                    {/* ---------- Panneau latéral */}
                    <aside className={`side-panel ${collapsed ? 'is-collapsed' : ''}`}>
                        {L.panelNav === 'rail' && (
                            <nav className="rail">
                                {([
                                    ['page', 'file-text', 'Page'],
                                    ['choice', 'git-branch', 'Choix'],
                                    ['vars', 'variable', 'Variables'],
                                    ['triggers', 'zap', 'Déclencheurs'],
                                ] as const).map(([k, icon, tip]) => (
                                    <button key={k} role="tab" className="rail-btn" aria-selected={!collapsed && tab === k} onClick={() => { setTab(k); setCollapsed(false) }}>
                                        <Ic n={icon} size={18} />
                                        <span className="tip tooltip">{tip}</span>
                                    </button>
                                ))}
                                <span className="rail-sep" />
                                <button className="rail-btn"><Ic n="music" size={18} /><span className="tip tooltip">Sons</span></button>
                                <button className="rail-btn"><Ic n="palette" size={18} /><span className="tip tooltip">Apparence</span></button>
                                <div style={{ marginTop: 'auto' }} />
                                <button className="rail-btn" onClick={() => setCollapsed(!collapsed)}>
                                    <Ic n="panel-right-close" size={18} />
                                    <span className="tip tooltip">{collapsed ? 'Ouvrir' : 'Réduire'} le panneau</span>
                                </button>
                                <button className="rail-btn"><Ic n="settings" size={18} /><span className="tip tooltip">Réglages de l’histoire</span></button>
                            </nav>
                        )}

                        <div className="panel-main">
                            {L.panelNav === 'tabs' && (
                                <div className="panel-tabs" role="tablist">
                                    {([
                                        ['page', 'Page'],
                                        ['choice', 'Choix'],
                                        ['vars', 'Variables'],
                                        ['triggers', 'Déclencheurs'],
                                    ] as const).map(([k, label]) => (
                                        <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>
                                    ))}
                                    <button className="btn btn-ghost btn-sm btn-icon" style={{ marginLeft: 'auto', alignSelf: 'center' }} title="Réduire"
                                        onClick={() => setCollapsed(true)}>
                                        <Ic n="panel-right-close" />
                                    </button>
                                </div>
                            )}

                            <div className="panel-scroll">
                                {tab === 'page' && <PageTab node={selNode} edges={edges} nodes={nodes} onPickEdge={ctx.selectEdge} />}
                                {tab === 'choice' && <ChoiceTab edge={selEdge} nodes={nodes} />}
                                {tab === 'vars' && <VarsTab />}
                                {tab === 'triggers' && <TriggersTab />}
                            </div>

                            {tab === 'page' && (
                                <div className="panel-foot">
                                    <button className="btn btn-danger-ghost btn-sm"><Ic n="trash-2" /> Supprimer</button>
                                    <button className="btn btn-secondary btn-sm" style={{ marginLeft: 'auto' }}><Ic n="play" /> Tester d’ici</button>
                                </div>
                            )}
                        </div>
                    </aside>
                    {collapsed && L.panelNav === 'tabs' && (
                        <button className="btn btn-secondary btn-sm" style={{ position: 'absolute', top: 12, right: 12, zIndex: 20 }} onClick={() => setCollapsed(false)}>
                            <Ic n="sliders-horizontal" /> Panneau
                        </button>
                    )}
                </div>
            </div>
        </StudioCtx.Provider>
    )
}

// ----------------------------------------------------------------- Onglets du panneau

function PageTab({ node, edges, nodes, onPickEdge }: { node: StoryNodeT, edges: ChoiceEdgeT[], nodes: StoryNodeT[], onPickEdge: (id: string) => void }) {
    const out = edges.filter((e) => e.source === node.id)
    const k = node.data.kind
    return (
        <>
            <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <span className="badge" style={{ ['--tone' as string]: k === 'start' ? 'var(--k-start)' : k === 'end' ? 'var(--k-end)' : 'var(--k-page)' }}>
                        <Ic n={KIND_ICON[k]} size={11} /> {KIND_LABEL[k]}
                    </span>
                    <span className="mono muted" style={{ fontSize: 12 }}>#{node.data.num}</span>
                    <button className="btn btn-ghost btn-sm btn-icon" style={{ marginLeft: 'auto' }}><Ic n="ellipsis" /></button>
                </div>
                <input className="input" style={{ fontSize: 17, fontWeight: 600, height: 'calc(var(--control-h) + 4px)' }} defaultValue={node.data.label} key={node.id} />
            </div>

            <div>
                <div className="panel-section-title">
                    <span className="eyebrow">Contenu</span>
                    <span className="muted" style={{ fontSize: 12 }}>142 mots · ~1 min</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="block">
                        <span className="handle"><Ic n="grip-vertical" size={14} /></span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="block-head"><span style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}><Ic n="type" size={12} /> Paragraphe</span><Ic n="ellipsis" size={14} /></div>
                            <p className="reading" style={{ fontSize: 14, lineHeight: 1.6 }}>
                                {node.data.excerpt} Il vous dévisage, <span className="var-token">{'{nom}'}</span>, comme s’il vous attendait depuis des années.
                            </p>
                        </div>
                    </div>
                    <div className="block">
                        <span className="handle"><Ic n="grip-vertical" size={14} /></span>
                        <div style={{ flex: 1, minWidth: 0, display: 'flex', gap: 10, alignItems: 'center' }}>
                            <div style={{ width: 56, height: 42, borderRadius: 'var(--r-sm)', flex: 'none', background: 'linear-gradient(135deg,#2b3a55,#7a8fb0)' }} />
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <div className="truncate" style={{ fontSize: 13, fontWeight: 500 }}>gardien-lanterne.jpg</div>
                                <div className="muted" style={{ fontSize: 12 }}>Image · 1280×720 · texte alt ✓</div>
                            </div>
                            <Ic n="image" size={14} className="muted" />
                        </div>
                    </div>
                    <div className="block">
                        <span className="handle"><Ic n="grip-vertical" size={14} /></span>
                        <div style={{ flex: 1, minWidth: 0, display: 'flex', gap: 10, alignItems: 'center' }}>
                            <span className="node-icon" style={{ ['--kc' as string]: 'var(--c-accent)', width: 32, height: 32 }}><Ic n="volume-2" size={15} /></span>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <div className="truncate" style={{ fontSize: 13, fontWeight: 500 }}>vent-tempete.mp3</div>
                                <div className="muted" style={{ fontSize: 12 }}>Son d’ambiance · 0:42</div>
                            </div>
                            <label className="choice-row" style={{ fontSize: 12 }}><Ic n="repeat" size={13} /> Boucle <input type="checkbox" className="switch" defaultChecked /></label>
                        </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                        <button className="btn btn-soft btn-sm"><Ic n="type" /> Texte</button>
                        <button className="btn btn-soft btn-sm"><Ic n="image" /> Image</button>
                        <button className="btn btn-soft btn-sm"><Ic n="music" /> Son</button>
                    </div>
                </div>
            </div>

            <div>
                <div className="panel-section-title">
                    <span className="eyebrow">Choix sortants · {out.length}</span>
                    <button className="btn btn-ghost btn-sm"><Ic n="plus" /> Ajouter</button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {out.length === 0 && <p className="muted" style={{ fontSize: 13 }}>Page de fin : aucun choix.</p>}
                    {out.map((e) => {
                        const target = nodes.find((n) => n.id === e.target)
                        return (
                            <button key={e.id} className="block" style={{ alignItems: 'center', textAlign: 'left', width: '100%' }} onClick={() => onPickEdge(e.id)}>
                                <Ic n="arrow-right" size={14} className="muted" />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: 13.5, fontWeight: 500 }}>{e.data?.label}</div>
                                    <div className="muted" style={{ fontSize: 12 }}>→ {target?.data.label}</div>
                                </div>
                                {e.data?.cond && <span className="badge" style={{ ['--tone' as string]: 'var(--c-warning)' }}><Ic n="lock" size={10} /> {e.data.cond}</span>}
                                {e.data?.fx && <span className="badge" style={{ ['--tone' as string]: 'var(--c-accent)' }}><Ic n="zap" size={10} /></span>}
                            </button>
                        )
                    })}
                </div>
            </div>
        </>
    )
}

function Sel({ value, options, className = '' }: { value: string, options: string[], className?: string }) {
    return (
        <span className="select-wrap">
            <select className={`select input-sm ${className}`} defaultValue={value}>
                {options.map((o) => <option key={o}>{o}</option>)}
            </select>
            <Ic n="chevron-down" size={14} />
        </span>
    )
}

function ChoiceTab({ edge, nodes }: { edge: ChoiceEdgeT, nodes: StoryNodeT[] }) {
    const src = nodes.find((n) => n.id === edge.source)
    const tgt = nodes.find((n) => n.id === edge.target)
    return (
        <>
            <div>
                <div className="muted" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                    {src?.data.label} <Ic n="arrow-right" size={12} /> {tgt?.data.label}
                </div>
                <div className="field">
                    <label className="label">Texte du choix</label>
                    <input className="input" defaultValue={edge.data?.label ?? ''} key={edge.id} placeholder="Ex : Ouvrir la porte" />
                    <span className="hint">Affiché au lecteur sous forme de bouton.</span>
                </div>
            </div>
            <div className="field">
                <label className="label">Mène à</label>
                <Sel value={tgt?.data.label ?? ''} options={nodes.map((n) => n.data.label)} />
            </div>

            <div>
                <div className="panel-section-title">
                    <span className="eyebrow">Conditions d’affichage</span>
                    <span className="muted" style={{ fontSize: 12 }}>sinon : choix grisé</span>
                </div>
                <div className="cond-group">
                    <span className="muted" style={{ fontSize: 12 }}>Toutes ces conditions :</span>
                    <div className="cond-row">
                        <Sel value="huile" options={['huile', 'courage', 'lanterne', 'nom']} />
                        <Sel value="≥" options={['==', '!=', '<', '≤', '>', '≥']} />
                        <input className="input input-sm" defaultValue="2" type="number" />
                        <button className="btn btn-ghost btn-sm btn-icon"><Ic n="x" /></button>
                    </div>
                    <div className="cond-row">
                        <Sel value="lanterne" options={['huile', 'courage', 'lanterne', 'nom']} />
                        <Sel value="==" options={['==', '!=']} />
                        <Sel value="vrai" options={['vrai', 'faux']} />
                        <button className="btn btn-ghost btn-sm btn-icon"><Ic n="x" /></button>
                    </div>
                    <button className="btn btn-ghost btn-sm btn-start"><Ic n="plus" /> Condition</button>
                </div>
                <div className="divider-label" style={{ margin: '10px 0' }}>OU</div>
                <button className="btn btn-secondary btn-sm btn-block" style={{ borderStyle: 'dashed' }}><Ic n="plus" /> Groupe de conditions</button>
            </div>

            <div>
                <div className="panel-section-title"><span className="eyebrow">Effets quand le lecteur choisit</span></div>
                <div className="cond-row">
                    <Sel value="courage" options={['huile', 'courage', 'lanterne', 'nom']} />
                    <Sel value="+=" options={['=', '+=', '-=']} />
                    <input className="input input-sm" defaultValue="1" type="number" />
                    <button className="btn btn-ghost btn-sm btn-icon"><Ic n="x" /></button>
                </div>
                <button className="btn btn-ghost btn-sm btn-start" style={{ marginTop: 6 }}><Ic n="plus" /> Effet</button>
            </div>
        </>
    )
}

function VarsTab() {
    const vars = [
        { name: 'courage', type: 'nombre', value: '0', visible: true },
        { name: 'huile', type: 'nombre', value: '1', visible: true },
        { name: 'lanterne', type: 'booléen', value: 'faux', visible: false },
        { name: 'nom', type: 'texte', value: 'Maël', visible: false },
    ]
    return (
        <>
            <div className="alert" style={{ ['--tone' as string]: 'var(--c-info)' }}>
                <Ic n="info" className="ico" />
                <div style={{ fontSize: 13 }}>Les variables <strong style={{ display: 'inline' }}>visibles</strong> s’affichent dans l’inventaire du lecteur.</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="var-row eyebrow" style={{ fontSize: 10.5 }}><span>Nom</span><span>Type</span><span>Initiale</span><span><Ic n="eye" size={12} /></span><span /></div>
                {vars.map((v) => (
                    <div key={v.name} className="var-row">
                        <input className="input input-sm mono" defaultValue={v.name} />
                        <Sel value={v.type} options={['nombre', 'booléen', 'texte']} />
                        {v.type === 'booléen'
                            ? <Sel value={v.value} options={['vrai', 'faux']} />
                            : <input className="input input-sm" defaultValue={v.value} />}
                        <input type="checkbox" className="check" defaultChecked={v.visible} title="Visible par le lecteur" />
                        <button className="btn btn-ghost btn-sm btn-icon"><Ic n="trash-2" /></button>
                    </div>
                ))}
                <div className="var-row">
                    <input className="input input-sm mono is-error" defaultValue="courage" />
                    <Sel value="nombre" options={['nombre', 'booléen', 'texte']} />
                    <input className="input input-sm" defaultValue="0" />
                    <input type="checkbox" className="check" />
                    <button className="btn btn-ghost btn-sm btn-icon"><Ic n="trash-2" /></button>
                </div>
                <span className="hint is-error">« courage » existe déjà.</span>
            </div>
            <button className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }}><Ic n="plus" /> Variable</button>
        </>
    )
}

function TriggersTab() {
    return (
        <>
            <p className="muted" style={{ fontSize: 13 }}>Évalués après chaque choix. Le premier déclencheur valide l’emporte.</p>
            {[
                { when: [['courage', '<', '0']], then: 'Aller à « Naufrage »', icon: 'route' },
                { when: [['huile', '≥', '3'], ['lanterne', '==', 'vrai']], then: 'succès = « Gardien de la flamme »', icon: 'zap' },
            ].map((t, i) => (
                <div key={i} className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, boxShadow: 'none' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="badge"><Ic n="zap" size={10} /> Déclencheur {i + 1}</span>
                        <input type="checkbox" className="switch" defaultChecked style={{ marginLeft: 'auto' }} />
                        <button className="btn btn-ghost btn-sm btn-icon"><Ic n="ellipsis" /></button>
                    </div>
                    <div style={{ fontSize: 13, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                        <span className="eyebrow" style={{ fontSize: 10.5 }}>Quand</span>
                        {t.when.map(([a, op, b], j) => (
                            <span key={j} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                                {j > 0 && <span className="muted">et</span>}
                                <span className="var-token">{a} {op} {b}</span>
                            </span>
                        ))}
                    </div>
                    <div style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span className="eyebrow" style={{ fontSize: 10.5 }}>Alors</span>
                        <Ic n={t.icon} size={13} className="text-primary" /> {t.then}
                    </div>
                </div>
            ))}
            <button className="btn btn-secondary btn-sm btn-block" style={{ borderStyle: 'dashed' }}><Ic n="plus" /> Déclencheur</button>
        </>
    )
}
