import { notFound } from "next/navigation"

/** Segment qui ne rend jamais rien (404 par construction) : rien à valider pour la navigation instantanée. */
export const instant = false

/**
 * Cible de src/proxy.ts pour un pseudo inconnu : `notFound()` sans donnée de requête, donc pendant
 * le prérendu → vrai statut 404 et UI de ../not-found.tsx. Le tiret garantit qu'aucun pseudo
 * (lettres, chiffres, _) ne peut entrer en conflit avec ce segment.
 */
export default function UnknownAuthor(): never {
    notFound()
}
