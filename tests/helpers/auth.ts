/**
 * Fixture d'auth pour les tests d'intégration : chaque suite crée SON
 * utilisateur (email/username uniques par run), indépendant des autres.
 * Les fichiers de test restent isolés : jouables seuls ou tous ensemble.
 */

import { getOtpCode } from "./mailpit";
import { createUserOtp } from "./otp";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";

/** Requête POST JSON utilitaire. */
export async function post(path: string, body: unknown, cookie?: string) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  });
  return { res, json: await res.json().catch(() => null) };
}

/**
 * Construit un en-tête `Cookie` valide depuis TOUS les `Set-Cookie` d'une réponse.
 * Une session volumineuse est découpée par @supabase/ssr en plusieurs cookies
 * (`sb-…-auth-token.0`, `.1`) : `headers.get("set-cookie")` les joindrait par « , »
 * avec leurs attributs (illisible côté serveur) → on ne garde que `nom=valeur`.
 */
export function sessionCookie(res: Response): string {
  const pairs = res.headers.getSetCookie().map((c) => c.split(";")[0].trim());
  if (pairs.length === 0) throw new Error("Pas de set-cookie dans la réponse");
  return pairs.join("; ");
}

export interface TestUser {
  email: string;
  username: string;
  cookie: string;
}

/**
 * Crée un utilisateur complet : code OTP → verify → profile.
 * Par défaut le code vient de l'API admin (aucun e-mail envoyé) ; `viaEmail: true` suit le VRAI parcours
 * (`POST /api/auth` + Mailpit), à réserver aux tests du parcours e-mail : un compte créé par l'API admin porte
 * un `recovery_sent_at` qui déclenche la limite GoTrue (1 s) sur une demande de code immédiate.
 * Identifiants uniques par appel (Date.now) → rejouable sans db:reset.
 */
export async function createTestUser(prefix = "test", { viaEmail = false }: { viaEmail?: boolean } = {}): Promise<TestUser> {
  const runId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const email = `${prefix}-${runId}@taleway.dev`;
  const username = `${prefix}_${runId}`;

  // Pas de clearMailpit() ici : il effacerait les OTP en vol des autres
  // fichiers de test tournant en parallèle (emails uniques → inutile de vider).

  let code: string;
  if (viaEmail) {
    await post("/api/auth", { email });
    code = await getOtpCode(email);
  } else {
    code = await createUserOtp(email);
  }
  const { res: verifyRes } = await post("/api/auth/verify", { email, token: code });
  if (verifyRes.status !== 200) {
    throw new Error(`verify échoué (${verifyRes.status}) pour ${email}`);
  }
  const cookie = sessionCookie(verifyRes);

  const { res: profileRes } = await post("/api/auth/profile", { username }, cookie);
  if (profileRes.status !== 201) {
    throw new Error(`profile échoué (${profileRes.status}) pour ${email}`);
  }

  return { email, username, cookie };
}