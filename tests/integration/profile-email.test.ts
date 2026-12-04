/**
 * Changement d'adresse e-mail avec double confirmation (page /settings, décision PO 2026-12-02) :
 * POST /api/profile/email envoie un code à 6 chiffres à l'adresse ACTUELLE et un à la NOUVELLE ;
 * POST /api/profile/email/verify valide chaque code, dans n'importe quel ordre ; l'adresse ne
 * change qu'une fois les deux validés. Contrat : docs/API.yml (EmailChangeStatus).
 *
 * Mailpit : l'adresse actuelle a déjà reçu le code de connexion → on lit les codes avec
 * `inboxSnapshot` + `getNewOtpCode` (seulement les messages arrivés après l'instantané).
 * Un utilisateur par describe : base et rate limits Redis partagés entre les runs.
 *
 * Faille corrigée (2026-12-03) : GoTrue compte deux validations du MÊME code comme la double
 * confirmation → l'API mémorise l'adresse déjà confirmée (`emailChangeConfirmed` de GET settings)
 * et refuse de la revalider (409). Sans ce garde, l'adresse changeait sans jamais le code de l'ancienne.
 */

import { describe, expect, it, beforeAll } from "vitest";
import { createTestUser, post, sessionCookie, type TestUser } from "../helpers/auth";
import { request } from "../helpers/http";
import { getNewOtpCode, inboxSnapshot } from "../helpers/mailpit";

/** Adresse jamais utilisée (base partagée entre les runs). */
const freshEmail = (prefix: string) =>
  `${prefix}-${Date.now()}_${Math.random().toString(36).slice(2, 6)}@taleway.dev`;

/** Un code à 6 chiffres forcément différent de `code`. */
const wrongCode = (code: string) => (code === "000000" ? "111111" : "000000");

async function getSettings(cookie: string) {
  const { res, json } = await request("/api/profile/settings", "GET", undefined, cookie);
  expect(res.status).toBe(200);
  return json.data as {
    email: string;
    pendingEmail: string | null;
    emailChangeConfirmed: "current" | "new" | null;
    username: string;
    bio: string | null;
  };
}

/**
 * Demande le changement vers `newEmail` et renvoie les deux codes reçus
 * (l'instantané de l'adresse actuelle est pris AVANT l'envoi).
 */
async function requestChange(user: TestUser, newEmail: string) {
  const seenCurrent = await inboxSnapshot(user.email);
  const seenNew = await inboxSnapshot(newEmail);

  const { res, json } = await post("/api/profile/email", { email: newEmail }, user.cookie);
  expect(res.status, `POST /api/profile/email → ${JSON.stringify(json)}`).toBe(202);
  expect(json.data).toEqual({ email: user.email, pendingEmail: newEmail });

  return {
    currentCode: await getNewOtpCode(user.email, seenCurrent),
    newCode: await getNewOtpCode(newEmail, seenNew),
  };
}

/**
 * Renvoi des codes : GoTrue refuse (429) tout nouvel envoi à moins de `max_frequency` du précédent
 * (1 s en local). On réessaie tant que la réponse est 429 (borne 10 s), sans attente arbitraire fixe ;
 * les instantanés Mailpit sont pris avant : un 429 n'envoie aucun mail.
 */
async function resendChange(user: TestUser, newEmail: string) {
  const seenCurrent = await inboxSnapshot(user.email);
  const seenNew = await inboxSnapshot(newEmail);

  const deadline = Date.now() + 10_000;
  let attempt = await post("/api/profile/email", { email: newEmail }, user.cookie);
  while (attempt.res.status === 429 && Date.now() < deadline) {
    const retryAfter = Number(attempt.res.headers.get("retry-after"));
    await new Promise((r) => setTimeout(r, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 300));
    attempt = await post("/api/profile/email", { email: newEmail }, user.cookie);
  }
  expect(attempt.res.status, `POST /api/profile/email (renvoi) → ${JSON.stringify(attempt.json)}`).toBe(202);

  return {
    currentCode: await getNewOtpCode(user.email, seenCurrent),
    newCode: await getNewOtpCode(newEmail, seenNew),
  };
}

