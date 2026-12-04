'use client'

import { Button } from "@/components/ui/Button"
import { Switch } from "@/components/ui/Choice"
import { Field } from "@/components/ui/Field"
import { Input, Select } from "@/components/ui/Input"
import { addVariable, isVariableUsed, removeVariable, updateVariable } from "@/story/edit"
import { GRAPH_LIMITS, type Variable, type VariableType } from "@/story/format"
import { VARIABLE_NAME_PATTERN } from "@/story/schema"
import { TEXT_KEYWORDS } from "@/story/text"
import { usePanel } from "./context"
import { ValueInput } from "./editors"
import { PanelFrame } from "./PanelFrame"

/**
 * Onglet « Variables » (docs/DESIGN.md §5, « Étape panneau latéral »). Un nom invalide reste un brouillon
 * (`nameDrafts`) : le graphe garde le dernier nom valide et la sauvegarde est suspendue tant qu'il y a une
 * erreur. Renommer réécrit les `{{ancien}}` des textes ; type et suppression verrouillés si la variable est utilisée.
 */

const TYPE_LABELS: Record<VariableType, string> = { number: 'Nombre', boolean: 'Oui-non', text: 'Texte' }

/** Erreur d'un nom de variable (affichée sous le champ), ou null s'il est valide. */
export function variableNameError(name: string, variableId: string, variables: Variable[]): string | null {
    if (!VARIABLE_NAME_PATTERN.test(name)) return 'Lettres, chiffres et _ (commence par une lettre)'
    if ((TEXT_KEYWORDS as readonly string[]).includes(name)) return 'Mot réservé'
    if (variables.some((variable) => variable.id !== variableId && variable.name === name)) return 'Nom déjà utilisé'
    return null
}

export function VariablesPanel() {
    const { graph, change, nameDrafts, setNameDraft } = usePanel()
    const { variables } = graph

    function rename(variable: Variable, name: string) {
        if (variableNameError(name, variable.id, variables)) {
            setNameDraft(variable.id, name)
            return
        }
        setNameDraft(variable.id, null)
        if (name !== variable.name) change(updateVariable(graph, variable.id, { name }), { key: `${variable.id}:name` })
    }

    return (
        <PanelFrame
            icon="variable"
            eyebrow="Histoire"
            title={`Variables (${variables.length})`}
            footer={(
                <Button
                    variant="secondary"
                    size="sm"
                    icon="plus"
                    disabled={variables.length >= GRAPH_LIMITS.variables}
                    onClick={() => change(addVariable(graph).graph)}
                >
                    Ajouter une variable
                </Button>
            )}
        >
            <p className="text-xs text-muted">
                Utilisables dans les conditions et les effets des choix, et dans le texte : <code className="font-mono">{'{{nom}}'}</code>.
            </p>
            {variables.length > 0 && (
                <ul className="flex flex-col gap-2.5">
                    {variables.map((variable) => {
                        const used = isVariableUsed(graph, variable.id)
                        const draft = nameDrafts[variable.id]
                        const error = draft === undefined ? null : variableNameError(draft, variable.id, variables)
                        return (
                            <li key={variable.id} className="flex flex-col gap-2 rounded-md border border-border p-2.5">
                                <div className="grid grid-cols-[minmax(0,1fr)_110px] items-start gap-1.5">
                                    <Field label="Nom" error={error ?? undefined}>
                                        <Input
                                            controlSize="sm"
                                            className="font-mono"
                                            maxLength={GRAPH_LIMITS.variableNameLength}
                                            value={draft ?? variable.name}
                                            onChange={(e) => rename(variable, e.target.value)}
                                        />
                                    </Field>
                                    <Field label="Type">
                                        <Select
                                            controlSize="sm"
                                            value={variable.type}
                                            disabled={used}
                                            title={used ? 'Utilisée par une condition, un effet ou un texte' : undefined}
                                            onChange={(e) => change(updateVariable(graph, variable.id, { type: e.target.value as VariableType }))}
                                        >
                                            {(Object.keys(TYPE_LABELS) as VariableType[]).map((type) => <option key={type} value={type}>{TYPE_LABELS[type]}</option>)}
                                        </Select>
                                    </Field>
                                </div>
                                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 text-xs text-muted">
                                    Valeur initiale
                                    <ValueInput
                                        variable={variable}
                                        value={variable.initial}
                                        label="Valeur initiale"
                                        onChange={(initial) => change(updateVariable(graph, variable.id, { initial }), { key: `${variable.id}:initial` })}
                                    />
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <Switch
                                        className="flex-1 justify-between"
                                        aria-label="Visible par le lecteur"
                                        checked={variable.visible}
                                        onChange={(e) => change(updateVariable(graph, variable.id, { visible: e.target.checked }))}
                                    >
                                        <span className="text-xs">Visible par le lecteur</span>
                                    </Switch>
                                    <Button
                                        variant="danger-ghost"
                                        size="sm"
                                        icon="trash-2"
                                        aria-label="Supprimer la variable"
                                        title={used ? 'Utilisée par une condition, un effet ou un texte' : undefined}
                                        disabled={used}
                                        onClick={() => {
                                            setNameDraft(variable.id, null)
                                            change(removeVariable(graph, variable.id))
                                        }}
                                    />
                                </div>
                            </li>
                        )
                    })}
                </ul>
            )}
        </PanelFrame>
    )
}
