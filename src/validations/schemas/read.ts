import z from "zod";

/**
 * Lecture (POST /api/read/{slug}, ADR 0040) : tout est facultatif. `state` = jeton d'état signé renvoyé par une
 * lecture précédente (sans compte, ou juste après connexion) ; `choice` = id du choix cliqué ; `restart` = début.
 */
export const readSchema = z.object({
    state: z.string().max(100_000).optional(),
    choice: z.string().min(1).max(64).optional(),
    restart: z.literal(true).optional(),
})
export type ReadSchema = z.infer<typeof readSchema>
