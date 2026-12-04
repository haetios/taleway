import { notFound } from "next/navigation"

/** Segment qui ne rend jamais rien (404 par construction) : rien à valider pour la navigation instantanée. */
export const instant = false

/**
 * Cible de src/proxy.ts pour une histoire inconnue ou non publiée : `notFound()` au prérendu → vrai statut 404
 * (erreur n°30). Aucun slug ne peut entrer en conflit : un slug finit par un suffixe de 6 caractères.
 */
export default function UnknownStory(): never {
    notFound()
}
