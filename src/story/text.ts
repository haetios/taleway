/**
 * Texte des blocs (docs/STORY-GRAPH.md, « Texte : variables et conditions », ADR 0022 et 0038) :
 * références `{{nom}}` et texte conditionnel `{{si C}}…{{sinon si C}}…{{sinon}}…{{fin}}`.
 *
 * Tout ce qui est entre doubles accolades est une **expression** ; une accolade simple reste du texte et `\{{`
 * est littéral. Chaque bloc de texte est lu seul. Module pur : le studio (coloration, erreurs), les diagnostics
 * et le lecteur (`renderText`, évaluation) s'appuient sur la même lecture (`readText`).
 */
import type { Variable, VariableType, VariableValue } from "./format"

/** Mots-clés du texte conditionnel, interdits comme noms de variables (forme canonique, en français). */
export const TEXT_KEYWORDS = ['si', 'sinon', 'fin', 'et', 'ou', 'non', 'vrai', 'faux'] as const

const KEYWORDS: ReadonlySet<string> = new Set(TEXT_KEYWORDS)

// ----------------------------------------------------------------- Lecture : expressions et morceaux

type TextTokenKind = 'brace' | 'keyword' | 'operator' | 'variable' | 'value'
/** Morceau de logique (coloration) ; `from` inclus, `to` exclu, indices dans le texte du bloc. */
export type TextToken = { from: number, to: number, kind: TextTokenKind }

/** Opérateurs de comparaison du texte (`=` s'écrit `=`, pas `==` comme dans le format des conditions). */
type TextOperator = '=' | '!=' | '>=' | '<=' | '>' | '<'
const ORDER_OPERATORS: ReadonlySet<string> = new Set(['>=', '<=', '>', '<'])

type Word = { from: number, to: number, text: string }
/** Morceau à l'intérieur d'une expression ; `bad` = caractère ou guillemet non fermé (illisible). */
type InnerToken = Word & { kind: 'word' | 'number' | 'string' | 'operator' | 'bad' }

type Value = { type: VariableType, from: number, to: number }
/** Terme d'une condition : `variable op valeur` ou `[non] variable`. */
type Term = { variable: Word, op: TextOperator | null, negated: boolean, value: Value | null }

type ExpressionKind = 'reference' | 'if' | 'else-if' | 'else' | 'end' | 'empty' | 'unreadable'

/** Expression `{{…}}` fermée ; `to` = après `}}`. */
type Expression = {
    from: number
    to: number
    kind: ExpressionKind
    tokens: TextToken[]
    /** `reference` : la variable affichée */
    reference?: Word
    /** `if` / `else-if` : OU de groupes ET ; `null` = condition manquante ou illisible */
    condition?: Term[][] | null
    /** `if` / `else-if` : la condition existe mais ne se lit pas */
    unreadableCondition?: boolean
    /** Noms de variables nommés dans l'expression (référence ou condition lisible) */
    names: Word[]
}

type Reading = { expressions: Expression[], unclosed: number | null }

const NAME_START = /[\p{L}_]/u
const NAME_PART = /[\p{L}\p{N}_]/u
const DIGIT = /[0-9]/

/** Découpe l'intérieur d'une expression (`text.slice(from, to)`) en morceaux bruts, positions absolues. */
function lexInner(text: string, from: number, to: number): InnerToken[] {
    const tokens: InnerToken[] = []
    let i = from
    const push = (kind: InnerToken['kind'], end: number) => {
        tokens.push({ kind, from: i, to: end, text: text.slice(i, end) })
        i = end
    }
    while (i < to) {
        const char = text[i]
        if (/\s/.test(char)) { i++; continue }
        if (char === '"') {
            const close = text.indexOf('"', i + 1)
            push(close === -1 || close >= to ? 'bad' : 'string', close === -1 || close >= to ? to : close + 1)
        } else if (DIGIT.test(char) || (char === '-' && DIGIT.test(text[i + 1] ?? ''))) {
            let end = i + 1
            while (end < to && DIGIT.test(text[end])) end++
            if (text[end] === '.' && DIGIT.test(text[end + 1] ?? '')) {
                end++
                while (end < to && DIGIT.test(text[end])) end++
            }
            push('number', end)
        } else if (NAME_START.test(char)) {
            let end = i + 1
            while (end < to && NAME_PART.test(text[end])) end++
            push('word', end)
        } else {
            const two = text.slice(i, i + 2)
            if (two === '!=' || two === '>=' || two === '<=') push('operator', i + 2)
            else if (char === '=' || char === '>' || char === '<') push('operator', i + 1)
            else push('bad', i + 1)
        }
    }
    // « sinon si » = un seul mot-clé
    for (let k = 0; k < tokens.length - 1; k++) {
        const [a, b] = [tokens[k], tokens[k + 1]]
        if (a.kind === 'word' && a.text === 'sinon' && b.kind === 'word' && b.text === 'si') {
            tokens.splice(k, 2, { kind: 'word', from: a.from, to: b.to, text: 'sinon si' })
        }
    }
    return tokens
}

