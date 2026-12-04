'use client'

import { useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react"
import { Button } from "@/components/ui/Button"
import { Segmented, Switch } from "@/components/ui/Choice"
import { Badge } from "@/components/ui/Feedback"
import { Icon } from "@/components/ui/Icon"
import { cn } from "@/lib/cn"
import { DEMO_STORY } from "../_lib/demo-story"
import {
    choicesFor, choose, formatValue, initialVariables, interpolate, jumpTo, nodeById, startReading, type ChoiceView, type ReadingState,
} from "../_lib/engine"
import { END_KIND_LABELS, type Block, type EndNode, type PageNode, type StoryGraph } from "../_lib/format"
import { LAB_STORAGE_KEY } from "../_studio/flow"
import { COMPANION_BUTTON, CompanionPanel } from "./CompanionPanel"
import { DebugPanel } from "./DebugPanel"

/**
 * LAB — lecteur (docs/DESIGN.md §5 « Lecteur ») : page par page, sauvegarde automatique (simulée en
 * localStorage, en vrai : POST /api/bookmark), compagnon (maquette) et mode debug.
 * Pas de barre de progression (décision PO 2026-12-03).
 * Source : histoire de démonstration, ou graphe du studio du lab (`?source=studio`, `&from=nœud`).
 */
export function ReaderLab() {
    const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false)
    // Next 16 garde l'état des pages déjà visitées : nouvelle URL (nouveau test du studio) = nouveau lecteur
    const key = useSearchParams().toString()
    if (!mounted) return <div className="min-h-dvh bg-background" aria-busy="true" />
    return <Reader key={key} />
}

const noopSubscribe = () => () => { }

const BOOKMARK_KEY = 'taleway-lab-bookmark'
const ENDINGS_KEY = 'taleway-lab-endings'

type TextSize = 'sm' | 'md' | 'lg'
const TEXT_SIZES: Record<TextSize, string> = { sm: '16.5px', md: '18.5px', lg: '21px' }

function readJson<T>(key: string, fallback: T): T {
    try {
        const raw = localStorage.getItem(key) ?? sessionStorage.getItem(key)
        return raw ? JSON.parse(raw) as T : fallback
    } catch {
        return fallback
    }
}

