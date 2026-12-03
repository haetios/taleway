/**
 * Violation de contrainte d'unicité Postgres (code 23505), ex. deux requêtes concurrentes qui
 * prennent le même pseudo entre le contrôle et l'écriture. Drizzle enveloppe l'erreur du driver
 * dans `cause`.
 */
export function isUniqueViolation(error: unknown): boolean {
    const codeOf = (value: unknown) => (value as { code?: unknown } | null)?.code
    return codeOf(error) === '23505' || codeOf((error as { cause?: unknown } | null)?.cause) === '23505'
}