const isKeyword = (token: InnerToken) => token.kind === 'word' && (KEYWORDS.has(token.text) || token.text === 'sinon si')

function tokenKind(token: InnerToken): TextTokenKind | null {
    switch (token.kind) {
        case 'word':
            if (token.text === 'vrai' || token.text === 'faux') return 'value'
            return isKeyword(token) ? 'keyword' : 'variable'
        case 'number': case 'string': return 'value'
        case 'operator': return 'operator'
        case 'bad': return null
    }
}

function valueOf(token: InnerToken | undefined): Value | null {
    if (!token) return null
    if (token.kind === 'number') return { type: 'number', from: token.from, to: token.to }
    if (token.kind === 'string') return { type: 'text', from: token.from, to: token.to }
    if (token.kind === 'word' && (token.text === 'vrai' || token.text === 'faux')) return { type: 'boolean', from: token.from, to: token.to }
    return null
}

const isName = (token: InnerToken | undefined): token is InnerToken => token?.kind === 'word' && !isKeyword(token)

/** Condition = termes reliés par `et`, groupes par `ou` (pas de parenthèses) ; `null` si illisible. */
function parseCondition(tokens: InnerToken[]): Term[][] | null {
    const groups: Term[][] = [[]]
    let i = 0
    while (true) {
        let negated = false
        if (tokens[i]?.kind === 'word' && tokens[i].text === 'non') { negated = true; i++ }
        const variable = tokens[i]
        if (!isName(variable)) return null
        i++
        let op: TextOperator | null = null
        let value: Value | null = null
        if (!negated && tokens[i]?.kind === 'operator') {
            op = tokens[i].text as TextOperator
            value = valueOf(tokens[i + 1])
            if (!value) return null
            i += 2
        }
        groups[groups.length - 1].push({ variable, op, negated, value })
        const next = tokens[i]
        if (!next) return groups
        if (next.kind !== 'word' || (next.text !== 'et' && next.text !== 'ou')) return null
        if (next.text === 'ou') groups.push([])
        i++
    }
}

function readExpression(text: string, from: number, to: number): Expression {
    const inner = lexInner(text, from + 2, to - 2)
    const tokens: TextToken[] = [{ from, to: from + 2, kind: 'brace' }]
    for (const token of inner) {
        const kind = tokenKind(token)
        if (kind) tokens.push({ from: token.from, to: token.to, kind })
    }
    tokens.push({ from: to - 2, to, kind: 'brace' })
    const expression: Expression = { from, to, tokens, kind: 'unreadable', names: [] }

    const [head, ...rest] = inner
    if (!head) return { ...expression, kind: 'empty' }
    if (head.kind === 'word' && (head.text === 'si' || head.text === 'sinon si')) {
        const condition = rest.length === 0 ? null : parseCondition(rest)
        return {
            ...expression,
            kind: head.text === 'si' ? 'if' : 'else-if',
            condition,
            unreadableCondition: rest.length > 0 && condition === null,
            names: condition ? condition.flat().map((term) => term.variable) : [],
        }
    }
    if (rest.length === 0 && head.kind === 'word' && head.text === 'sinon') return { ...expression, kind: 'else' }
    if (rest.length === 0 && head.kind === 'word' && head.text === 'fin') return { ...expression, kind: 'end' }
    if (rest.length === 0 && isName(head)) return { ...expression, kind: 'reference', reference: head, names: [head] }
    return expression
}

/** Expressions fermées du texte, dans l'ordre ; `unclosed` = position d'un `{{` sans `}}`. */
function readText(text: string): Reading {
    const expressions: Expression[] = []
    let i = 0
    while (true) {
        const open = text.indexOf('{{', i)
        if (open === -1) return { expressions, unclosed: null }
        // `\{{` : littéral
        if (open > 0 && text[open - 1] === '\\') { i = open + 2; continue }
        const close = text.indexOf('}}', open + 2)
        if (close === -1) return { expressions, unclosed: open }
        expressions.push(readExpression(text, open, close + 2))
        i = close + 2
    }
}

