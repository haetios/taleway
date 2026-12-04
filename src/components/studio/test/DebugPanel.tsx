'use client'

import { useState } from "react"
import { Button } from "@/components/ui/Button"
import { Checkbox } from "@/components/ui/Choice"
import { Field } from "@/components/ui/Field"
import { Icon } from "@/components/ui/Icon"
import { Input, Select } from "@/components/ui/Input"
import { cn } from "@/lib/cn"
import type { ReadingState } from "@/story/engine"
import { GRAPH_LIMITS, NODE_TYPE_LABELS, type StoryGraph, type StoryNode, type Variable, type VariableValue } from "@/story/format"

/** Libellé d'un nœud dans le debug : « Page · Le phare ». */
function nodeLabel(node: StoryNode | undefined): string {
    if (!node) return '?'
    return `${NODE_TYPE_LABELS[node.type]} · ${'title' in node.data ? node.data.title : node.id}`
}

const SECTION_TITLE = 'text-[11.5px] font-semibold tracking-[.09em] text-muted uppercase'

/**
 * Mode debug du test du studio (docs/DESIGN.md « Lecteur », ADR 0042) : panneau de 320 px à gauche. Nœud courant,
 * toutes les variables éditables (cachées comprises), « Aller à la page », parcours cliquable, Recommencer / Éditer.
 * `state` null : lecture impossible (rien à inspecter, seuls Recommencer / Éditer restent).
 */
export function DebugPanel(
    { graph, state, history, onVariable, onGo, onBack, onRestart, onEdit }:
    {
        graph: StoryGraph
        state: ReadingState | null
        /** Pages et fins traversées depuis le départ du test */
        history: string[]
        onVariable: (variableId: string, value: VariableValue) => void
        /** « Y aller » : page, fin ou aiguillage (traversé avec les valeurs actuelles) */
        onGo: (nodeId: string) => void
        /** Retour à l'entrée `index` du parcours */
        onBack: (index: number) => void
        onRestart: () => void
        onEdit: () => void
    }
) {
    const [target, setTarget] = useState('')
    const nodeById = (id: string) => graph.nodes.find((node) => node.id === id)
    const destinations = graph.nodes.filter((node) => node.type === 'page' || node.type === 'end' || node.type === 'router')

    return (
        <aside
            aria-label="Mode debug"
            className="flex w-80 shrink-0 flex-col gap-5 overflow-y-auto border-r border-border bg-surface px-4 py-4"
        >
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold tracking-[.09em] text-warning uppercase">
                <Icon name="bug" size={13} /> Mode debug · auteur
            </div>

            {state && (
                <>
                    <section className="flex flex-col gap-2">
                        <h3 className={SECTION_TITLE}>Nœud courant</h3>
                        <p className="text-sm">{nodeLabel(nodeById(state.nodeId))}</p>
                    </section>

                    <section className="flex flex-col gap-2.5">
                        <h3 className={SECTION_TITLE}>Variables</h3>
                        {graph.variables.length === 0 && <p className="text-xs text-muted">Aucune variable.</p>}
                        {graph.variables.map((variable) => (
                            <div key={variable.id} className="grid grid-cols-[minmax(0,1fr)_120px] items-center gap-2">
                                <span className="truncate font-mono text-small">
                                    {variable.name}
                                    {!variable.visible && <span className="ml-1 font-sans text-[11px] text-muted">(cachée)</span>}
                                </span>
                                <VariableInput
                                    variable={variable}
                                    value={state.variables[variable.id] ?? variable.initial}
                                    onChange={(value) => onVariable(variable.id, value)}
                                />
                            </div>
                        ))}
                    </section>

                    <section className="flex flex-col gap-2">
                        <Field label="Aller à la page">
                            <Select controlSize="sm" value={target} onChange={(e) => setTarget(e.target.value)}>
                                <option value="" disabled>Choisir…</option>
                                {destinations.map((node) => <option key={node.id} value={node.id}>{nodeLabel(node)}</option>)}
                            </Select>
                        </Field>
                        <Button variant="secondary" size="sm" icon="arrow-right" className="self-start" disabled={!target} onClick={() => onGo(target)}>
                            Y aller
                        </Button>
                    </section>

                    <section className="flex flex-col gap-2">
                        <h3 className={SECTION_TITLE}>Parcours ({history.length})</h3>
                        <ol className="flex flex-col gap-0.5">
                            {history.map((id, index) => {
                                const last = index === history.length - 1
                                const node = nodeById(id)
                                return (
                                    <li key={`${id}-${index}`}>
                                        <button
                                            type="button"
                                            disabled={last}
                                            title={last ? undefined : 'Revenir à cette page (valeurs actuelles conservées)'}
                                            onClick={() => onBack(index)}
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
                <Button variant="ghost" size="sm" icon="pen-tool" onClick={onEdit}>Éditer</Button>
            </div>
        </aside>
    )
}

/** Valeur d'une variable : case (oui-non), nombre (seule une saisie complète est transmise), texte. Nom accessible = nom. */
function VariableInput({ variable, value, onChange }: { variable: Variable, value: VariableValue, onChange: (value: VariableValue) => void }) {
    const [draft, setDraft] = useState<string | null>(null)
    if (variable.type === 'boolean') {
        return <Checkbox aria-label={variable.name} checked={value === true} onChange={(e) => onChange(e.target.checked)} />
    }
    if (variable.type === 'number') {
        return (
            <Input
                controlSize="sm"
                type="number"
                aria-label={variable.name}
                value={draft ?? String(value)}
                onChange={(e) => {
                    setDraft(e.target.value)
                    if (Number.isFinite(e.target.valueAsNumber)) onChange(e.target.valueAsNumber)
                }}
                onBlur={() => setDraft(null)}
            />
        )
    }
    return (
        <Input
            controlSize="sm"
            aria-label={variable.name}
            maxLength={GRAPH_LIMITS.textValueLength}
            value={String(value)}
            onChange={(e) => onChange(e.target.value)}
        />
    )
}
