import type { Comparison, Conditions, Effect, Variable, VariableValue } from "./format"

/** Textes lisibles des conditions et effets (studio : pastilles des liens ; plus tard lecteur, debug). */

function formatValue(value: VariableValue | undefined, variable: Variable): string {
    if (variable.type === 'boolean') return value ? 'oui' : 'non'
    return String(value ?? '')
}

const OP_LABELS: Record<Comparison['op'], string> = { '==': '=', '!=': '≠', '>=': '≥', '<=': '≤', '>': '>', '<': '<' }

function describeComparison({ var: id, op, value }: Comparison, variables: Variable[]): string {
    const variable = variables.find((candidate) => candidate.id === id)
    const name = variable?.name ?? '?'
    if (variable?.type === 'boolean') return (op === '==') === Boolean(value) ? name : `pas de ${name}`
    return `${name} ${OP_LABELS[op]} ${variable?.type === 'text' ? `« ${value} »` : value}`
}

/** « courage ≥ 2 et lanterne » · « huile ≥ 2 ou clé ». */
export function describeConditions(conditions: Conditions, variables: Variable[]): string {
    return conditions.map((group) => group.map((comparison) => describeComparison(comparison, variables)).join(' et ')).join(' ou ')
}

/** « courage + 1 » · « lanterne = oui ». */
export function describeEffect({ var: id, op, value }: Effect, variables: Variable[]): string {
    const variable = variables.find((candidate) => candidate.id === id)
    const shown = variable ? formatValue(value, variable) : String(value)
    return `${variable?.name ?? '?'} ${op === '=' ? '=' : op === '+=' ? '+' : '−'} ${shown}`
}
