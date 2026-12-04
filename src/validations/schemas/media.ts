import z from "zod";

/**
 * Étape 1 de l'envoi d'un média (POST /api/story/{slug}/media, ADR 0039). Le type et la taille par type
 * sont contrôlés ensuite par le service (`@/lib/media-files`), qui rend un message précis.
 */
export const reserveMediaSchema = z.object({
    name: z.string().trim().min(1, 'Name is required').max(255, 'Name is too long'),
    mime: z.string().max(100),
    size: z.int().min(1, 'Size must be positive'),
})
export type ReserveMediaSchema = z.infer<typeof reserveMediaSchema>

/** Étape 3 : valider l'envoi (PUT /api/story/{slug}/media/{id}). */
export const confirmMediaSchema = z.object({ status: z.literal('ready') })

export const mediaIdRule = z.uuid()