/** Morceaux de logique du texte (coloration du studio) : triés, sans chevauchement, texte normal exclu. */
export function tokenizeText(text: string): TextToken[] {
    return readText(text).expressions.flatMap((expression) => expression.tokens)
}

// ----------------------------------------------------------------- Vérification

export type TextError = { from: number, to: number, message: string }
type TextVariable = { name: string, type: VariableType }

const TYPE_NAMES: Record<VariableType, string> = { number: 'un nombre', boolean: 'un oui-non', text: 'un texte' }

/** Erreur de type d'une condition lisible dont toutes les variables existent ; `null` si correcte. */
function typeError(condition: Term[][], types: ReadonlyMap<string, VariableType>): string | null {
    for (const term of condition.flat()) {
        const name = term.variable.text
        const type = types.get(name)!
        if (term.op === null) {
            if (type !== 'boolean') return `« ${name} » n'est pas un oui-non`
        } else if (ORDER_OPERATORS.has(term.op) && type !== 'number') {
            return `« ${name} » n'est pas un nombre`
        } else if (term.value && term.value.type !== type) {
            return `« ${name} » attend ${TYPE_NAMES[type]}`
        }
    }
    return null
}

/** Erreurs du texte avec leur nature : `unknown-variable` (diagnostic du même nom) ou `syntax`. */
export function textIssues(text: string, variables: readonly TextVariable[]): (TextError & { code: 'unknown-variable' | 'syntax' })[] {
    const types = new Map(variables.map((variable) => [variable.name, variable.type]))
    const { expressions, unclosed } = readText(text)
    const errors = new Map<Expression, TextError & { code: 'unknown-variable' | 'syntax' }>()
    const fail = (expression: Expression, message: string, code: 'unknown-variable' | 'syntax' = 'syntax') => {
        if (!errors.has(expression)) errors.set(expression, { from: expression.from, to: expression.to, message, code })
    }

    // Contenu de chaque expression
    for (const expression of expressions) {
        if (expression.kind === 'empty') fail(expression, 'Expression vide')
        else if (expression.kind === 'unreadable') fail(expression, 'Expression illisible')
        else if (expression.kind === 'if' || expression.kind === 'else-if') {
            if (expression.unreadableCondition) fail(expression, 'Condition illisible')
            else if (!expression.condition) fail(expression, 'Condition manquante')
        }
        const unknown = expression.names.find((name) => !types.has(name.text))
        if (unknown) fail(expression, `Variable inconnue : ${unknown.text}`, 'unknown-variable')
        else if (expression.condition) {
            const message = typeError(expression.condition, types)
            if (message) fail(expression, message)
        }
    }

    // Structure si / sinon si / sinon / fin (imbricable) : `fin` ferme le `si` le plus proche
    const stack: { expression: Expression, seenElse: boolean }[] = []
    for (const expression of expressions) {
        const top = stack.at(-1)
        switch (expression.kind) {
            case 'if': stack.push({ expression, seenElse: false }); break
            case 'else-if':
                if (!top) fail(expression, '{{sinon si}} sans {{si}}')
                else if (top.seenElse) fail(expression, '{{sinon si}} après {{sinon}}')
                break
            case 'else':
                if (!top) fail(expression, '{{sinon}} sans {{si}}')
                else if (top.seenElse) fail(expression, '{{sinon}} en double')
                else top.seenElse = true
                break
            case 'end':
                if (!top) fail(expression, '{{fin}} sans {{si}}')
                else stack.pop()
                break
        }
    }
    for (const { expression } of stack) fail(expression, '{{si}} sans {{fin}}')

    const result = [...errors.values()]
    if (unclosed !== null) result.push({ from: unclosed, to: unclosed + 2, message: '{{ sans }}', code: 'syntax' })
    return result.sort((a, b) => a.from - b.from)
}

/** Erreurs du texte (positions + message en français) ; `[]` si le texte est correct. */
export function checkText(text: string, variables: readonly TextVariable[]): TextError[] {
    return textIssues(text, variables).map(({ from, to, message }) => ({ from, to, message }))
}

// ----------------------------------------------------------------- Variables nommées

/** Noms des variables du texte (`{{nom}}` et conditions lisibles), sans doublon, dans l'ordre d'apparition. */
export function textVariables(text: string): string[] {
    const names = new Set<string>()
    for (const expression of readText(text).expressions) for (const name of expression.names) names.add(name.text)
    return [...names]
}

