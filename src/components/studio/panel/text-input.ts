/**
 * Aide à la saisie du texte conditionnel (docs/DESIGN.md « Étape texte conditionnel », ADR 0038) : fonctions
 * pures appelées par `ConditionalTextarea`. Un état = le texte et la sélection ; chaque fonction renvoie le nouvel
 * état, ou `null` pour laisser le navigateur faire.
 */
import type { Variable, VariableType } from "@/story/format"

export type EditState = { text: string, start: number, end: number }

/** `{{` tapé sur une sélection : le texte sélectionné est resté après `{{|}}` ; `open` = position de ce `{{`. */
export type Wrap = { open: number, length: number }

const escaped = (text: string, index: number) => index > 0 && text[index - 1] === '\\'

/** Position du `{{` de l'expression ouverte où se trouve `caret` (pas encore fermée avant lui), sinon `null`. */
export function openExpressionAt(text: string, caret: number): number | null {
    let open = text.lastIndexOf('{{', caret - 2)
    // `{{{` : le `{{` le plus à droite est retenu, on recule jusqu'au premier `{{` non échappé
    while (open !== -1 && escaped(text, open)) open = text.lastIndexOf('{{', open - 1)
    if (open === -1) return null
    return text.slice(open + 2, caret).includes('}}') ? null : open
}

/**
 * Accolades automatiques. `{` : le second d'un `{{` (pas après `\`) donne `{{|}}` ; sur une sélection, le
 * premier `{` s'insère devant elle et le second laisse le texte sélectionné après `{{|}}` (renvoyé dans `wrap`).
 * `}` devant `}` dans une expression : passe par-dessus.
 */
export function typeBrace(state: EditState, char: '{' | '}'): { state: EditState, wrap?: Wrap } | null {
    const { text, start, end } = state
    if (char === '}') {
        if (start !== end || text[start] !== '}' || openExpressionAt(text, start) === null) return null
        return { state: { text, start: start + 1, end: start + 1 } }
    }
    const closesPair = text[start - 1] === '{' && text[start - 2] !== '{' && !escaped(text, start - 1)
    if (!closesPair) {
        if (start === end) return null
        // Premier `{` sur une sélection : la sélection est gardée (elle sera entourée au second)
        return { state: { text: `${text.slice(0, start)}{${text.slice(start)}`, start: start + 1, end: end + 1 } }
    }
    const next = `${text.slice(0, start)}{}}${text.slice(start)}`
    return {
        state: { text: next, start: start + 1, end: start + 1 },
        wrap: start !== end ? { open: start - 1, length: end - start } : undefined,
    }
}

/** Retour arrière dans `{{|}}` vide : efface les quatre accolades. */
export function deleteEmptyBraces(state: EditState): EditState | null {
    const { text, start, end } = state
    if (start !== end || text.slice(start - 2, start) !== '{{' || text.slice(start, start + 2) !== '}}' || escaped(text, start - 2)) return null
    return { text: text.slice(0, start - 2) + text.slice(start + 2), start: start - 2, end: start - 2 }
}

// ----------------------------------------------------------------- Suggestions

export type Suggestion = {
    /** Mot inséré (toujours la forme française pour un mot-clé) */
    label: string
    kind: 'variable' | 'keyword'
    /** « Variable · nombre » ou « Mot-clé » */
    detail: string
    /** Remplace `text.slice(from, to)` */
    from: number
    to: number
}

const TYPE_LABELS: Record<VariableType, string> = { number: 'nombre', boolean: 'oui-non', text: 'texte' }

/** Mots-clés proposés, dans cet ordre, avec leurs alias anglais (saisie seulement : le texte reste en français). */
const KEYWORDS: { label: string, aliases: string[] }[] = [
    { label: 'si', aliases: ['if'] },
    { label: 'sinon si', aliases: ['else if'] },
    { label: 'sinon', aliases: ['else'] },
    { label: 'fin', aliases: ['end'] },
    { label: 'et', aliases: ['and'] },
    { label: 'ou', aliases: ['or'] },
    { label: 'non', aliases: ['not'] },
    { label: 'vrai', aliases: ['true'] },
    { label: 'faux', aliases: ['false'] },
]

/** Comparaison sans casse ni accents. */
const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const WORD_BEFORE = /[\p{L}_][\p{L}\p{N}_]*$/u

/**
 * Suggestions pour le mot tapé juste avant `caret`, s'il est dans une expression `{{…}}` : variables puis
 * mots-clés dont le nom (ou un alias) commence par ce mot. Les deux derniers mots sont aussi essayés ensemble
 * (« else i » → « sinon si »). Liste vide = pas de liste affichée.
 */
export function suggestionsAt(text: string, caret: number, variables: readonly Pick<Variable, 'name' | 'type'>[]): Suggestion[] {
    const open = openExpressionAt(text, caret)
    if (open === null) return []
    const inside = text.slice(open + 2, caret)
    const word = WORD_BEFORE.exec(inside)?.[0]
    if (!word) return []
    const wordFrom = caret - word.length
    const twoWords = /([\p{L}_][\p{L}\p{N}_]*\s+[\p{L}_][\p{L}\p{N}_]*)$/u.exec(inside)?.[1]

    const result: Suggestion[] = []
    const seen = new Set<string>()
    const add = (suggestion: Suggestion) => {
        if (seen.has(suggestion.label)) return
        seen.add(suggestion.label)
        result.push(suggestion)
    }
    const matches = (candidate: string, typed: string) => fold(candidate).startsWith(fold(typed))

    for (const variable of variables) {
        if (matches(variable.name, word)) {
            add({ label: variable.name, kind: 'variable', detail: `Variable · ${TYPE_LABELS[variable.type]}`, from: wordFrom, to: caret })
        }
    }
    const keyword = (label: string, from: number): Suggestion => ({ label, kind: 'keyword', detail: 'Mot-clé', from, to: caret })
    if (twoWords) {
        const typed = twoWords.replace(/\s+/g, ' ')
        for (const { label, aliases } of KEYWORDS) {
            if ([label, ...aliases].some((name) => matches(name, typed))) add(keyword(label, caret - twoWords.length))
        }
    }
    for (const { label, aliases } of KEYWORDS) {
        if ([label, ...aliases].some((name) => matches(name, word))) add(keyword(label, wordFrom))
    }
    return result
}

/** Mots-clés suivis d'une condition ou d'un terme : une espace est ajoutée après eux. */
const FOLLOWED = new Set(['si', 'sinon si', 'et', 'ou', 'non'])

/**
 * Insère la suggestion à la place du mot tapé. « si » ferme aussi son bloc : `{{fin}}` après l'expression,
 * ou après le texte entouré (`wrap`) si le `{{` avait été tapé sur une sélection.
 */
export function applySuggestion(text: string, suggestion: Suggestion, wrap: Wrap | null): EditState {
    const inserted = FOLLOWED.has(suggestion.label) ? `${suggestion.label} ` : suggestion.label
    let next = text.slice(0, suggestion.from) + inserted + text.slice(suggestion.to)
    const caret = suggestion.from + inserted.length
    if (suggestion.label === 'si') {
        const open = openExpressionAt(next, caret)
        const close = next.indexOf('}}', caret)
        if (close === -1) {
            next = `${next.slice(0, caret)}}}{{fin}}${next.slice(caret)}`
        } else {
            const at = close + 2 + (wrap && open === wrap.open ? wrap.length : 0)
            next = `${next.slice(0, at)}{{fin}}${next.slice(at)}`
        }
    }
    return { text: next, start: caret, end: caret }
}