const verify = (cookie: string, email: string, token: string) =>
  post("/api/profile/email/verify", { email, token }, cookie);

// ---------------------------------------------------------------------------
// POST /api/profile/email — demande de changement
// ---------------------------------------------------------------------------

describe("POST /api/profile/email", () => {
  let user: TestUser;
  let other: TestUser;

  beforeAll(async () => {
    user = await createTestUser("mailreq", { viaEmail: true });
    other = await createTestUser("mailtaken", { viaEmail: true });
  });

  it("401 — sans session", async () => {
    const { res } = await post("/api/profile/email", { email: freshEmail("nosession") });
    expect(res.status).toBe(401);
  });

  it("400 — adresse invalide", async () => {
    const { res, json } = await post("/api/profile/email", { email: "pas-une-adresse" }, user.cookie);
    expect(res.status).toBe(400);
    expect(json.status).toBe(400);
  });

  it("400 — même adresse que l'adresse actuelle", async () => {
    const { res } = await post("/api/profile/email", { email: user.email }, user.cookie);
    expect(res.status).toBe(400);
  });

  it("409 — adresse déjà utilisée par un autre compte", async () => {
    const { res, json } = await post("/api/profile/email", { email: other.email }, user.cookie);
    expect(res.status).toBe(409);
    expect(json.status).toBe(409);

    // Aucun changement en attente
    expect((await getSettings(user.cookie)).pendingEmail).toBeNull();
  });

  it("202 — codes envoyés aux deux adresses, changement en attente visible au GET settings", async () => {
    const newEmail = freshEmail("mailreqnew");
    const { currentCode, newCode } = await requestChange(user, newEmail);
    expect(currentCode).toMatch(/^\d{6}$/);
    expect(newCode).toMatch(/^\d{6}$/);

    // L'adresse ne change pas tant que les deux codes ne sont pas validés
    const settings = await getSettings(user.cookie);
    expect(settings.email).toBe(user.email);
    expect(settings.pendingEmail).toBe(newEmail);
  });
});

// ---------------------------------------------------------------------------
// POST /api/profile/email/verify — erreurs
// ---------------------------------------------------------------------------

describe("POST /api/profile/email/verify — erreurs", () => {
  let user: TestUser;

  beforeAll(async () => {
    user = await createTestUser("mailverr", { viaEmail: true });
  });

  it("401 — sans session", async () => {
    const { res } = await verify("", user.email, "123456");
    expect(res.status).toBe(401);
  });

  it("400 — format invalide (code qui n'a pas 6 chiffres)", async () => {
    const { res } = await verify(user.cookie, user.email, "12ab");
    expect(res.status).toBe(400);
  });

  it("400 — aucun changement d'adresse en attente", async () => {
    const { res, json } = await verify(user.cookie, user.email, "123456");
    expect(res.status).toBe(400);
    expect(json.status).toBe(400);
  });

  it("400 adresse étrangère au changement, 403 code faux — l'adresse ne change pas", async () => {
    const newEmail = freshEmail("mailverrnew");
    const { newCode } = await requestChange(user, newEmail);

    // Ni l'adresse actuelle, ni l'adresse en attente
    const { res: stranger } = await verify(user.cookie, freshEmail("stranger"), newCode);
    expect(stranger.status).toBe(400);

    const { res: bad, json } = await verify(user.cookie, newEmail, wrongCode(newCode));
    expect(bad.status).toBe(403);
    expect(json.status).toBe(403);

    const settings = await getSettings(user.cookie);
    expect(settings.email).toBe(user.email);
    expect(settings.pendingEmail).toBe(newEmail);
  });
});

// ---------------------------------------------------------------------------
// Circuit complet — les deux codes, dans les deux ordres
// ---------------------------------------------------------------------------

