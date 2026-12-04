'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { api, type ApiResult } from "@/lib/api-client"
import { safeNext } from "@/lib/auth-next"
import { emailRule } from "@/validations/rules/email"
import { usernameRule } from "@/validations/rules/username"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { Divider } from "@/components/ui/Divider"
import { Alert, Skeleton } from "@/components/ui/Feedback"
import { Field } from "@/components/ui/Field"
import { Input } from "@/components/ui/Input"
import { OtpInput } from "@/components/ui/OtpInput"
import { useToast } from "@/components/ui/Toast"
import { LogoMark } from "@/components/layout/Logo"

const LEGAL_LINK = 'underline underline-offset-2 hover:text-foreground'

/**
 * Parcours de connexion / inscription (docs/DESIGN.md §5 « Connexion / inscription ») :
 *   email → POST /api/auth (envoi du code) → code → POST /api/auth/verify (session)
 *   → GET /api/profile/settings : 200 = profil existant (accueil), 404 = pseudo → POST /api/auth/profile.
 * OAuth : /api/auth/oauth/[provider] → provider → /api/auth/callback → /auth (même vérification du profil).
 * `?next=/chemin` (ADR 0041) : page où revenir après connexion ou création du pseudo (sinon l'accueil).
 */

type Step = 'loading' | 'email' | 'code' | 'profile'

/** Délai avant de pouvoir renvoyer un code (s). */
const RESEND_DELAY = 30

/** Erreurs posées par /api/auth/callback en query (?error=...). */
const OAUTH_ERRORS: Record<string, string> = {
    access_denied: 'Connexion annulée : l’autorisation a été refusée.',
    exchange_failed: 'La connexion a échoué. Réessaie.',
    missing_code: 'La connexion a échoué. Réessaie.',
}

/** Message pour les erreurs communes (réseau, rate limit, serveur) ; `fallback` sinon. */
function commonError(result: ApiResult<unknown>, fallback = 'Une erreur est survenue. Réessaie.'): string {
    if (result.status === 0) return 'Impossible de joindre le serveur. Vérifie ta connexion.'
    if (result.status === 429) {
        return result.retryAfter
            ? `Trop de tentatives. Réessaie dans ${result.retryAfter} s.`
            : 'Trop de tentatives. Réessaie dans quelques instants.'
    }
    return fallback
}

/** Pseudo proposé à partir de l'e-mail (partie locale, caractères autorisés). */
function suggestUsername(email: string): string {
    return email.split('@')[0].replace(/[^0-9a-zA-Z_]/g, '_').slice(0, 30)
}

