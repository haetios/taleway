/**
 * Texte des blocs (docs/STORY-GRAPH.md, « Texte ») : références de variables `{{nom}}`.
 * Une accolade simple reste du texte ; `\{{` est littéral. Les mots-clés du texte conditionnel (`{{si …}}`,
 * étape suivante) ne sont jamais des noms de variables.
 */

/** Mots-clés du texte conditionnel, interdits comme noms de variables (forme canonique, en français). */
export const TEXT_KEYWORDS = ['si', 'sinon', 'fin', 'et', 'ou', 'non', 'vrai', 'faux'] as const

const KEYWORDS: ReadonlySet<string> = new Set(TEXT_KEYWORDS)

/** `{{ nom }}` non précédé d'un antislash ; groupe 1 = le nom. */
const REFERENCE = /(?<!\\)\{\{\s*([\p{L}_][\p{L}\p{N}_]*)\s*\}\}/gu

/** Noms référencés par `{{nom}}`, sans doublon, dans l'ordre de première apparition (mots-clés exclus). */
export function textVariables(text: string): string[] {
    const names = new Set<string>()
    for (const [, name] of text.matchAll(REFERENCE)) if (!KEYWORDS.has(name)) names.add(name)
    return [...names]
}

/** Réécrit chaque `{{oldName}}` (espaces internes compris) en `{{newName}}`. */
export function renameInText(text: string, oldName: string, newName: string): string {
    return text.replace(REFERENCE, (match, name: string) => (name === oldName ? `{{${newName}}}` : match))
}