function Reader() {
    const searchParams = useSearchParams()
    const fromStudio = searchParams.get('source') === 'studio'
    const from = searchParams.get('from')

    const [graph] = useState<StoryGraph>(() => {
        if (!fromStudio) return DEMO_STORY
        try {
            const saved = sessionStorage.getItem(LAB_STORAGE_KEY)
            return saved ? JSON.parse(saved) as StoryGraph : DEMO_STORY
        } catch {
            return DEMO_STORY
        }
    })
    // Marque-page par source (démo / test du studio) : un test ne reprend pas la lecture de la démo
    const bookmarkKey = `${BOOKMARK_KEY}:${fromStudio ? 'studio' : 'demo'}`

    const [state, setState] = useState<ReadingState | null>(() => {
        // « Tester d'ici » : part du nœud demandé avec les valeurs initiales, même si le Début n'a pas de suite
        if (from) return jumpTo(graph, { nodeId: from, variables: initialVariables(graph), taken: [], history: [] }, from)
        return null // écran de titre
    })
    /** Lecture impossible (début sans suite, aiguillage sans route valide…) : message sur l'écran de titre */
    const [broken, setBroken] = useState(() => Boolean(from) && !state)
    const topRef = useRef<HTMLDivElement>(null)
    const [saved, setSaved] = useState<ReadingState | null>(() => fromStudio && from ? null : readJson<ReadingState | null>(bookmarkKey, null))
    const [endings, setEndings] = useState<string[]>(() => readJson<string[]>(ENDINGS_KEY, []))
    const [debug, setDebug] = useState(searchParams.get('debug') === '1' || fromStudio)
    const [companion, setCompanion] = useState(searchParams.get('companion') === '1')
    const [textSize, setTextSize] = useState<TextSize>('md')
    const [justSaved, setJustSaved] = useState(false)
    const savedTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

    const node = state ? nodeById(graph, state.nodeId) : undefined
    const page = node && (node.type === 'page' || node.type === 'end') ? node : undefined

    /** Nouvel état de lecture : sauvegarde automatique (marque-page) + fins découvertes. */
    const go = useCallback((next: ReadingState | null, { scroll = true } = {}) => {
        if (!next) {
            setBroken(true)
            return
        }
        setBroken(false)
        setState(next)
        setSaved(next)
        localStorage.setItem(bookmarkKey, JSON.stringify(next))
        const reached = nodeById(graph, next.nodeId)
        if (reached?.type === 'end') {
            setEndings((current) => {
                if (current.includes(reached.id)) return current
                const updated = [...current, reached.id]
                localStorage.setItem(ENDINGS_KEY, JSON.stringify(updated))
                return updated
            })
        }
        setJustSaved(true)
        clearTimeout(savedTimer.current)
        savedTimer.current = setTimeout(() => setJustSaved(false), 1500)
        // Haut de la nouvelle page (dans le lab, c'est l'overlay qui défile, pas la fenêtre)
        if (scroll) topRef.current?.scrollIntoView({ block: 'start' })
    }, [bookmarkKey, graph])

    useEffect(() => () => clearTimeout(savedTimer.current), [])

    const restart = useCallback(() => go(startReading(graph)), [go, graph])
    const choices = useMemo(() => (state ? choicesFor(graph, state, { debug }) : []), [graph, state, debug])

    // Touches 1–9 : choix correspondant (hors champs de saisie du mode debug)
    const pick = useRef<(index: number) => void>(() => { })
    useEffect(() => {
        pick.current = (index: number) => {
            const view = choices.filter((choice) => choice.status !== 'hidden')[index]
            if (view?.status === 'available' && state) go(choose(graph, state, view.edge.id))
        }
    })
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null
            if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
            if (event.ctrlKey || event.metaKey || event.altKey) return
            if (/^[1-9]$/.test(event.key)) pick.current(Number(event.key) - 1)
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [])

    const visibleVariables = graph.variables.filter((variable) => variable.visible)

    return (
        <div ref={topRef} className="min-h-dvh bg-background text-foreground">
            {/* Barre du lecteur */}
            <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-md">
                <div className="flex h-14 items-center gap-3 px-3 sm:px-4">
                    <Button variant="ghost" size="sm" icon="arrow-left" href={fromStudio ? '/lab/story/studio' : '/lab/story'} aria-label={fromStudio ? 'Retour au studio' : 'Retour'} />
                    <div className="flex min-w-0 flex-col leading-tight">
                        <span className="truncate text-sm font-semibold">{graph.title}</span>
                        {/* Sous-titre : seulement si l'auteur affiche le titre de cette page (ou une fin) */}
                        {(!page || page.type === 'end' || page.data.showTitle) && (
                            <span className="truncate text-xs text-muted">{page ? page.data.title : 'Écran de titre'}</span>
                        )}
                    </div>
                    {state && visibleVariables.length > 0 && (
                        <div className="ml-2 hidden items-center gap-1.5 md:flex">
                            {visibleVariables.map((variable) => (
                                <Badge key={variable.id} tone="primary"><span className="font-mono">{variable.name}</span> {formatValue(state.variables[variable.id], variable)}</Badge>
                            ))}
                        </div>
                    )}
                    <div className="ml-auto flex items-center gap-2">
                        <Segmented<TextSize>
                            label="Taille du texte"
                            value={textSize}
                            onChange={setTextSize}
                            className="hidden sm:inline-flex"
                            options={[
                                { value: 'sm', label: <span className="text-xs">A</span> },
                                { value: 'md', label: <span className="text-sm">A</span> },
                                { value: 'lg', label: <span className="text-base">A</span> },
                            ]}
                        />
                        <span aria-live="polite" className={cn('hidden items-center gap-1 text-xs sm:inline-flex', justSaved ? 'text-success' : 'text-muted')}>
                            <Icon name={justSaved ? 'cloud-check' : 'bookmark'} size={14} /> {state ? (justSaved ? 'Sauvegardé' : 'Marque-page auto') : ''}
                        </span>
                        <Button
                            variant={companion ? 'soft' : 'ghost'}
                            size="sm"
                            icon={COMPANION_BUTTON.icon}
                            aria-pressed={companion}
                            onClick={() => setCompanion((open) => !open)}
                        >
                            {COMPANION_BUTTON.label}
                        </Button>
                        <Switch checked={debug} onChange={(e) => setDebug(e.target.checked)} className="text-small">
                            <Icon name="bug" size={15} /> Debug
                        </Switch>
                    </div>
                </div>
            </header>

            <div className="flex">
                {debug && (
                    <DebugPanel
                        graph={graph}
                        state={state}
                        onChange={(next, options) => go(next, options)}
                        onRestart={restart}
                    />
                )}

                <div className="min-w-0 flex-1 px-4 pt-10 pb-24 sm:px-7">
                    <div className="mx-auto w-full max-w-165">
                        {!state || !page
                            ? (
                                <TitleScreen
                                    graph={graph}
                                    broken={broken || (Boolean(state) && !page)}
                                    canResume={Boolean(saved)}
                                    onStart={restart}
                                    onResume={() => saved && setState(saved)}
                                />
                            )
                            : page.type === 'end'
                                ? <EndScreen graph={graph} end={page} state={state} endings={endings} textSize={textSize} onRestart={restart} />
                                : (
                                    <PageView
                                        graph={graph}
                                        page={page}
                                        state={state}
                                        choices={choices}
                                        textSize={textSize}
                                        onChoose={(edgeId) => go(choose(graph, state, edgeId))}
                                    />
                                )}
                    </div>
                </div>

                {companion && <CompanionPanel graph={graph} state={state} onClose={() => setCompanion(false)} />}
            </div>
        </div>
    )
}

