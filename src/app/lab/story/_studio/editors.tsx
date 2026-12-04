'use client'

import { Button } from "@/components/ui/Button"
import { Input, Select, Textarea } from "@/components/ui/Input"
import { Icon } from "@/components/ui/Icon"
import type {
    Block, Comparison, ComparisonOp, Conditions, Effect, EffectOp, Variable, VariableValue,
} from "../_lib/format"
import { newId } from "./flow"

/**
 * LAB — éditeurs réutilisés par les panneaux : blocs de contenu, conditions (OU de groupes ET),
 * effets, valeur typée d'une variable.
 */

const NUMBER_OPS: ComparisonOp[] = ['==', '!=', '>=', '<=', '>', '<']
const EQUALITY_OPS: ComparisonOp[] = ['==', '!=']
const OP_LABELS: Record<ComparisonOp, string> = { '==': '=', '!=': '≠', '>=': '≥', '<=': '≤', '>': '>', '<': '<' }

/** Valeur par défaut d'un type (nouvelle condition / nouvel effet / changement de type). */
export function defaultValue(variable: Variable | undefined): VariableValue {
    if (!variable) return 0
    return variable.type === 'number' ? 0 : variable.type === 'boolean' ? true : ''
}

export function ValueInput(
    { variable, value, onChange, label }:
    { variable: Variable | undefined, value: VariableValue, onChange: (value: VariableValue) => void, label: string }
) {
    if (variable?.type === 'boolean') {
        return (
            <Select controlSize="sm" aria-label={label} value={value ? 'true' : 'false'} onChange={(e) => onChange(e.target.value === 'true')}>
                <option value="true">oui</option>
                <option value="false">non</option>
            </Select>
        )
    }
    if (variable?.type === 'number') {
        return <Input controlSize="sm" type="number" aria-label={label} value={Number(value)} onChange={(e) => onChange(Number(e.target.value))} />
    }
    return <Input controlSize="sm" aria-label={label} value={String(value)} onChange={(e) => onChange(e.target.value)} />
}

function VariableSelect(
    { variables, value, onChange }: { variables: Variable[], value: string, onChange: (id: string) => void }
) {
    return (
        <Select controlSize="sm" aria-label="Variable" value={value} onChange={(e) => onChange(e.target.value)} className="font-mono">
            {variables.map((variable) => <option key={variable.id} value={variable.id}>{variable.name}</option>)}
        </Select>
    )
}

// ----------------------------------------------------------------- Conditions

export function ConditionsEditor(
    { conditions, variables, onChange }:
    { conditions: Conditions, variables: Variable[], onChange: (conditions: Conditions) => void }
) {
    const first = variables[0]
    const newComparison = (): Comparison => ({ var: first?.id ?? '', op: '==', value: defaultValue(first) })

    const updateComparison = (g: number, c: number, patch: Partial<Comparison>) => {
        onChange(conditions.map((group, gi) => gi !== g ? group : group.map((comparison, ci) => {
            if (ci !== c) return comparison
            const next = { ...comparison, ...patch }
            // Changement de variable : valeur et opérateur remis d'aplomb pour le nouveau type
            if (patch.var !== undefined) {
                const variable = variables.find((candidate) => candidate.id === patch.var)
                next.value = defaultValue(variable)
                if (variable?.type !== 'number' && !EQUALITY_OPS.includes(next.op)) next.op = '=='
            }
            return next
        })))
    }

    const removeComparison = (g: number, c: number) => {
        onChange(conditions.map((group, gi) => gi !== g ? group : group.filter((_, ci) => ci !== c)).filter((group) => group.length > 0))
    }

    if (variables.length === 0) {
        return <p className="text-xs text-muted">Crée d&apos;abord une variable (onglet Variables).</p>
    }

    return (
        <div className="flex flex-col gap-2">
            {conditions.length === 0 && <p className="text-xs text-muted">Aucune condition : toujours disponible.</p>}
            {conditions.map((group, g) => (
                <div key={g} className="flex flex-col gap-2">
                    {g > 0 && <div className="text-center text-[11px] font-semibold tracking-[.09em] text-muted uppercase">ou</div>}
                    <div className="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-2.5">
                        <div className="text-[11px] font-semibold tracking-[.09em] text-muted uppercase">Toutes ces conditions</div>
                        {group.map((comparison, c) => {
                            const variable = variables.find((candidate) => candidate.id === comparison.var)
                            const ops = variable?.type === 'number' ? NUMBER_OPS : EQUALITY_OPS
                            return (
                                <div key={c} className="grid grid-cols-[minmax(0,1.3fr)_64px_minmax(0,1fr)_auto] items-center gap-1.5">
                                    <VariableSelect variables={variables} value={comparison.var} onChange={(id) => updateComparison(g, c, { var: id })} />
                                    <Select controlSize="sm" aria-label="Opérateur" value={comparison.op} onChange={(e) => updateComparison(g, c, { op: e.target.value as ComparisonOp })}>
                                        {ops.map((op) => <option key={op} value={op}>{OP_LABELS[op]}</option>)}
                                    </Select>
                                    <ValueInput variable={variable} value={comparison.value} label="Valeur" onChange={(value) => updateComparison(g, c, { value })} />
                                    <Button variant="ghost" size="sm" icon="x" aria-label="Retirer la condition" onClick={() => removeComparison(g, c)} />
                                </div>
                            )
                        })}
                        <Button
                            variant="ghost"
                            size="sm"
                            icon="plus"
                            className="self-start"
                            onClick={() => onChange(conditions.map((existing, gi) => gi === g ? [...existing, newComparison()] : existing))}
                        >
                            Et…
                        </Button>
                    </div>
                </div>
            ))}
            <Button variant="secondary" size="sm" icon="plus" className="self-start" onClick={() => onChange([...conditions, [newComparison()]])}>
                {conditions.length === 0 ? 'Ajouter une condition' : 'Ou…'}
            </Button>
        </div>
    )
}

