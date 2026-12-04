'use client'

import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/Button"
import { Field } from "@/components/ui/Field"
import { Input } from "@/components/ui/Input"
import { Modal } from "@/components/ui/Modal"
import { api } from "@/lib/api-client"
import { GENERIC_ERROR, tooManyAttempts } from "@/lib/user-messages"
import { titleRule } from "@/validations/rules/title"

/**
 * « Nouvelle histoire » (/studio) : modale avec le titre → POST /api/story → ouverture du canevas.
 * Erreurs sous le champ : titre vide ou trop long, déjà pris (409), trop de créations (429).
 */
export function NewStoryButton() {
    const router = useRouter()
    const [open, setOpen] = useState(false)
    const [title, setTitle] = useState('')
    const [error, setError] = useState<string | null>(null)
    const [creating, setCreating] = useState(false)

    const close = () => {
        if (creating) return
        setOpen(false)
        setTitle('')
        setError(null)
    }

    async function create(event: FormEvent) {
        event.preventDefault()
        const parsed = titleRule.safeParse(title)
        if (!parsed.success) {
            setError(title.trim() === '' ? 'Donne un titre à ton histoire.' : 'Ce titre est trop long.')
            return
        }

        setCreating(true)
        setError(null)
        const result = await api<{ slug: string }>('/story', { method: 'POST', body: { title: parsed.data } })
        if (result.ok && result.data) {
            // Next 16 garde l'état et le rendu des pages visitées : au retour arrière, /studio doit montrer une
            // modale fermée et une liste à jour (nouvelle histoire comprise)
            setCreating(false)
            setOpen(false)
            setTitle('')
            router.refresh()
            router.push(`/studio/${result.data.slug}`)
            return
        }
        setCreating(false)
        setError(
            result.status === 409 ? 'Tu as déjà une histoire avec ce titre.'
                : result.status === 429 ? tooManyAttempts(result.retryAfter)
                    : GENERIC_ERROR,
        )
    }

    return (
        <>
            <Button icon="plus" onClick={() => setOpen(true)}>Nouvelle histoire</Button>
            <Modal
                open={open}
                onClose={close}
                icon="pen-tool"
                title="Nouvelle histoire"
            >
                <form onSubmit={create} className="flex flex-col gap-4" noValidate>
                    <Field label="Titre" error={error ?? undefined}>
                        <Input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus maxLength={248} />
                    </Field>
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="secondary" onClick={close}>Annuler</Button>
                        <Button type="submit" loading={creating}>Créer</Button>
                    </div>
                </form>
            </Modal>
        </>
    )
}