// ----------------------------------------------------------------- Écrans

function TitleScreen(
    { graph, broken, canResume, onStart, onResume }:
    { graph: StoryGraph, broken: boolean, canResume: boolean, onStart: () => void, onResume: () => void }
) {
    return (
        <div className="flex flex-col items-start gap-5 pt-6">
            <div className="flex aspect-3/4 w-44 flex-col items-center justify-center gap-3 rounded-lg border border-border bg-surface-2 p-4 text-center text-muted shadow-sm">
                <Icon name="book-open" size={28} />
                <span className="font-serif text-base font-semibold text-foreground">{graph.title}</span>
            </div>
            <h1 className="font-serif text-[clamp(2rem,4vw,3.1rem)]">{graph.title}</h1>
            <p className="font-serif text-reading text-muted">{graph.blurb}</p>
            {broken && <p className="text-sm text-danger">Ce passage mène nulle part (aiguillage sans route valide, début sans suite…).</p>}
            <div className="flex flex-wrap gap-2.5">
                {canResume && <Button icon="bookmark" onClick={onResume}>Reprendre</Button>}
                <Button variant={canResume ? 'secondary' : 'primary'} icon="play" onClick={onStart}>
                    {canResume ? 'Recommencer' : 'Commencer'}
                </Button>
            </div>
        </div>
    )
}

function Blocks({ graph, blocks, state, textSize }: { graph: StoryGraph, blocks: Block[], state: ReadingState, textSize: TextSize }) {
    return (
        <div className="flex flex-col gap-5 font-serif leading-[1.75]" style={{ fontSize: TEXT_SIZES[textSize] } as CSSProperties}>
            {blocks.map((block) => block.type === 'text'
                ? <p key={block.id} className="whitespace-pre-wrap">{interpolate(block.text, graph, state.variables)}</p>
                : (
                    <figure key={block.id} className="overflow-hidden rounded-lg border border-border bg-surface-2">
                        {block.src
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={block.src} alt={block.alt} className="w-full object-cover" />
                            : <div className="flex aspect-video items-center justify-center gap-2 text-sm text-muted"><Icon name="image" size={18} /> Image de l&apos;auteur</div>}
                        {block.alt && <figcaption className="px-3 py-2 font-sans text-xs text-muted">{block.alt}</figcaption>}
                    </figure>
                ))}
        </div>
    )
}