export function AuthFlow() {
    const router = useRouter()
    const toast = useToast()

    const [step, setStep] = useState<Step>('loading')
    const [email, setEmail] = useState('')
    const [code, setCode] = useState('')
    const [username, setUsername] = useState('')

    const [pending, setPending] = useState<null | 'send' | 'verify' | 'profile' | 'google' | 'discord'>(null)
    const [alert, setAlert] = useState<string | null>(null)
    const [fieldError, setFieldError] = useState<string | null>(null)
    const [cooldown, setCooldown] = useState(0)
    /** Incrémenté pour remonter l'OTP (vidé + focus) après un code refusé */
    const [otpKey, setOtpKey] = useState(0)

    // Retour après connexion (ADR 0041) : `?next=` validé, lu au montage avec `?error=` (navigateur seulement)
    const returnToRef = useRef<string | null>(null)

    const goTo = useCallback((next: Step) => {
        setStep(next)
        setAlert(null)
        setFieldError(null)
    }, [])

    const finish = useCallback((message: string) => {
        toast({ tone: 'success', title: message })
        router.replace(returnToRef.current ?? '/')
        router.refresh()
    }, [router, toast])

    /** Session ouverte : profil existant → accueil ; sinon choix du pseudo. */
    const routeAfterLogin = useCallback(async (fromLogin: boolean) => {
        const result = await api<{ username: string }>('/profile/settings')
        if (result.ok) {
            if (fromLogin) finish(`Bon retour, @${result.data?.username} !`)
            else router.replace(returnToRef.current ?? '/')
            return
        }
        if (result.status === 404) return goTo('profile')
        if (result.status === 401) return goTo('email')
        goTo('email')
        setAlert(commonError(result))
    }, [finish, goTo, router])

    // Au montage : erreur OAuth éventuelle, puis état de la session (retour OAuth ou utilisateur déjà connecté)
    // Lu une seule fois : l'effet est rejoué en dev (StrictMode) alors que l'URL est déjà nettoyée
    const oauthErrorRef = useRef<string | null | undefined>(undefined)
    useEffect(() => {
        if (oauthErrorRef.current === undefined) {
            const params = new URLSearchParams(window.location.search)
            oauthErrorRef.current = params.get('error')
            returnToRef.current = safeNext(params.get('next'))
            // URL nettoyée de l'erreur, `next` gardé (un rechargement suit toujours le même retour)
            const returnTo = returnToRef.current
            if (oauthErrorRef.current) window.history.replaceState(null, '', returnTo ? `/auth?next=${encodeURIComponent(returnTo)}` : '/auth')
        }
        const oauthError = oauthErrorRef.current

        // Différé d'une micro-tâche : pas de setState synchrone dans l'effet
        void Promise.resolve().then(async () => {
            if (oauthError) {
                goTo('email')
                setAlert(OAUTH_ERRORS[oauthError] ?? OAUTH_ERRORS.exchange_failed)
                return
            }
            await routeAfterLogin(false)
        })
    }, [goTo, routeAfterLogin])

    // Compte à rebours du renvoi de code
    useEffect(() => {
        if (cooldown <= 0) return
        const timer = setTimeout(() => setCooldown((s) => s - 1), 1000)
        return () => clearTimeout(timer)
    }, [cooldown])

    // --- ACTIONS ---

    const sendCode = async (event?: FormEvent) => {
        event?.preventDefault()
        setAlert(null)

        const parsed = emailRule.safeParse(email)
        if (!parsed.success) return setFieldError('Adresse e-mail invalide.')
        setFieldError(null)

        setPending('send')
        const result = await api('/auth', { method: 'POST', body: { email: parsed.data } })
        setPending(null)

        if (!result.ok) {
            if (result.status === 400) return setFieldError('Adresse e-mail invalide.')
            return setAlert(commonError(result))
        }

        setEmail(parsed.data)
        setCode('')
        setCooldown(RESEND_DELAY)
        if (step !== 'code') goTo('code')
        else toast({ tone: 'success', title: 'Nouveau code envoyé', description: parsed.data })
    }

    const verifyCode = async (token: string) => {
        if (token.length !== 6 || pending) return
        setAlert(null)
        setFieldError(null)

        setPending('verify')
        const result = await api('/auth/verify', { method: 'POST', body: { email, token } })

        if (!result.ok) {
            setPending(null)
            setCode('')
            setOtpKey((k) => k + 1)
            // GoTrue : 400/401/403 = code invalide ou expiré
            if (result.status >= 400 && result.status < 429) return setFieldError('Code invalide ou expiré.')
            return setAlert(commonError(result))
        }

        setUsername(suggestUsername(email))
        await routeAfterLogin(true)
        setPending(null)
    }

    const createProfile = async (event: FormEvent) => {
        event.preventDefault()
        setAlert(null)

        const parsed = usernameRule.safeParse(username)
        if (!parsed.success) return setFieldError('3 caractères minimum : lettres, chiffres et _ uniquement.')
        setFieldError(null)

        setPending('profile')
        const result = await api('/auth/profile', { method: 'POST', body: { username: parsed.data } })

        if (!result.ok) {
            setPending(null)
            if (result.status === 409) return setFieldError('Ce pseudo est déjà pris.')
            if (result.status === 400) return setFieldError('3 caractères minimum : lettres, chiffres et _ uniquement.')
            if (result.status === 401) {
                goTo('email')
                return setAlert('Ta session a expiré. Reconnecte-toi.')
            }
            return setAlert(commonError(result))
        }

        finish(`Bienvenue sur Taleway, @${parsed.data} !`)
    }

    const oauth = (provider: 'google' | 'discord') => {
        setPending(provider)
        // Navigation complète (pas le routeur client) : la route handler répond par une redirection
        // vers le provider, qui pose le cookie PKCE au passage
        const url = new URL(`/api/auth/oauth/${provider}`, window.location.origin)
        if (returnToRef.current) url.searchParams.set('next', returnToRef.current)
        window.location.assign(url)
    }

    // --- RENDU ---

    return (
        <div className="flex flex-1 items-center justify-center px-4 py-12">
            <Card className="w-full max-w-110 p-8">
                {step === 'loading' && (
                    <div aria-busy="true" aria-label="Chargement" className="flex flex-col gap-3">
                        <Skeleton className="size-7" />
                        <Skeleton className="mt-2 h-6 w-3/4" />
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="mt-4 h-control w-full" />
                        <Skeleton className="h-control w-full" />
                    </div>
                )}

                {step === 'email' && (
                    <>
                        <LogoMark className="mb-4.5" />
                        <Heading
                            title={<>Prépare-toi pour <span className="text-primary-text">l’aventure</span></>}
                            description="Connecte-toi ou crée ton compte, sans mot de passe."
                        />
                        {alert && <Alert tone="danger" className="mt-5">{alert}</Alert>}

                        <div className="mt-6 flex flex-col gap-2.5">
                            <Button variant="secondary" block icon="logos:google-icon" loading={pending === 'google'} disabled={pending !== null} onClick={() => oauth('google')}>
                                Continuer avec Google
                            </Button>
                            <Button variant="secondary" block icon="logos:discord-icon" loading={pending === 'discord'} disabled={pending !== null} onClick={() => oauth('discord')}>
                                Continuer avec Discord
                            </Button>
                        </div>

                        <Divider label="ou par e-mail" className="my-5" />

                        <form onSubmit={sendCode} noValidate>
                            <Field label="Adresse e-mail" error={fieldError}>
                                <Input
                                    type="email"
                                    icon="mail"
                                    autoComplete="email"
                                    placeholder="toi@exemple.fr"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                />
                            </Field>
                            <Button type="submit" block iconRight="arrow-right" className="mt-3.5" loading={pending === 'send'} disabled={pending !== null}>
                                Recevoir mon code
                            </Button>
                        </form>

                        {/* Acceptation des CGU (docs/DESIGN.md §5 « Connexion ») : vaut aussi pour Google / Discord */}
                        <p className="mt-4 text-center text-xs text-muted">
                            En continuant, tu acceptes les <Link href="/terms" className={LEGAL_LINK}>CGU</Link> et
                            la <Link href="/privacy" className={LEGAL_LINK}>politique de confidentialité</Link>.
                        </p>
                    </>
                )}

                {step === 'code' && (
                    <>
                        <Button variant="ghost" size="sm" icon="arrow-left" className="mb-3.5 -ml-2.5" onClick={() => goTo('email')} disabled={pending !== null}>
                            Changer d’e-mail
                        </Button>
                        <Heading
                            title="Vérifie tes e-mails"
                            description={<>Code à 6 chiffres envoyé à <strong className="font-semibold text-foreground">{email}</strong>.</>}
                        />
                        {alert && <Alert tone="danger" className="mt-5">{alert}</Alert>}

                        <Field className="mt-6" hint="Le code est valable 1 heure." error={fieldError}>
                            <OtpInput key={otpKey} autoFocus value={code} onChange={setCode} onComplete={verifyCode} disabled={pending === 'verify'} />
                        </Field>
                        <Button block className="mt-4.5" loading={pending === 'verify'} disabled={code.length !== 6 || pending !== null} onClick={() => verifyCode(code)}>
                            {pending === 'verify' ? 'Vérification…' : 'Me connecter'}
                        </Button>

                        <p className="mt-3.5 text-center text-small text-muted">
                            Rien reçu ?{' '}
                            {cooldown > 0
                                ? <span>Renvoyer le code (dans {cooldown} s)</span>
                                : (
                                    <button type="button" onClick={() => sendCode()} disabled={pending !== null} className="cursor-pointer text-primary-text underline underline-offset-3 disabled:opacity-45">
                                        Renvoyer le code
                                    </button>
                                )}
                        </p>
                    </>
                )}

                {step === 'profile' && (
                    <>
                        <LogoMark className="mb-4.5" />
                        <Heading
                            title="Choisis ton pseudo"
                            description="C’est ton nom de lecteur et d’auteur sur Taleway. Tu pourras le changer plus tard."
                        />
                        {alert && <Alert tone="danger" className="mt-5">{alert}</Alert>}

                        <form onSubmit={createProfile} noValidate className="mt-6">
                            <Field label="Pseudo" hint="Lettres, chiffres et _ (3 caractères minimum)." error={fieldError}>
                                <Input
                                    addon="@"
                                    autoFocus
                                    autoComplete="username"
                                    spellCheck={false}
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                />
                            </Field>
                            <Button type="submit" block className="mt-3.5" loading={pending === 'profile'} disabled={pending !== null}>
                                Créer mon profil
                            </Button>
                        </form>
                    </>
                )}
            </Card>
        </div>
    )
}

function Heading({ title, description }: { title: ReactNode, description: ReactNode }) {
    return (
        <>
            <h2 className="text-2xl">{title}</h2>
            <p className="mt-1.5 text-sm text-muted">{description}</p>
        </>
    )
}
