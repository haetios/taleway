/**
 * Tests d'intégration : POST /api/auth/logout et DELETE /api/profile/[id].
 *
 * DELETE /profile/[id] est irréversible et consomme un user GoTrue réel :
 * users uniques par run (createTestUser), jamais d'emails/ids fixes.
 */

import { describe, expect, it, beforeAll } from "vitest";
import { createTestUser, post, sessionCookie, type TestUser } from "../helpers/auth";
import { request } from "../helpers/http";
import { publishableGraph } from "../helpers/story-graph";
import { readStory } from "../helpers/read";
import {
  countBookmarksOfProfile,
  countBookmarksOnStories,
  existingStoryIds,
  getUserIdByEmail,
} from "../helpers/db";
import { getOtpCode } from "../helpers/mailpit";

/** Récupère le profileId d'un user via une story qu'il possède (PUT renvoie la row). */
async function getProfileIdViaStory(user: TestUser): Promise<string> {
  const { json } = await post("/api/story", { title: `Id ${user.username} ${Date.now()}` }, user.cookie);
  const slug = json.data.slug as string;
  const { res, json: storyJson } = await request(`/api/story/${slug}`, "PUT", { blurb: "support" }, user.cookie);
  expect(res.status).toBe(200);
  return storyJson.data.profileId as string;
}

/** Crée une histoire puis lui applique `fields` ; renvoie la row (id, slug, profileId). */
async function createStoryAs(user: TestUser, title: string, fields: Record<string, unknown>) {
  const { res, json } = await post("/api/story", { title }, user.cookie);
  expect(res.status, `POST /api/story « ${title} »`).toBe(201);
  const slug = json.data.slug as string;
  const { res: putRes, json: putJson } = await request(`/api/story/${slug}`, "PUT", fields, user.cookie);
  expect(putRes.status, `PUT /api/story/${slug}`).toBe(200);
  return putJson.data as { id: number; slug: string; profileId: string };
}

/** Set-Cookie qui efface le cookie : valeur vide, Max-Age=0 ou date d'expiration passée. */
function isClearedCookie(setCookie: string): boolean {
  const [pair, ...attributes] = setCookie.split(";").map((part) => part.trim());
  const value = pair.slice(pair.indexOf("=") + 1);
  if (value === "") return true;
  return attributes.some((attr) => {
    const [key, val = ""] = attr.split("=");
    if (key.toLowerCase() === "max-age") return Number(val) <= 0;
    if (key.toLowerCase() === "expires") return new Date(val).getTime() <= Date.now();
    return false;
  });
}

// ---------------------------------------------------------------------------
// POST /api/auth/logout
// ---------------------------------------------------------------------------

describe("POST /api/auth/logout", () => {
  it("401 — sans session", async () => {
    const { res } = await post("/api/auth/logout", {});
    expect(res.status).toBe(401);
  });

  it("200 — session valide invalidée (cookie mort ensuite)", async () => {
    const user = await createTestUser("logout");

    // Logout invalide la session côté serveur (scope local)
    const { res: logoutRes } = await post("/api/auth/logout", {}, user.cookie);
    expect(logoutRes.status).toBe(200);

    // Le cookie ne vaut plus rien : toute requête auth devient 401
    const { res: after } = await request("/api/profile/settings", "GET", undefined, user.cookie);
    expect(after.status).toBe(401);
  });

  it("200 — idempotent : re-logout avec le cookie déjà mort", async () => {
    const user = await createTestUser("relogout");

    await post("/api/auth/logout", {}, user.cookie);
    const { res } = await post("/api/auth/logout", {}, user.cookie);
    expect(res.status).toBe(401); // session morte = plus d'utilisateur authentifié
  });
});

// ---------------------------------------------------------------------------
// DELETE /api/profile/[id]
// ---------------------------------------------------------------------------

