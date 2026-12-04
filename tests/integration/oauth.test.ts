/**
 * Tests d'intégration : GET /api/auth/oauth/[provider] et GET /api/auth/callback.
 *
 * Sans clés OAuth configurées en local, GoTrue renvoie une erreur "provider
 * is not enabled" (400/401/403) que les handlers relais — on teste donc :
 * - la validation du provider (400),
 * - le relay de l'erreur GoTrue (pas de 500 nu),
 * - le callback : sans code → redirection d'erreur, code invalide → redirection d'erreur.
 * - le retour après connexion (`?next=`, demande du PO : « Ajoute le ?next= sur /auth pour revenir à l'histoire ») :
 *   `next` valide → cookie httpOnly `taleway-auth-next` posé au départ, relu puis effacé au retour (callback), qui
 *   redirige vers `/auth?next=…` ; `next` invalide (autre domaine…) → ignoré. Seuls les retours en ERREUR du callback
 *   sont testables ici (le succès exige un vrai code du provider).
 * Le circuit complet (302 → provider → callback → session) exige de vraies
 * clés Discord/Google : non testable en CI, couvert manuellement avec les clés.
 */

import { describe, expect, it } from "vitest";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";

/** GET sans helper request() (méthodes limitées à GET/PUT/DELETE là-bas). */
async function get(path: string, cookie?: string) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { ...(cookie ? { Cookie: cookie } : {}) },
    redirect: "manual", // ne PAS suivre les 302 : on les inspecte
  });
  return { res, json: await res.json().catch(() => null) };
}

describe("GET /api/auth/oauth/[provider]", () => {
  it("400 — provider non supporté", async () => {
    const { res, json } = await get("/api/auth/oauth/github");
    expect(res.status).toBe(400);
    expect(json.detail).toBe("Unsupported OAuth provider");
  });

  it("307 — URL d'autorisation + verifier PKCE posé en cookie (discord)", async () => {
    // GoTrue génère l'URL authorize sans valider les clés (validées à
    // l'échange) : on doit obtenir une redirection vers /auth/v1/authorize
    // avec code_challenge PKCE, et le verifier en cookie.
    const { res } = await get("/api/auth/oauth/discord");
    expect(res.status).toBe(307);

    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/auth/v1/authorize");
    expect(location).toContain("provider=discord");
    expect(location).toContain("code_challenge=");
    expect(location).toContain("code_challenge_method=s256");
    expect(location).toContain(
      encodeURIComponent("/api/auth/callback")
    );

    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("code-verifier");
  });

  it("307 — idem google (provider alternatif accepté)", async () => {
    const { res } = await get("/api/auth/oauth/google");
    expect(res.status).toBe(307);

    const location = res.headers.get("location") ?? "";
    expect(location).toContain("provider=google");
    expect(location).toContain("code_challenge=");
  });
});

describe("GET /api/auth/callback", () => {
  it("redirige vers /auth?error=... — pas de code", async () => {
    const { res } = await get("/api/auth/callback");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/auth?error=missing_code");
  });

  it("redirige vers /auth?error=... — code invalide (verifier PKCE absent)", async () => {
    const { res } = await get("/api/auth/callback?code=totalement-invalide");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/auth?error=exchange_failed");
  });

  it("redirige vers /auth?error=... — refus explicite du provider (error param)", async () => {
    const { res } = await get("/api/auth/callback?error=access_denied");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain(
      encodeURIComponent("access_denied")
    );
  });
});

// --------------------------------------------------------------------------- Retour après connexion (?next=)

const NEXT_COOKIE = "taleway-auth-next"

/** Le `Set-Cookie` de `name` dans la réponse (ligne brute), ou `undefined`. */
function setCookieOf(res: Response, name: string): string | undefined {
  return res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))
}

/** Valeur décodée du cookie (le serveur peut l'encoder en pourcent ou non : on compare la valeur lue). */
function cookieValue(line: string): string {
  return decodeURIComponent(line.split(";")[0].slice(line.indexOf("=") + 1))
}

