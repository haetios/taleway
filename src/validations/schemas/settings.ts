import z from "zod";
import { bioRule, usernameRule } from "../rules";

/**
 * PUT /api/profile/settings : pseudo et/ou bio. Objet strict : tout autre champ → 400
 * (l'email se change par POST /api/profile/email, avec double confirmation).
 */
export const settingsSchema = z.strictObject({
    username: usernameRule.optional(),
    bio: bioRule.optional(),
}).refine((data) => Object.keys(data).length > 0, {
    message: "At least one field to update"
})