function PageView(
    { graph, page, state, choices, textSize, onChoose }:
    { graph: StoryGraph, page: PageNode, state: ReadingState, choices: ChoiceView[], textSize: TextSize, onChoose: (edgeId: string) => void }
) {
    let number = 0
    return (
        <article>
            {page.data.showTitle && <h2 className="mb-6 font-serif text-[28px]">{page.data.title}</h2>}
            <Blocks graph={graph} blocks={page.data.blocks} state={state} textSize={textSize} />

            <ol className="mt-10 flex flex-col gap-2.5" aria-label="Choix">
                {choices.length === 0 && <li className="text-sm text-muted">Aucun choix possible ici : page sans issue.</li>}
                {choices.map((view) => {
                    const hidden = view.status === 'hidden'
                    const key = hidden ? null : ++number
                    return (
                        <li key={view.edge.id}>
                            <button
                                type="button"
                                disabled={view.status !== 'available'}
                                onClick={() => onChoose(view.edge.id)}
                                className={cn(
                                    'group flex w-full items-center gap-3 rounded-md border bg-surface px-4 py-3 text-left transition-[border-color,background-color] duration-150',
                                    view.status === 'available' && 'cursor-pointer border-border-strong hover:border-primary hover:bg-primary-soft',
                                    view.status === 'locked' && 'cursor-not-allowed border-dashed border-border-strong opacity-55',
                                    hidden && 'cursor-not-allowed border-dashed border-warning/60 bg-[color-mix(in_oklab,var(--warning)_6%,var(--surface))]',
                                )}
                            >
                                <span className="grid size-6 shrink-0 place-items-center rounded-sm border border-border-strong bg-surface-2 font-mono text-xs text-muted">
                                    {hidden ? <Icon name="eye" size={12} /> : view.status === 'locked' ? <Icon name="lock" size={12} /> : key}
                                </span>
                                <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="font-medium">{view.edge.data.label}</span>
                                    {view.reason && (
                                        <span className="text-xs text-muted">
                                            {hidden ? `Masqué au lecteur (debug) : ${view.reason}` : `Nécessite ${view.reason}`}
                                        </span>
                                    )}
                                </span>
                                {view.status === 'available' && (
                                    <Icon name="arrow-right" size={16} className="shrink-0 text-primary-text opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
                                )}
                            </button>
                        </li>
                    )
                })}
            </ol>
        </article>
    )
}

const END_TONES = { victory: 'success', defeat: 'danger', neutral: 'neutral', secret: 'accent' } as const

function EndScreen(
    { graph, end, state, endings, textSize, onRestart }:
    { graph: StoryGraph, end: EndNode, state: ReadingState, endings: string[], textSize: TextSize, onRestart: () => void }
) {
    const allEnds = graph.nodes.filter((candidate): candidate is EndNode => candidate.type === 'end')
    const found = allEnds.filter((candidate) => endings.includes(candidate.id))
    return (
        <article>
            <Badge tone={END_TONES[end.data.kind]}>Fin · {END_KIND_LABELS[end.data.kind]}</Badge>
            <h2 className="mt-3 mb-6 font-serif text-[28px]">{end.data.title}</h2>
            <Blocks graph={graph} blocks={end.data.blocks} state={state} textSize={textSize} />

            <section className="mt-10 rounded-lg border border-border bg-surface p-5">
                <h3 className="text-[15px]">Fins découvertes : {found.length} / {allEnds.length}</h3>
                <ul className="mt-3 flex flex-col gap-1.5 text-sm">
                    {allEnds.map((candidate) => {
                        const known = endings.includes(candidate.id)
                        return (
                            <li key={candidate.id} className={cn('flex items-center gap-2', !known && 'text-muted')}>
                                <Icon name={known ? 'flag' : 'lock'} size={14} />
                                {known ? candidate.data.title : candidate.data.kind === 'secret' ? 'Fin secrète' : '???'}
                            </li>
                        )
                    })}
                </ul>
                <p className="mt-3 text-xs text-muted">Parcours : {state.history.length} pages.</p>
            </section>

            <div className="mt-6 flex gap-2.5">
                <Button icon="repeat" onClick={onRestart}>Recommencer</Button>
                <Button variant="secondary" icon="compass" href="/lab/story">Autres histoires</Button>
            </div>
        </article>
    )
}