// ----------------------------------------------------------------- Effets

const EFFECT_LABELS: Record<EffectOp, string> = { '=': '=', '+=': '+=', '-=': '−=' }

export function EffectsEditor(
    { effects, variables, onChange }: { effects: Effect[], variables: Variable[], onChange: (effects: Effect[]) => void }
) {
    const update = (i: number, patch: Partial<Effect>) => {
        onChange(effects.map((effect, index) => {
            if (index !== i) return effect
            const next = { ...effect, ...patch }
            if (patch.var !== undefined) {
                const variable = variables.find((candidate) => candidate.id === patch.var)
                next.value = defaultValue(variable)
                if (variable?.type !== 'number') next.op = '='
            }
            return next
        }))
    }

    if (variables.length === 0) return <p className="text-xs text-muted">Crée d&apos;abord une variable (onglet Variables).</p>

    return (
        <div className="flex flex-col gap-2">
            {effects.length === 0 && <p className="text-xs text-muted">Aucun effet.</p>}
            {effects.map((effect, i) => {
                const variable = variables.find((candidate) => candidate.id === effect.var)
                const ops: EffectOp[] = variable?.type === 'number' ? ['=', '+=', '-='] : ['=']
                return (
                    <div key={i} className="grid grid-cols-[minmax(0,1.3fr)_64px_minmax(0,1fr)_auto] items-center gap-1.5">
                        <VariableSelect variables={variables} value={effect.var} onChange={(id) => update(i, { var: id })} />
                        <Select controlSize="sm" aria-label="Opération" value={effect.op} onChange={(e) => update(i, { op: e.target.value as EffectOp })}>
                            {ops.map((op) => <option key={op} value={op}>{EFFECT_LABELS[op]}</option>)}
                        </Select>
                        <ValueInput variable={variable} value={effect.value} label="Valeur" onChange={(value) => update(i, { value })} />
                        <Button variant="ghost" size="sm" icon="x" aria-label="Retirer l'effet" onClick={() => onChange(effects.filter((_, index) => index !== i))} />
                    </div>
                )
            })}
            <Button
                variant="secondary"
                size="sm"
                icon="plus"
                className="self-start"
                onClick={() => onChange([...effects, { var: variables[0].id, op: variables[0].type === 'number' ? '+=' : '=', value: variables[0].type === 'number' ? 1 : defaultValue(variables[0]) }])}
            >
                Ajouter un effet
            </Button>
        </div>
    )
}

// ----------------------------------------------------------------- Blocs

export function BlocksEditor({ blocks, onChange }: { blocks: Block[], onChange: (blocks: Block[]) => void }) {
    const update = (id: string, patch: Partial<Block>) => onChange(blocks.map((block) => block.id === id ? { ...block, ...patch } as Block : block))
    const move = (index: number, delta: -1 | 1) => {
        const next = [...blocks]
        const [block] = next.splice(index, 1)
        next.splice(index + delta, 0, block)
        onChange(next)
    }

    return (
        <div className="flex flex-col gap-2.5">
            {blocks.map((block, index) => (
                <div key={block.id} className="rounded-md border border-border bg-surface">
                    <div className="flex items-center gap-1 border-b border-border px-2 py-1 text-xs font-medium text-muted">
                        <Icon name={block.type === 'text' ? 'type' : 'image'} size={13} />
                        {block.type === 'text' ? 'Paragraphe' : 'Image'}
                        <span className="ml-auto flex">
                            <Button variant="ghost" size="sm" icon="chevron-up" aria-label="Monter" disabled={index === 0} onClick={() => move(index, -1)} />
                            <Button variant="ghost" size="sm" icon="chevron-down" aria-label="Descendre" disabled={index === blocks.length - 1} onClick={() => move(index, 1)} />
                            <Button variant="ghost" size="sm" icon="trash-2" aria-label="Supprimer le bloc" onClick={() => onChange(blocks.filter((candidate) => candidate.id !== block.id))} />
                        </span>
                    </div>
                    <div className="p-2">
                        {block.type === 'text' ? (
                            <Textarea
                                aria-label="Texte du paragraphe"
                                value={block.text}
                                onChange={(e) => update(block.id, { text: e.target.value })}
                                className="font-serif text-[15px]"
                            />
                        ) : (
                            <div className="flex flex-col gap-1.5">
                                <Input controlSize="sm" aria-label="Adresse de l'image" placeholder="https://… (téléversement plus tard)" value={block.src} onChange={(e) => update(block.id, { src: e.target.value })} />
                                <Input controlSize="sm" aria-label="Texte alternatif" placeholder="Texte alternatif" value={block.alt} onChange={(e) => update(block.id, { alt: e.target.value })} />
                            </div>
                        )}
                    </div>
                </div>
            ))}
            <div className="flex gap-2">
                <Button variant="secondary" size="sm" icon="type" onClick={() => onChange([...blocks, { id: newId('b'), type: 'text', text: '' }])}>Texte</Button>
                <Button variant="secondary" size="sm" icon="image" onClick={() => onChange([...blocks, { id: newId('b'), type: 'image', src: '', alt: '' }])}>Image</Button>
                <Button variant="secondary" size="sm" icon="music" disabled title="Plus tard">Son</Button>
            </div>
            <p className="text-xs text-muted">Variables dans le texte : <code className="font-mono text-primary-text">{'{{nom}}'}</code></p>
        </div>
    )
}
