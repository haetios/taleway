import type { StoryCategories } from "@/db/schema"

/** Clé de catégorie en base (enum `categories`). Import de type seul : module utilisable côté client sans drizzle. */
export type StoryCategory = keyof typeof StoryCategories

/** Libellés français affichés (chips, badges), dans l'ordre des chips (docs/DESIGN.md §5 « Accueil »). */
export const CATEGORY_LABELS = {
    romance: 'Romance',
    horror: 'Horreur',
    adventure: 'Aventure',
    sci_fi: 'Science-fiction',
    historical: 'Historique',
    detective: 'Enquête',
    fantasy: 'Fantasy',
} as const satisfies Record<StoryCategory, string>

export const CATEGORY_KEYS = Object.keys(CATEGORY_LABELS) as StoryCategory[]