describe("Changement d'adresse — nouvelle adresse validée en premier", () => {
  let user: TestUser;
  let newEmail: string;
  let codes: { currentCode: string; newCode: string };

  beforeAll(async () => {
    user = await createTestUser("mailnewfirst", { viaEmail: true });
    newEmail = freshEmail("mailnewfirstdst");
    codes = await requestChange(user, newEmail);
  });

  it("1er code (nouvelle adresse) → 200, changement toujours en attente", async () => {
    const { res, json } = await verify(user.cookie, newEmail, codes.newCode);
    expect(res.status).toBe(200);
    expect(json.data).toEqual({ email: user.email, pendingEmail: newEmail });
  });

  it("2e code (adresse actuelle) → 200, adresse changée, plus rien en attente", async () => {
    const { res, json } = await verify(user.cookie, user.email, codes.currentCode);
    expect(res.status).toBe(200);
    expect(json.data).toEqual({ email: newEmail, pendingEmail: null });

    // La session reste valide et GET settings reflète la nouvelle adresse
    const settings = await getSettings(user.cookie);
    expect(settings.email).toBe(newEmail);
    expect(settings.pendingEmail).toBeNull();
    expect(settings.username).toBe(user.username);
  });

  it("la connexion par code se fait ensuite avec la nouvelle adresse, sur le même compte", async () => {
    // La nouvelle boîte contient déjà le code du changement : ne lire que le suivant
    const seen = await inboxSnapshot(newEmail);
    const { res: otpRes } = await post("/api/auth", { email: newEmail });
    expect(otpRes.status).toBe(201);
    const token = await getNewOtpCode(newEmail, seen);

    const { res: verifyRes } = await post("/api/auth/verify", { email: newEmail, token });
    expect(verifyRes.status).toBe(200);

    // Même compte : on retrouve le pseudo de l'utilisateur, pas un compte neuf sans profil
    const settings = await getSettings(sessionCookie(verifyRes));
    expect(settings.username).toBe(user.username);
    expect(settings.email).toBe(newEmail);
  });
});

