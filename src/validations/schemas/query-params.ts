import { StoryCategories } from "@/db/schema";
import { CATALOG_MAX_PAGE_SIZE, CATALOG_PAGE_SIZE } from "@/lib/catalog-pagination";
import z from "zod";

// Query params de GET /api/story (docs/API.yml) : strings brutes → tableaux (inArray) et entiers
// ?title=dragon&author=mae&categories=romance,horror&authors=<uuid>,<uuid>&limit=24&cursor=<id>
export const queryParamSchema = z.object({
    title: z.string().optional(),
    author: z.string().optional(),
    categories: z.string()
        .transform(s => s.split(','))
        .pipe(z.array(z.enum(StoryCategories)))
        .optional(),
    authors: z.string()
        .transform(s => s.split(','))
        .pipe(z.array(z.uuid()))
        .optional(),
    limit: z.coerce.number().int().min(1).max(CATALOG_MAX_PAGE_SIZE).default(CATALOG_PAGE_SIZE),
    cursor: z.coerce.number().int().min(1).optional(),
})