/** Renomme une variable : `{{ancien}}` devient `{{nouveau}}` ; dans une condition, seul le nom change. */
export function renameInText(text: string, oldName: string, newName: string): string {
    const replacements: { from: number, to: number, text: string }[] = []
    for (const expression of readText(text).expressions) {
        if (expression.kind === 'reference') {
            if (expression.reference!.text === oldName) replacements.push({ from: expression.from, to: expression.to, text: `{{${newName}}}` })
        } else {
            for (const name of expression.names) if (name.text === oldName) replacements.push({ from: name.from, to: name.to, text: newName })
        }
    }
    let result = text
    for (const { from, to, text: replacement } of replacements.reverse()) result = result.slice(0, from) + replacement + result.slice(to)
    return result
}

// ----------------------------------------------------------------- Rendu au lecteur

/** Valeur affichée d'une variable : nombre en chiffres, booléen « oui » / « non », texte tel quel. */
export function formatVariableValue(value: VariableValue | undefined, type: VariableType): string {
    if (type === 'boolean') return value ? 'oui' : 'non'
    return String(value ?? '')
}

/** Texte littéral entre deux expressions : `\{{` s'affiche `{{`. */
const literal = (text: string) => text.replaceAll('\\{{', '{{')

function termValue(text: string, value: Value): VariableValue {
    const raw = text.slice(value.from, value.to)
    if (value.type === 'number') return Number(raw)
    if (value.type === 'boolean') return raw === 'vrai'
    return raw.slice(1, -1)
}

function termIsTrue(text: string, term: Term, current: VariableValue | undefined): boolean {
    if (term.op === null) return term.negated ? current !== true : current === true
    const expected = termValue(text, term.value!)
    switch (term.op) {
        case '=': return current === expected
        case '!=': return current !== expected
        case '>=': return Number(current) >= Number(expected)
        case '<=': return Number(current) <= Number(expected)
        case '>': return Number(current) > Number(expected)
        case '<': return Number(current) < Number(expected)
    }
}

/**
 * Texte d'un bloc tel que le lecteur le voit : `{{nom}}` remplacé par sa valeur, `{{si}}` évalués (seule la
 * branche retenue reste), `\{{` littéral. Bloc en erreur (syntaxe, variable inconnue : impossible sur une histoire
 * publiée) → toutes les expressions retirées, le reste du texte gardé. `values` : valeurs par id de variable.
 */
export function renderText(text: string, variables: readonly Variable[], values: Readonly<Record<string, VariableValue>>): string {
    const { expressions, unclosed } = readText(text)
    if (textIssues(text, variables).length > 0) {
        let result = ''
        let at = 0
        for (const expression of expressions) {
            result += literal(text.slice(at, expression.from))
            at = expression.to
        }
        const end = unclosed ?? text.length
        result += literal(text.slice(at, end))
        return unclosed === null ? result : result + literal(text.slice(unclosed + 2))
    }

    const byName = new Map(variables.map((variable) => [variable.name, variable]))
    const valueOfName = (name: string) => values[byName.get(name)!.id]
    const conditionIsTrue = (condition: Term[][]) =>
        condition.some((group) => group.every((term) => termIsTrue(text, term, valueOfName(term.variable.text))))

    /** Un niveau de `{{si}}` : `shown` = la branche courante s'affiche ; `taken` = une branche a déjà été retenue. */
    const stack: { shown: boolean, taken: boolean, parentShown: boolean }[] = []
    const visible = () => stack.length === 0 || stack.at(-1)!.shown
    let result = ''
    let at = 0
    for (const expression of expressions) {
        if (visible()) result += literal(text.slice(at, expression.from))
        at = expression.to
        const top = stack.at(-1)
        switch (expression.kind) {
            case 'reference': {
                if (visible()) {
                    const variable = byName.get(expression.reference!.text)!
                    result += formatVariableValue(values[variable.id], variable.type)
                }
                break
            }
            case 'if': {
                const parentShown = visible()
                const shown = parentShown && conditionIsTrue(expression.condition!)
                stack.push({ shown, taken: shown, parentShown })
                break
            }
            case 'else-if':
                top!.shown = top!.parentShown && !top!.taken && conditionIsTrue(expression.condition!)
                top!.taken ||= top!.shown
                break
            case 'else':
                top!.shown = top!.parentShown && !top!.taken
                top!.taken = true
                break
            case 'end':
                stack.pop()
                break
        }
    }
    return result + literal(text.slice(at))
}
