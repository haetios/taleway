# Supabase local (`supabase/`)

Pourquoi : ADR 0002 (OTP e-mail + OAuth), 0006 (clients serveur uniquement), 0010 (double confirmation d'e-mail).

## Storage
- Espace `story-media` (ADR 0039) déclaré dans `config.toml` (`[storage.buckets.story-media]`, public, 10 MiB, types image/son acceptés) : créé au `supabase start`. En hébergé : le créer à l'identique dans le tableau de bord (taille en **MiB** : « 10MB » donnerait 10 000 000 octets, sous la limite des sons). Accès uniquement par le client admin (secret) côté serveur ; les navigateurs n'envoient que sur des URL signées.

## Erreurs rencontrées
Erreurs : numérotation globale du projet (index dans le `CLAUDE.md` racine). Nouvelle erreur → numéro suivant, ici si elle concerne ce dossier.

2. **`pnpm db:reset` vide TOUT** (`supabase stop --no-backup`, base ET comptes auth) puis repousse le schéma par `drizzle-kit push` : sessions et comptes de test perdus. Pour un simple changement de config Supabase : `pnpm db:stop` + `pnpm db:start` (données conservées).
4. **Magic link persistant** : templates par défaut Supabase → surcharger `[auth.email.template.confirmation]` **ET** `[auth.email.template.magic_link]` dans `supabase/config.toml` avec `{{ .Token }}` (pas `.Code` ni `.ConfirmationURL`), redémarrage complet (`stop`+`start`), pas `restart`.
5. **Port 8000 = gateway Kong Supabase**. L'app Next = :3000. Mailpit = :54324 (`http://127.0.0.1:54324`, API REST `/api/v1/`).
20. **CI + clés Supabase** : `supabase status -o env` expose `SECRET_KEY` (et `SERVICE_ROLE_KEY`) — à exporter pour tout endpoint admin (`SUPABASE_SECRET_KEY`). Les noms `RATE_LIMIT_*` de ci.yml doivent matcher `rate-limit.ts` exactement (`RATE_LIMIT_STORY` mort → `RATE_LIMIT_STORY_CREATION`, `RATE_LIMIT_DELETE` etc.).
21. **Env Supabase SANS `NEXT_PUBLIC_`** : les clients sont tous server-only (`cookies()`, admin) → variables `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_SECRET_KEY` (renommées le 2026-10-26, `.env` + `.env.example` + ci.yml). Repréfixer en `NEXT_PUBLIC_` UNIQUEMENT si un `createBrowserClient` apparaît (valeur alors inlinée dans le bundle navigateur — jamais pour la `SECRET_KEY`).
28. **Changement d'email validé dès le 1er code malgré `double_confirm_changes = true`** : GoTrue n'applique la double confirmation que si `[auth.email] enable_confirmations = true` (sinon « autoconfirm » → `verifyOtp({ type: 'email_change' })` change l'adresse au premier code). Fix : `enable_confirmations = true` (= défaut Supabase hébergé, sans effet sur la connexion par code), redémarrage `db:stop` + `db:start`. Attention : la ligne `enable_confirmations` de `[auth.sms]` doit rester `false`.
41. **Base locale qui dérive de `schema.ts`** (colonnes inconnues, clés étrangères en cascade, `NOT NULL` en trop) → DELETE /api/profile en 404, « null value in column profile_id » dans les tests « sans auteur » ; `drizzle-kit push` refuse de supprimer des colonnes remplies. Diagnostic : `psql "$DATABASE_URL" -c "\d public.stories"` comparé à `schema.ts`. Fix : `pnpm db:reset` (efface la base locale ; recrée aussi l'espace Storage depuis `config.toml`), puis relancer `pnpm dev`.
