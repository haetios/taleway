'use client'

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/Button"
import { Card, CardBody, CardFooter, CardHeader } from "@/components/ui/Card"
import { Field } from "@/components/ui/Field"
import { Input, Textarea } from "@/components/ui/Input"
import { useToast } from "@/components/ui/Toast"
import { api } from "@/lib/api-client"
import { usernameRule } from "@/validations/rules"
import { GENERIC_ERROR, tooManyAttempts } from "@/lib/user-messages"

const BIO_MAX = 255
const USERNAME_HINT = '3 caractères minimum : lettres, chiffres et _'

type Profile = { username: string, bio: string }

/**
 * Carte « Profil » de /settings : pseudo + bio (PUT /api/profile/settings).
 * Annuler / Enregistrer désactivés tant que rien n'a changé ; pseudo validé côté client
 * avec la même règle zod que l'API ; succès → header re-rendu (nouveau pseudo).
 */
export function ProfileCard({ username, bio }: { username: string, bio: string | null }) {
    const router = useRouter()
    const toast = useToast()
    const [saved, setSaved] = useState<Profile>({ username, bio: bio ?? '' })
    const [draft, setDraft] = useState<Profile>(saved)
    const [usernameError, setUsernameError] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)

    const dirty = draft.username !== saved.username || draft.bio !== saved.bio

    const validateUsername = (value: string) => {
        const valid = usernameRule.safeParse(value).success
        setUsernameError(valid ? null : `Pseudo invalide : ${USERNAME_HINT}.`)
        return valid
    }

    const cancel = () => {
        setDraft(saved)
        setUsernameError(null)
    }

    const save = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!dirty || !validateUsername(draft.username)) return

        const next = { username: draft.username.trim(), bio: draft.bio }
        setSaving(true)
        const result = await api('/profile/settings', { method: 'PUT', body: next })
        setSaving(false)

        if (result.ok) {
            setSaved(next)
            setDraft(next)
            toast({ tone: 'success', title: 'Profil enregistré.' })
            router.refresh() // header : nouveau pseudo
        } else if (result.status === 409) {
            setUsernameError('Ce pseudo est déjà pris.')
        } else if (result.status === 429) {
            toast({ tone: 'danger', title: tooManyAttempts(result.retryAfter) })
        } else {
            toast({ tone: 'danger', title: 'Impossible d\'enregistrer le profil.', description: GENERIC_ERROR })
        }
    }

    return (
        <section id="profil" className="scroll-mt-24">
            <Card>
                <form onSubmit={save} noValidate>
                    <CardHeader title="Profil" description="Visible sur ta page auteur." />
                    <CardBody>
                        <Field label="Pseudo" hint={USERNAME_HINT} error={usernameError}>
                            <Input
                                addon="@"
                                autoComplete="username"
                                value={draft.username}
                                onChange={(e) => {
                                    setDraft({ ...draft, username: e.target.value })
                                    setUsernameError(null)
                                }}
                                onBlur={(e) => { if (e.target.value !== saved.username) validateUsername(e.target.value) }}
                            />
                        </Field>
                        <Field label="Bio" counter={`${draft.bio.length} / ${BIO_MAX}`}>
                            <Textarea
                                maxLength={BIO_MAX}
                                value={draft.bio}
                                onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                            />
                        </Field>
                    </CardBody>
                    <CardFooter>
                        <Button variant="secondary" disabled={!dirty || saving} onClick={cancel}>Annuler</Button>
                        <Button type="submit" disabled={!dirty} loading={saving}>Enregistrer</Button>
                    </CardFooter>
                </form>
            </Card>
        </section>
    )
}