describe("Changement d'adresse — adresse actuelle validée en premier", () => {
  it("les deux codes dans l'ordre inverse → adresse changée", async () => {
    const user = await createTestUser("mailcurfirst", { viaEmail: true });
    const newEmail = freshEmail("mailcurfirstdst");
    const { currentCode, newCode } = await requestChange(user, newEmail);

    const first = await verify(user.cookie, user.email, currentCode);
    expect(first.res.status).toBe(200);
    expect(first.json.data).toEqual({ email: user.email, pendingEmail: newEmail });

    const second = await verify(user.cookie, newEmail, newCode);
    expect(second.res.status).toBe(200);
    expect(second.json.data).toEqual({ email: newEmail, pendingEmail: null });

    const settings = await getSettings(user.cookie);
    expect(settings.email).toBe(newEmail);
    expect(settings.pendingEmail).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Faille : un même code validé deux fois ne doit jamais valoir double confirmation
// ---------------------------------------------------------------------------

describe("Changement d'adresse — revalidation de la nouvelle adresse refusée", () => {
  let user: TestUser;
  let newEmail: string;
  let codes: { currentCode: string; newCode: string };

  beforeAll(async () => {
    user = await createTestUser("mailreplaynew", { viaEmail: true });
    newEmail = freshEmail("mailreplaynewdst");
    codes = await requestChange(user, newEmail);
  });

  it("GET settings : aucune adresse confirmée juste après la demande", async () => {
    const settings = await getSettings(user.cookie);
    expect(settings.pendingEmail).toBe(newEmail);
    expect(settings.emailChangeConfirmed).toBeNull();
  });

  it("1er code (nouvelle adresse) accepté → GET settings : emailChangeConfirmed = « new »", async () => {
    const { res } = await verify(user.cookie, newEmail, codes.newCode);
    expect(res.status).toBe(200);

    const settings = await getSettings(user.cookie);
    expect(settings.emailChangeConfirmed).toBe("new");
  });

  it("409 — même code de la nouvelle adresse revalidé : l'adresse ne change pas", async () => {
    const { res, json } = await verify(user.cookie, newEmail, codes.newCode);
    expect(res.status).toBe(409);
    expect(json.status).toBe(409);

    const settings = await getSettings(user.cookie);
    expect(settings.email).toBe(user.email);
    expect(settings.pendingEmail).toBe(newEmail);
    expect(settings.emailChangeConfirmed).toBe("new");
  });

  it("le code de l'adresse actuelle est toujours exigé : 200, adresse changée, plus rien de confirmé", async () => {
    const { res, json } = await verify(user.cookie, user.email, codes.currentCode);
    expect(res.status).toBe(200);
    expect(json.data).toEqual({ email: newEmail, pendingEmail: null });

    const settings = await getSettings(user.cookie);
    expect(settings.email).toBe(newEmail);
    expect(settings.pendingEmail).toBeNull();
    expect(settings.emailChangeConfirmed).toBeNull();
  });
});

describe("Changement d'adresse — revalidation de l'adresse actuelle refusée", () => {
  let user: TestUser;
  let newEmail: string;
  let codes: { currentCode: string; newCode: string };

  beforeAll(async () => {
    user = await createTestUser("mailreplaycur", { viaEmail: true });
    newEmail = freshEmail("mailreplaycurdst");
    codes = await requestChange(user, newEmail);
  });

  it("1er code (adresse actuelle) accepté → GET settings : emailChangeConfirmed = « current »", async () => {
    const { res } = await verify(user.cookie, user.email, codes.currentCode);
    expect(res.status).toBe(200);

    const settings = await getSettings(user.cookie);
    expect(settings.emailChangeConfirmed).toBe("current");
  });

  it("409 — même code de l'adresse actuelle revalidé : l'adresse ne change pas", async () => {
    const { res, json } = await verify(user.cookie, user.email, codes.currentCode);
    expect(res.status).toBe(409);
    expect(json.status).toBe(409);

    const settings = await getSettings(user.cookie);
    expect(settings.email).toBe(user.email);
    expect(settings.pendingEmail).toBe(newEmail);
    expect(settings.emailChangeConfirmed).toBe("current");
  });

  it("le code de la nouvelle adresse est toujours exigé : 200, adresse changée, plus rien de confirmé", async () => {
    const { res, json } = await verify(user.cookie, newEmail, codes.newCode);
    expect(res.status).toBe(200);
    expect(json.data).toEqual({ email: newEmail, pendingEmail: null });

    const settings = await getSettings(user.cookie);
    expect(settings.emailChangeConfirmed).toBeNull();
  });
});

describe("Changement d'adresse — renvoi des codes", () => {
  it("un nouveau POST /api/profile/email remet emailChangeConfirmed à null et rend les deux codes exigibles", async () => {
    const user = await createTestUser("mailresend", { viaEmail: true });
    const newEmail = freshEmail("mailresenddst");
    const first = await requestChange(user, newEmail);

    const { res } = await verify(user.cookie, newEmail, first.newCode);
    expect(res.status).toBe(200);
    expect((await getSettings(user.cookie)).emailChangeConfirmed).toBe("new");

    // Renvoi (même adresse) : nouveaux codes, la confirmation précédente est oubliée
    const second = await resendChange(user, newEmail);
    const settings = await getSettings(user.cookie);
    expect(settings.pendingEmail).toBe(newEmail);
    expect(settings.emailChangeConfirmed).toBeNull();

    // Le code de la nouvelle adresse est de nouveau accepté (pas de 409), sans changer l'adresse
    const again = await verify(user.cookie, newEmail, second.newCode);
    expect(again.res.status).toBe(200);
    expect(again.json.data).toEqual({ email: user.email, pendingEmail: newEmail });

    const done = await verify(user.cookie, user.email, second.currentCode);
    expect(done.res.status).toBe(200);
    expect(done.json.data).toEqual({ email: newEmail, pendingEmail: null });
  });
});
