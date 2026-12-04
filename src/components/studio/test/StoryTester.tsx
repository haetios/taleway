'use client'

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react"
import { EndView, PageView, ReaderBar, useChoiceKeys, useReaderPreferences } from "@/components/reader/parts"
import { useReaderSound } from "@/components/reader/useReaderSound"
import { Button } from "@/components/ui/Button"
import { Switch } from "@/components/ui/Choice"
import { Icon } from "@/components/ui/Icon"
import type { MediaDto } from "@/services/story-media"
import { choose, initialValues, jumpTo, startReading, type ReadingState } from "@/story/engine"
import type { StoryGraph, VariableValue } from "@/story/format"
import { readerView } from "@/story/reader-view"
import { DebugPanel } from "./DebugPanel"

/** Ouverture du test : depuis le début (« Tester ») ou depuis un nœud (« Tester d'ici »). */
export type TestStart = { from: string | null }

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

/**
 * Tab boucle dans la fenêtre : le `<dialog>` natif laisse sortir le focus vers le navigateur après son dernier
 * élément (Chromium).
 */
function trapFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== 'Tab') return
    const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => element.offsetParent !== null)
    if (focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
    }
}

/** Position de lecture du test + parcours (pages et fins traversées depuis le départ). */
type Run = { state: ReadingState | null, history: string[] }

function initialRun(graph: StoryGraph, from: string | null): Run {
    const state = from ? jumpTo(graph, { nodeId: from, variables: initialValues(graph), taken: [] }, from) : startReading(graph)
    return { state, history: state ? [state.nodeId] : [] }
}

/**
 * « Tester » du studio (docs/DESIGN.md « Lecteur » / « Studio », ADR 0042) : calque plein écran sur le canevas.
 * Le moteur tourne ICI, dans le navigateur de l'auteur, sur le graphe du canevas au moment du clic (modifications
 * non enregistrées comprises), avec le rendu de page du lecteur public. Rien n'est écrit en base ; la progression
 * n'est pas gardée. `onClose(nodeId)` : « Éditer » ou Échap (nœud à sélectionner) ; `onClose(null)` : « Retour au studio ».
 */
export function StoryTester(
    { title, graph, media, start, onClose }:
    { title: string, graph: StoryGraph, media: MediaDto[], start: TestStart, onClose: (nodeId: string | null) => void }
) {
    const dialog = useRef<HTMLDialogElement>(null)
    const [run, setRun] = useState<Run>(() => initialRun(graph, start.from))
    /** Change à chaque nouvelle page (sons, remontée en haut) ; pas quand on modifie une variable */
    const [pageKey, setPageKey] = useState(0)
    const [debug, setDebug] = useState(true)
    const { textSize, muted, changeTextSize, toggleMuted } = useReaderPreferences()

    const lookup = useMemo(() => {
        const files = new Map(media.map((file) => [file.id, { kind: file.kind, url: file.url }]))
        return (id: string) => files.get(id)
    }, [media])
    const page = useMemo(() => (run.state ? readerView(graph, run.state, lookup, { debug }) : null), [graph, run.state, lookup, debug])

    useReaderSound(page?.node.blocks ?? null, pageKey, muted)

    // Fenêtre modale native : focus piégé dedans, Échap → `cancel` → fermeture
    useEffect(() => {
        const element = dialog.current
        if (element && !element.open) element.showModal()
    }, [])

    /** Nouvelle position : la vue remonte en haut ; `null` = lecture impossible (message). */
    const go = (state: ReadingState | null, history: string[]) => {
        setRun(state ? { state, history } : { state: null, history: run.history })
        setPageKey((key) => key + 1)
        dialog.current?.querySelector('[data-tester-scroll]')?.scrollTo({ top: 0 })
    }
    const advance = (state: ReadingState | null) => go(state, state ? [...run.history, state.nodeId] : run.history)
    const restart = () => {
        const next = initialRun(graph, null)
        go(next.state, next.history)
    }

    useChoiceKeys(page, (choice) => run.state && advance(choose(graph, run.state, choice)))

    const setVariable = (variableId: string, value: VariableValue) => {
        if (!run.state) return
        setRun({ ...run, state: { ...run.state, variables: { ...run.state.variables, [variableId]: value } } })
    }

    const back = <Button variant="ghost" size="sm" icon="arrow-left" aria-label="Retour au studio" onClick={() => onClose(null)} />

    return (
        <dialog
            ref={dialog}
            aria-label="Tester l'histoire"
            aria-modal="true"
            onKeyDown={trapFocus}
            // Échap = « Éditer » (ADR 0042) : fermé, nœud courant sélectionné
            onCancel={(event) => {
                event.preventDefault()
                onClose(run.state?.nodeId ?? null)
            }}
            className="m-0 h-dvh max-h-none w-dvw max-w-none bg-background p-0 text-foreground backdrop:bg-foreground/40"
        >
            <div className="flex h-full flex-col">
                <ReaderBar
                    title={title}
                    page={page}
                    back={back}
                    extra={(
                        <Switch checked={debug} onChange={(e) => setDebug(e.target.checked)} className="text-small">
                            <Icon name="bug" size={15} /> Debug
                        </Switch>
                    )}
                    textSize={textSize}
                    onTextSize={changeTextSize}
                    muted={muted}
                    onToggleMuted={toggleMuted}
                />
                <div className="flex min-h-0 flex-1">
                    {debug && (
                        <DebugPanel
                            graph={graph}
                            state={run.state}
                            history={run.history}
                            onVariable={setVariable}
                            onGo={(nodeId) => run.state && advance(jumpTo(graph, run.state, nodeId))}
                            onBack={(index) => run.state && go({ ...run.state, nodeId: run.history[index] }, run.history.slice(0, index + 1))}
                            onRestart={restart}
                            onEdit={() => onClose(run.state?.nodeId ?? null)}
                        />
                    )}
                    <div data-tester-scroll className="min-w-0 flex-1 overflow-y-auto px-4 pt-10 pb-24 sm:px-7">
                        <div className="mx-auto w-full max-w-165">
                            {!page ? (
                                <div className="flex flex-col items-start gap-4">
                                    <p className="text-danger">Ce passage mène nulle part : vérifie les liens du Début et des aiguillages.</p>
                                    <Button icon="repeat" onClick={restart}>Recommencer</Button>
                                </div>
                            ) : page.node.type === 'end' ? (
                                <EndView
                                    key={pageKey}
                                    page={page}
                                    textSize={textSize}
                                    actions={(
                                        <>
                                            <Button icon="repeat" onClick={restart}>Recommencer</Button>
                                            <Button variant="secondary" icon="arrow-left" onClick={() => onClose(null)}>Retour au studio</Button>
                                        </>
                                    )}
                                />
                            ) : (
                                <PageView
                                    key={pageKey}
                                    page={page}
                                    textSize={textSize}
                                    pending={false}
                                    onChoose={(choice) => run.state && advance(choose(graph, run.state, choice))}
                                />
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </dialog>
    )
}