describe("GET /api/auth/oauth/[provider]?next=…", () => {
  it.each(["discord", "google"])(
    "next valide (%s) : cookie httpOnly « taleway-auth-next » (SameSite=Lax, Path=/, 10 min) sur la redirection ; `next` ne passe pas dans le redirect_to",
    async (provider) => {
      const next = "/read/phare-abc234?x=1"
      const { res } = await get(`/api/auth/oauth/${provider}?next=${encodeURIComponent(next)}`)

      expect(res.status).toBe(307)
      const line = setCookieOf(res, NEXT_COOKIE)
      expect(line, "cookie taleway-auth-next posé").toBeDefined()
      expect(cookieValue(line!)).toBe(next)
      expect(line).toMatch(/;\s*HttpOnly/i)
      expect(line).toMatch(/;\s*SameSite=lax/i)
      expect(line).toMatch(/;\s*Path=\//i)
      expect(line).toMatch(/;\s*Max-Age=600/i)

      // Le redirect_to reste l'URL de callback seule : Supabase n'accepte que les URL de sa liste blanche
      const redirectTo = new URL(res.headers.get("location") ?? "", BASE_URL).searchParams.get("redirect_to") ?? ""
      expect(redirectTo).toContain("/api/auth/callback")
      expect(redirectTo).not.toContain("next")
      // Le cookie du verifier PKCE est toujours posé
      expect(res.headers.getSetCookie().some((c) => c.includes("code-verifier"))).toBe(true)
    },
  )

  it.each([
    ["autre domaine", "https://evil.com"],
    ["« // »", "//evil.com"],
    ["page de connexion (boucle)", "/auth"],
  ])("next invalide (%s) : ignoré — la redirection a lieu, sans cookie", async (_label, next) => {
    const { res } = await get(`/api/auth/oauth/discord?next=${encodeURIComponent(next)}`)

    expect(res.status).toBe(307)
    expect(res.headers.get("location")).toContain("/auth/v1/authorize")
    expect(setCookieOf(res, NEXT_COOKIE)).toBeUndefined()
  })

  it("sans next : pas de cookie", async () => {
    const { res } = await get("/api/auth/oauth/google")

    expect(res.status).toBe(307)
    expect(setCookieOf(res, NEXT_COOKIE)).toBeUndefined()
  })
})

describe("GET /api/auth/callback — retour en erreur avec le cookie « taleway-auth-next »", () => {
  const path = "/read/phare-abc234"
  const withNext = `${NEXT_COOKIE}=${encodeURIComponent(path)}`

  it.each([
    ["refus du provider", "/api/auth/callback?error=access_denied", "access_denied"],
    ["pas de code", "/api/auth/callback", "missing_code"],
    ["code invalide", "/api/auth/callback?code=totalement-invalide", "exchange_failed"],
  ])("%s : /auth?error=…&next=… (la page d'où l'on venait est gardée) et le cookie est effacé", async (_label, url, error) => {
    const { res } = await get(url, withNext)

    expect(res.status).toBe(307)
    const location = new URL(res.headers.get("location") ?? "", BASE_URL)
    expect(location.pathname).toBe("/auth")
    expect(location.searchParams.get("error")).toBe(error)
    expect(location.searchParams.get("next")).toBe(path)

    const cleared = setCookieOf(res, NEXT_COOKIE)
    expect(cleared, "cookie effacé dans la réponse").toBeDefined()
    expect(cleared!).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/i)
  })

  it("cookie falsifié (autre domaine) : revalidé, jamais recopié dans la redirection", async () => {
    const { res } = await get(
      "/api/auth/callback?error=access_denied",
      `${NEXT_COOKIE}=${encodeURIComponent("https://evil.com")}`,
    )

    expect(res.status).toBe(307)
    const location = new URL(res.headers.get("location") ?? "", BASE_URL)
    expect(location.pathname).toBe("/auth")
    expect(location.searchParams.get("error")).toBe("access_denied")
    expect(location.searchParams.has("next")).toBe(false)
    expect(res.headers.get("location")).not.toContain("evil.com")
  })

  it("sans cookie : comportement inchangé, pas de next", async () => {
    const { res } = await get("/api/auth/callback?error=access_denied")

    const location = new URL(res.headers.get("location") ?? "", BASE_URL)
    expect(location.searchParams.get("error")).toBe("access_denied")
    expect(location.searchParams.has("next")).toBe(false)
  })
})