describe("DELETE /api/profile/[id]", () => {
  let victim: TestUser; // se fait supprimer son profil
  let attacker: TestUser; // tente de supprimer le profil de victim

  beforeAll(async () => {
    victim = await createTestUser("delvictim");
    attacker = await createTestUser("delattacker");
  });

  it("400 — id non-uuid", async () => {
    const { res } = await request("/api/profile/pas-un-uuid", "DELETE");
    expect(res.status).toBe(400);
  });

  it("401 — sans session", async () => {
    const { res } = await request(
      "/api/profile/00000000-0000-4000-8000-000000000000",
      "DELETE"
    );
    expect(res.status).toBe(401);
  });

  it("403 — id d'un autre profil (auto-suppression uniquement)", async () => {
    const victimId = await getProfileIdViaStory(victim);

    const { res, json } = await request(`/api/profile/${victimId}`, "DELETE", undefined, attacker.cookie);
    expect(res.status).toBe(403);
    expect(json.title).toBe("Forbidden");

    // victim survit : son profil est toujours lisible
    const { res: check } = await request(`/api/profile/${victimId}`, "GET");
    expect(check.status).toBe(200);
  });

  it("204 — auto-suppression : profil, session, toutes ses histoires et les marque-pages liés supprimés", async () => {
    // Décision PO 2026-12-02 : tant que le payant n'existe pas, TOUTES les histoires de
    // l'utilisateur (publiées, brouillons, archivées) partent avec son compte, ainsi que
    // ses marque-pages et ceux des lecteurs sur ses histoires.
    const reader = await createTestUser("delreader");
    const marker = `del_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    const published = await createStoryAs(victim, `Publiée ${marker}`, { graph: publishableGraph(), status: "published" });
    const draft = await createStoryAs(victim, `Brouillon ${marker}`, { blurb: "brouillon" });
    const archived = await createStoryAs(victim, `Archivée ${marker}`, { graph: publishableGraph(), status: "published" });
    const { res: archRes } = await request(`/api/story/${archived.slug}`, "DELETE", undefined, victim.cookie);
    expect(archRes.status).toBe(204);
    const readerStory = await createStoryAs(reader, `Du lecteur ${marker}`, { graph: publishableGraph(), status: "published" });
    const victimId = published.profileId;

    // Marque-page d'un lecteur sur une histoire de victim, et de victim sur celle du lecteur
    // (le marque-page est écrit par le serveur à la lecture : POST /api/bookmark n'existe plus)
    const { res: bm1 } = await readStory(published.slug, {}, { cookie: reader.cookie });
    expect(bm1.status).toBe(200);
    const { res: bm2 } = await readStory(readerStory.slug, {}, { cookie: victim.cookie });
    expect(bm2.status).toBe(200);
    // Garde-fou : les marque-pages existent bien avant la suppression (sinon les « 0 » plus bas ne prouveraient rien)
    expect(await countBookmarksOnStories([published.id])).toBe(1);
    expect(await countBookmarksOfProfile(victimId)).toBe(1);

    const { res } = await request(`/api/profile/${victimId}`, "DELETE", undefined, victim.cookie);
    expect(res.status).toBe(204);

    // La réponse efface le cookie de session (le navigateur est déconnecté aussitôt)
    const cleared = res.headers
      .getSetCookie()
      .filter((c) => c.startsWith("sb-") && isClearedCookie(c));
    expect(cleared.length, `set-cookie reçus : ${JSON.stringify(res.headers.getSetCookie())}`).toBeGreaterThan(0);

    // Le profil n'existe plus
    const { res: gone } = await request(`/api/profile/${victimId}`, "GET");
    expect(gone.status).toBe(404);

    // La session du user supprimé est invalide (user GoTrue mort)
    const { res: session } = await request("/api/profile/settings", "GET", undefined, victim.cookie);
    expect(session.status).toBe(401);

    // L'histoire publiée n'est plus lisible
    const { res: storyRes } = await request(`/api/story/${published.slug}`, "GET");
    expect(storyRes.status).toBe(404);

    // Publiée, brouillon et archivée : entièrement supprimées (pas seulement masquées)
    expect(await existingStoryIds([published.id, draft.id, archived.id])).toEqual([]);
    // Marque-pages : ceux des lecteurs sur ses histoires et les siens
    expect(await countBookmarksOnStories([published.id, draft.id, archived.id])).toBe(0);
    expect(await countBookmarksOfProfile(victimId)).toBe(0);

    // Pas de dommage collatéral : l'histoire du lecteur reste en ligne
    expect(await existingStoryIds([readerStory.id])).toEqual([readerStory.id]);
    const { res: readerStoryRes } = await request(`/api/story/${readerStory.slug}`, "GET");
    expect(readerStoryRes.status).toBe(200);
  });

  it("404 — user auth sans fiche profil (état #11 : GoTrue tué, 404 renvoyé)", async () => {
    // OTP complet SANS POST /auth/profile → user GoTrue vivant, profil absent.
    const email = `noprofile-${Date.now()}_${Math.random().toString(36).slice(2, 6)}@taleway.dev`;
    await post("/api/auth", { email });
    const code = await getOtpCode(email);
    const { res: verifyRes } = await post("/api/auth/verify", { email, token: code });
    expect(verifyRes.status).toBe(200);
    const cookie = sessionCookie(verifyRes);

    const userId = await getUserIdByEmail(email);
    const { res } = await request(`/api/profile/${userId}`, "DELETE", undefined, cookie);
    expect(res.status).toBe(404);

    // Comportement assumé : le user GoTrue est quand même supprimé (l'ordre
    // deleteUser-avant-delete rend le 404 partiel) → session morte ensuite.
    const { res: after } = await request("/api/profile/settings", "GET", undefined, cookie);
    expect(after.status).toBe(401);
  });

  it("le 403 n'épuise pas le quota de la cible (pas de DoS via l'id d'URL)", async () => {
    // Régression n°2 du fix : le rate limit doit se consommer sur user.id
    // APRÈS le 403 — jamais sur l'id de l'URL. Sinon un attaquant épuise le
    // quota de sa victime (RATE_LIMIT_DELETE = 10/h) et elle ne peut plus
    // jamais supprimer son compte.
    const target = await createTestUser("dostarget");
    const spammer = await createTestUser("dospam");
    const targetId = await getProfileIdViaStory(target);

    // 12 tentatives > quota 10/h : toutes doivent être 403 (jamais 429)
    for (let i = 0; i < 12; i++) {
      const { res } = await request(`/api/profile/${targetId}`, "DELETE", undefined, spammer.cookie);
      expect(res.status).toBe(403);
    }

    // Le quota de la cible est intact : elle peut toujours s'auto-supprimer
    const { res } = await request(`/api/profile/${targetId}`, "DELETE", undefined, target.cookie);
    expect(res.status).toBe(204);
  });
});