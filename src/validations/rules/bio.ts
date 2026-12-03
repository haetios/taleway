import z from "zod";

/** Bio du profil (colonne varchar 255). Vide = bio effacée (stockée null par PUT /api/profile/settings). */
export const bioRule = z.string()
    .max(255, { error: "The bio must have at most 255 characters" })
