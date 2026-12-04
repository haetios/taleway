/**
 * `detail` des refus 409 de POST /api/read/{slug} (docs/API.yml), partagés par la route et le lecteur, qui affiche
 * un message propre à chaque cause (ADR 0041). Module neutre (serveur et client).
 */
export const READ_CONFLICT = {
    /** Choix inconnu, verrouillé, masqué, unique déjà pris ou d'une autre page (page périmée) */
    choiceUnavailable: 'Choice not available',
    /** Le moteur ne trouve aucune page (boucle d'aiguillages…) */
    storyBlocked: 'Story cannot be read here',
} as const
