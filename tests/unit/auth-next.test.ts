/**
 * Retour après connexion (`/auth?next=…`). Demande du PO : « Ajoute le ?next= sur /auth pour revenir à l'histoire » ;
 * réponse du PO : on revient toujours à la page où l'on était, « seulement une adresse du site, jamais un autre domaine ».
 *
 * - `safeNext(value)` : la valeur si c'est un chemin du site, sinon `null` (jamais d'exception).
 * - `authHref(path)` : lien vers la page de connexion qui ramène à `path` (`/auth?next=…`, encodé) ;
 *   `/auth` seul quand `path` n'est pas un `next` valide ou quand c'est l'accueil (revenir à `/` est le comportement par défaut).
 */

import { describe, expect, it } from "vitest"
import { authHref, safeNext } from "@/lib/auth-next"

describe("safeNext — chemins du site acceptés", () => {
    it.each([
        "/library",
        "/studio/mon-histoire-x4f9k2",
        "/read/phare-abc234",
        "/@mara",
        "/?q=horreur",
        "/?q=%23horreur", // query et « # » encodé permis
        "/read/x-abc234#fin", // fragment permis
        "/studio?a=1&b=2",
        "/authors", // commence par « /auth » sans être la page de connexion
        "/authentique",
    ])("%s est conservé tel quel", (path) => {
        expect(safeNext(path)).toBe(path)
    })

    it("la racine « / » est un next valide", () => {
        expect(safeNext("/")).toBe("/")
    })

    it("longueur limite : 2 000 caractères acceptés, 2 001 refusés", () => {
        const path = (length: number) => "/" + "a".repeat(length - 1)
        expect(safeNext(path(2000))).toBe(path(2000))
        expect(safeNext(path(2001))).toBeNull()
    })
})

describe("safeNext — refusés (null)", () => {
    it.each([
        ["autre domaine (https)", "https://evil.com"],
        ["autre domaine (http, avec chemin)", "http://evil.com/read/x"],
        ["sans schéma, « // » (protocol-relative)", "//evil.com"],
        ["« /\\ » (le navigateur le lit comme « // »)", "/\\evil.com"],
        ["schéma javascript:", "javascript:alert(1)"],
        ["schéma data:", "data:text/html,<script>alert(1)</script>"],
        ["chemin relatif", "library"],
        ["relatif vers le haut", "../library"],
        ["chaîne vide", ""],
        ["page de connexion", "/auth"],
        ["page de connexion avec query", "/auth?next=/x"],
        ["sous-chemin de la page de connexion", "/auth/callback"],
        ["route d'API", "/api/auth/logout"],
        ["espace", "/read/a b"],
        ["saut de ligne (injection d'en-tête)", "/read/x\nSet-Cookie: a=b"],
        ["retour chariot", "/read/x\rfoo"],
        ["tabulation", "/\tevil.com"],
        ["caractère nul", "/read/x\u0000"],
    ])("%s", (_label, value) => {
        expect(safeNext(value)).toBeNull()
    })

    it("null, undefined → null", () => {
        expect(safeNext(null)).toBeNull()
        expect(safeNext(undefined)).toBeNull()
    })
})

describe("authHref", () => {
    it("chemin du site : /auth?next= suivi du chemin encodé", () => {
        expect(authHref("/read/phare-abc234")).toBe("/auth?next=%2Fread%2Fphare-abc234")
        expect(authHref("/library")).toBe("/auth?next=%2Flibrary")
    })

    it("la query de la page est conservée dans le next (encodée)", () => {
        expect(authHref("/?q=horreur")).toBe("/auth?next=%2F%3Fq%3Dhorreur")
        expect(authHref("/studio?a=1&b=2")).toBe("/auth?next=%2Fstudio%3Fa%3D1%26b%3D2")
    })

    it("le next encodé se relit à l'identique (aller-retour dans l'URL)", () => {
        const path = "/?q=%23horreur&x=é"
        const href = authHref(path)
        expect(new URL(href, "http://localhost").searchParams.get("next")).toBe(path)
    })

    it("l'accueil « / » ne porte pas de next : revenir à l'accueil est déjà le comportement par défaut", () => {
        expect(authHref("/")).toBe("/auth")
    })

    it.each([
        ["la page de connexion elle-même", "/auth"],
        ["la page de connexion avec query", "/auth?next=/library"],
        ["autre domaine", "https://evil.com"],
        ["« // »", "//evil.com"],
        ["route d'API", "/api/auth/logout"],
        ["chaîne vide", ""],
    ])("%s → /auth sans next", (_label, path) => {
        expect(authHref(path)).toBe("/auth")
    })
})
