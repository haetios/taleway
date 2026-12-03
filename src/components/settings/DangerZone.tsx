'use client'

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/Button"
import { Card, CardBody, CardHeader } from "@/components/ui/Card"
import { Field } from "@/components/ui/Field"
import { Alert } from "@/components/ui/Feedback"
import { Input } from "@/components/ui/Input"
import { Modal } from "@/components/ui/Modal"
import { useToast } from "@/components/ui/Toast"
import { api } from "@/lib/api-client"
import { GENERIC_ERROR, tooManyAttempts } from "@/lib/user-messages"

const CONSEQUENCES = 'Ton compte, ton profil et toutes tes histoires (publiées et brouillons) sont supprimés définitivement.'

/**
 * Zone de danger de /settings : suppression du compte (DELETE /api/profile/{id}).
 * Modale : « Supprimer définitivement » actif seulement si le pseudo saisi est exact (casse comprise).
 * Succès → l'API efface la session, retour à l'accueil + toast ; échec → message dans la modale.
 */
export function DangerZone({ userId, username }: { userId: string, username: string }) {
    const router = useRouter()
    const toast = useToast()
    const [open, setOpen] = useState(false)
    const [confirmation, setConfirmation] = useState('')
    const [error, setError] = useState<string | null>(null)
    const [deleting, setDeleting] = useState(false)

    const close = () => {
        setOpen(false)
        setConfirmation('')
        setError(null)
    }

    const remove = async () => {
        setError(null)
        setDeleting(true)
        const result = await api(`/profile/${userId}`, { method: 'DELETE' })
        setDeleting(false)

        if (!result.ok) {
            setError(result.status === 429 ? tooManyAttempts(result.retryAfter) : `La suppression a échoué. ${GENERIC_ERROR}`)
            return
        }

        setOpen(false)
        toast({ tone: 'success', title: 'Ton compte a été supprimé.' })
        router.push('/')
        router.refresh() // header : déconnecté
    }

    return (
        <>
            <section id="suppression" className="scroll-mt-24">
                <Card danger>
                    <CardHeader title="Zone de danger" />
                    <CardBody>
                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <div>
                                <p className="text-sm font-semibold">Supprimer mon compte</p>
                                <p className="mt-1 text-sm text-muted">{CONSEQUENCES}</p>
                            </div>
                            <Button variant="danger" icon="trash-2" onClick={() => setOpen(true)}>Supprimer mon compte</Button>
                        </div>
                    </CardBody>
                </Card>
            </section>

            {/* Hors de la section : son texte (dialog fermé mais présent) ne double pas celui de la carte */}
            <Modal
                open={open}
                onClose={close}
                icon="trash-2"
                tone="danger"
                title="Supprimer ton compte ?"
                description={CONSEQUENCES}
                actions={(
                    <>
                        <Button variant="secondary" onClick={close}>Annuler</Button>
                        <Button variant="danger" disabled={confirmation !== username} loading={deleting} onClick={remove}>
                            Supprimer définitivement
                        </Button>
                    </>
                )}
            >
                <div className="flex flex-col gap-3">
                    <Field label="Tape ton pseudo pour confirmer" hint={`@${username}`}>
                        <Input
                            autoComplete="off"
                            spellCheck={false}
                            value={confirmation}
                            onChange={(e) => setConfirmation(e.target.value)}
                        />
                    </Field>
                    {error && <Alert tone="danger">{error}</Alert>}
                </div>
            </Modal>
        </>
    )
}
