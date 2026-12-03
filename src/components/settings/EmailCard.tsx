'use client'

import { useEffect, useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/Button"
import { Card, CardBody, CardFooter, CardHeader } from "@/components/ui/Card"
import { Field } from "@/components/ui/Field"
import { Icon } from "@/components/ui/Icon"
import { Input } from "@/components/ui/Input"
import { OtpInput } from "@/components/ui/OtpInput"
import { useToast } from "@/components/ui/Toast"
import { api } from "@/lib/api-client"
import { emailRule } from "@/validations/rules"
import { GENERIC_ERROR, tooManyAttempts } from "@/lib/user-messages"

/** Délai avant « Renvoyer les codes » (identique à la page de connexion). */
const RESEND_DELAY = 30

type Status = { email: string, pendingEmail: string | null }
type Target = 'current' | 'new'
type Codes = Record<Target, string>

const EMPTY_CODES: Codes = { current: '', new: '' }
const NONE_ACCEPTED: Record<Target, boolean> = { current: false, new: false }

/**
 * Carte « Adresse e-mail » de /settings — double confirmation (docs/DESIGN.md §5) :
 *   lecture : adresse actuelle + « Modifier »
 *   étape 1 : nouvelle adresse → POST /api/profile/email (un code envoyé à chaque adresse)
 *   étape 2 : un code par adresse → POST /api/profile/email/verify pour chaque code non encore
 *             accepté ; un code accepté n'est plus redemandé. Changement en attente au chargement
 *             → étape 2 directement. « Annuler » masque l'étape sans rien annuler côté serveur.
 */
export function EmailCard(
    { email, pendingEmail, confirmed }:
    Status & {
        /** Adresse dont le code est déjà accepté pour le changement en cours (rechargement entre les deux codes) */
        confirmed: Target | null
    }
) {
    const router = useRouter()
    const toast = useToast()
    const [status, setStatus] = useState<Status>({ email, pendingEmail })
    const [step, setStep] = useState<'view' | 'request' | 'confirm'>(pendingEmail ? 'confirm' : 'view')

    // Étape 1
    const [newAddress, setNewAddress] = useState('')
    const [addressError, setAddressError] = useState<string | null>(null)
    const [sending, setSending] = useState(false)

    // Étape 2
    const [codes, setCodes] = useState<Codes>(EMPTY_CODES)
    const [codeErrors, setCodeErrors] = useState<Partial<Record<Target, string>>>({})
    const [accepted, setAccepted] = useState(confirmed ? { ...NONE_ACCEPTED, [confirmed]: true } : NONE_ACCEPTED)
    const [confirming, setConfirming] = useState(false)
    const [cooldown, setCooldown] = useState(0)

    // Compte à rebours du renvoi
    useEffect(() => {
        if (cooldown <= 0) return
        const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000)
        return () => clearTimeout(timer)
    }, [cooldown])

    const addressOf = (target: Target) => (target === 'current' ? status.email : status.pendingEmail ?? '')

    /** Étape 1 et renvoi : POST /api/profile/email. Retourne true si les codes sont partis. */
    const sendCodes = async (address: string): Promise<boolean> => {
        setSending(true)
        const result = await api<Status>('/profile/email', { method: 'POST', body: { email: address } })
        setSending(false)

        if (result.ok && result.data) {
            setStatus(result.data)
            setCodes(EMPTY_CODES)
            setCodeErrors({})
            setAccepted(NONE_ACCEPTED) // nouveaux codes : tout est à revalider
            setCooldown(RESEND_DELAY)
            setStep('confirm')
            return true
        }
        const message =
            result.status === 409 ? 'Cette adresse est déjà utilisée par un autre compte.'
            : result.status === 400 ? 'Adresse e-mail invalide.'
            : result.status === 429 ? tooManyAttempts(result.retryAfter)
            : GENERIC_ERROR
        if (step === 'request') setAddressError(message)
        else toast({ tone: 'danger', title: 'Codes non renvoyés', description: message })
        return false
    }

    const request = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (sending) return
        const address = newAddress.trim()
        if (!emailRule.safeParse(address).success) return setAddressError('Adresse e-mail invalide.')
        if (address.toLowerCase() === status.email.toLowerCase()) return setAddressError('C\'est déjà ton adresse.')
        await sendCodes(address)
    }

    /** Vérifie chaque code non encore accepté (indépendamment : une erreur n'arrête pas l'autre). */
    const confirm = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (confirming) return // double Entrée : une seule vérification à la fois (état `accepted` à jour)
        const targets = (['current', 'new'] as const).filter((target) => !accepted[target])
        const missing = targets.filter((target) => codes[target].length !== 6)
        if (missing.length > 0) {
            return setCodeErrors(Object.fromEntries(missing.map((target) => [target, 'Saisis les 6 chiffres du code.'])))
        }

        setConfirming(true)
        const errors: Partial<Record<Target, string>> = {}
        for (const target of targets) {
            const result = await api<Status>('/profile/email/verify', {
                method: 'POST',
                body: { email: addressOf(target), token: codes[target] },
            })

            if (result.ok && result.data) {
                setAccepted((current) => ({ ...current, [target]: true }))
                if (!result.data.pendingEmail) {
                    // Second code accepté : adresse changée
                    setConfirming(false)
                    setStatus(result.data)
                    setStep('view')
                    toast({ tone: 'success', title: 'Adresse e-mail modifiée.' })
                    router.refresh()
                    return
                }
            } else if (result.status === 409) {
                // Code de cette adresse déjà accepté (autre onglet, état périmé) : ne plus le demander
                setAccepted((current) => ({ ...current, [target]: true }))
            } else if (result.status === 403) {
                errors[target] = 'Code invalide ou expiré.'
            } else if (result.status === 429) {
                errors[target] = tooManyAttempts(result.retryAfter)
            } else {
                errors[target] = GENERIC_ERROR
            }
        }
        setConfirming(false)
        setCodeErrors(errors)
    }

    const hide = () => {
        setStep('view')
        setNewAddress('')
        setAddressError(null)
        setCodeErrors({})
    }

    return (
        <section id="email" className="scroll-mt-24">
            <Card>
                <CardHeader title="Adresse e-mail" description="Tu te connectes avec un code envoyé à cette adresse." />

                {step === 'view' && (
                    <CardBody>
                        {/* Ligne interne : CardBody est déjà `flex-col` (pas de flex-row concurrent, erreur n°23) */}
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className="text-sm font-medium break-all">{status.email}</span>
                            <Button variant="secondary" size="sm" onClick={() => setStep('request')}>Modifier</Button>
                        </div>
                    </CardBody>
                )}

                {step === 'request' && (
                    <form onSubmit={request} noValidate>
                        <CardBody>
                            <Field label="Nouvelle adresse" error={addressError}>
                                <Input
                                    type="email"
                                    autoComplete="email"
                                    autoFocus
                                    value={newAddress}
                                    onChange={(e) => { setNewAddress(e.target.value); setAddressError(null) }}
                                    onBlur={(e) => {
                                        const value = e.target.value.trim()
                                        if (value && !emailRule.safeParse(value).success) setAddressError('Adresse e-mail invalide.')
                                    }}
                                />
                            </Field>
                        </CardBody>
                        <CardFooter>
                            <Button variant="secondary" onClick={hide}>Annuler</Button>
                            <Button type="submit" loading={sending}>Envoyer les codes</Button>
                        </CardFooter>
                    </form>
                )}

                {step === 'confirm' && (
                    <form onSubmit={confirm} noValidate>
                        <CardBody>
                            <p className="text-sm text-muted">Un code a été envoyé à chacune des deux adresses.</p>
                            {(['current', 'new'] as const).map((target) => {
                                const label = `Code reçu sur ${addressOf(target)}`
                                return accepted[target] ? (
                                    <p key={target} className="flex items-center gap-2 text-sm">
                                        <Icon name="circle-check" className="text-success" />
                                        <span>{label} : code validé</span>
                                    </p>
                                ) : (
                                    <Field key={target} label={label} error={codeErrors[target]}>
                                        <OtpInput
                                            label={label}
                                            value={codes[target]}
                                            onChange={(value) => {
                                                setCodes((current) => ({ ...current, [target]: value }))
                                                setCodeErrors((current) => ({ ...current, [target]: undefined }))
                                            }}
                                        />
                                    </Field>
                                )
                            })}
                        </CardBody>
                        <CardFooter className="flex-wrap">
                            <Button variant="ghost" onClick={hide}>Annuler</Button>
                            <Button
                                variant="secondary"
                                disabled={cooldown > 0}
                                loading={sending}
                                onClick={() => status.pendingEmail && sendCodes(status.pendingEmail)}
                            >
                                {cooldown > 0 ? `Renvoyer les codes (dans ${cooldown} s)` : 'Renvoyer les codes'}
                            </Button>
                            <Button type="submit" loading={confirming}>Confirmer</Button>
                        </CardFooter>
                    </form>
                )}
            </Card>
        </section>
    )
}
