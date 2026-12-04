'use client'

import { useState } from "react"
import { Button } from "@/components/ui/Button"
import { Field } from "@/components/ui/Field"
import { Icon } from "@/components/ui/Icon"
import { Select } from "@/components/ui/Input"
import { cn } from "@/lib/cn"
import { jumpTo, nodeById, type ReadingState } from "../_lib/engine"
import { NODE_TYPE_LABELS, type StoryGraph } from "../_lib/format"
import { ValueInput } from "../_studio/editors"

/**
 * LAB — mode debug du lecteur (panneau de 320 px, collant) : variables éditables, « Aller à la page »,
 * historique du parcours (cliquable), Recommencer / Éditer (ouvre le nœud courant dans le studio).
 */
export function DebugPanel(
    { graph, state, onChange, onRestart }:
    {
        graph: StoryGraph
        state: ReadingState | null
        /** `scroll: false` : édition d'une variable, la page ne remonte pas */
        onChange: (state: ReadingState | null, options?: { scroll?: boolean }) => void
        onRestart: () => void
    }
) {
    const [target, setTarget] = useState('')
    const destinations = graph.nodes.filter((node) => node.type === 'page' || node.type === 'end' || node.type === 'router')

    return (
        <aside
            aria-label="Mode debug"
            className="sticky top-14 flex h-[calc(100dvh-3.5rem)] w-80 shrink-0 flex-col gap-5 overflow-y-auto border-r border-border bg-surface px-4 py-4"
        >
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold tracking-[.09em] text-warning uppercase">
                <Icon name="bug" size={13} /> Mode debug · auteur
            </div>

            {!state ? (
                <p className="text-sm text-muted">Commence la lecture pour inspecter les variables et le parcours.</p>
            ) : (
                <>
                    <section className="flex flex-col gap-2.5">
                        <h3 className="text-[11.5px] font-semibold tracking-[.09em] text-muted uppercase">Nœud courant</h3>
                        <p className="text-sm">
                            {NODE_TYPE_LABELS[nodeById(graph, state.nodeId)?.type ?? 'page']} · <span className="font-mono text-xs text-muted">{state.nodeId}</span>
                        </p>
                    </section>

                    <section className="flex flex-col gap-2.5">
                        <h3 className="text-[11.5px] font-semibold tracking-[.09em] text-muted uppercase">Variables</h3>
                        {graph.variables.length === 0 && <p className="text-xs text-muted">Aucune variable.</p>}
                        {graph.variables.map((variable) => (
                            <div key={variable.id} className="grid grid-cols-[minmax(0,1fr)_120px] items-center gap-2">
                                <span className="truncate font-mono text-small">
                                    {variable.name}
                                    {!variable.visible && <span className="ml-1 font-sans text-[11px] text-muted">(cachée)</span>}
                                </span>
                                <ValueInput
                                    variable={variable}
                                    label={variable.name}
                                    value={state.variables[variable.id] ?? variable.initial}
                                    onChange={(value) => onChange({ ...state, variables: { ...state.variables, [variable.id]: value } }, { scroll: false })}
                                />
                            </div>
                        ))}
                    </section>

                    <section className="flex flex-col gap-2">
                        <Field label="Aller à la page">
                            <Select value={target} onChange={(e) => setTarget(e.target.value)}>
                                <option value="" disabled>Choisir…</option>
                                {destinations.map((node) => (
                                    <option key={node.id} value={node.id}>
                                        {NODE_TYPE_LABELS[node.type]} · {'title' in node.data ? node.data.title : node.id}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Button variant="secondary" size="sm" icon="arrow-right" className="self-start" disabled={!target} onClick={() => onChange(jumpTo(graph, state, target))}>
                            Y aller
                        </Button>
                    </section>

                    <section className="flex flex-col gap-2">
                        <h3 className="text-[11.5px] font-semibold tracking-[.09em] text-muted uppercase">Parcours ({state.history.length})</h3>
                        <ol className="flex flex-col gap-0.5">
                            {state.history.map((id, index) => {
                                const node = nodeById(graph, id)
                                const last = index === state.history.length - 1
                                return (
                                    <li key={`${id}-${index}`}>
                                        <button
                                            type="button"
                                            disabled={last}
                                            title={last ? undefined : 'Revenir à cette page (variables actuelles conservées)'}
                                            onClick={() => onChange({ ...state, nodeId: id, history: state.history.slice(0, index + 1) })}
                                            className={cn(
                                                'flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-small',
                                                last ? 'bg-primary-soft font-medium text-primary-text' : 'cursor-pointer hover:bg-hover',
                                            )}
                                        >
                                            <span className="w-5 font-mono text-[11px] text-muted">{index + 1}</span>
                                            <span className="truncate">{node && 'title' in node.data ? node.data.title : id}</span>
                                        </button>
                                    </li>
                                )
                            })}
                        </ol>
                    </section>
                </>
            )}

            <div className="mt-auto flex gap-2 border-t border-border pt-3">
                <Button variant="secondary" size="sm" icon="repeat" onClick={onRestart}>Recommencer</Button>
                <Button
                    variant="ghost"
                    size="sm"
                    icon="pen-tool"
                    href={`/lab/story/studio${state ? `?select=${encodeURIComponent(state.nodeId)}` : ''}`}
                >
                    Éditer
                </Button>
            </div>
        </aside>
    )
}
