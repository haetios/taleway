'use client'

import { useState } from "react"
import { GRID_CLASSES, StoryCard, type StoryCardData } from "@/components/catalog/StoryCard"
import { Button } from "@/components/ui/Button"
import { Alert } from "@/components/ui/Feedback"
import { Modal } from "@/components/ui/Modal"
import { useToast } from "@/components/ui/Toast"
import { api } from "@/lib/api-client"
import { GENERIC_ERROR, tooManyAttempts } from "@/lib/user-messages"

/** Histoire de la bibliothèque : données de la carte + date de lecture déjà formatée (serveur). */
export type LibraryEntry = StoryCardData & { readLabel: string }

/** « 1 histoire en cours », « 3 histoires en cours ». */
function inProgressCount(total: number): string {
    return `${total} ${total === 1 ? 'histoire en cours' : 'histoires en cours'}`
}

/**
 * Liste de la bibliothèque (docs/DESIGN.md §5 « Bibliothèque ») : compteur, grille de cartes avec
 * « Lu le … », « Reprendre » et « Retirer ». Retirer = modale de confirmation puis
 * DELETE /api/bookmark/{slug} ; la carte disparaît sans recharger la page.
 */
export function LibraryList({ initialEntries }: { initialEntries: LibraryEntry[] }) {
    const toast = useToast()
    const [entries, setEntries] = useState(initialEntries)
    const [target, setTarget] = useState<LibraryEntry | null>(null)
    const [removing, setRemoving] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const close = () => {
        setTarget(null)
        setError(null)
    }

    const remove = async () => {
        if (!target) return
        setError(null)
        setRemoving(true)
        const result = await api(`/bookmark/${target.slug}`, { method: 'DELETE' })
        setRemoving(false)

        // 404 : déjà retiré (autre onglet, autre appareil) → même résultat pour le lecteur
        if (!result.ok && result.status !== 404) {
            setError(result.status === 429 ? tooManyAttempts(result.retryAfter) : `Impossible de retirer l'histoire. ${GENERIC_ERROR}`)
            return
        }

        setEntries((current) => current.filter((entry) => entry.slug !== target.slug))
        close()
        toast({ tone: 'success', title: 'Histoire retirée de ta bibliothèque.' })
    }

    if (entries.length === 0) return <EmptyLibrary />

    return (
        <>
            <p className="mt-2 text-sm text-muted">{inProgressCount(entries.length)}</p>

            <ul className={`mt-6 ${GRID_CLASSES}`}>
                {entries.map((entry) => (
                    <li key={entry.id}>
                        <StoryCard story={entry}>
                            <p className="text-xs text-muted">Lu le {entry.readLabel}</p>
                            <div className="mt-2 flex flex-wrap gap-2">
                                <Button size="sm" variant="soft" icon="play" href={`/read/${entry.slug}`}>Reprendre</Button>
                                <Button size="sm" variant="ghost" icon="x" onClick={() => { setError(null); setTarget(entry) }}>Retirer</Button>
                            </div>
                        </StoryCard>
                    </li>
                ))}
            </ul>

            <Modal
                open={target !== null}
                onClose={close}
                icon="bookmark"
                tone="danger"
                title="Retirer cette histoire ?"
                description={target && <>«&nbsp;{target.title}&nbsp;» quittera ta bibliothèque et ta progression sera perdue.</>}
                actions={(
                    <>
                        <Button variant="secondary" onClick={close}>Annuler</Button>
                        <Button variant="danger" loading={removing} onClick={remove}>Retirer</Button>
                    </>
                )}
            >
                {error && <Alert tone="danger">{error}</Alert>}
            </Modal>
        </>
    )
}

/** Aucune histoire commencée (ou dernière retirée). */
function EmptyLibrary() {
    return (
        <div className="mt-8 flex flex-col items-center gap-4 rounded-lg border border-dashed border-border-strong px-6 py-16 text-center">
            <p className="text-muted">Tu n&apos;as encore commencé aucune histoire.</p>
            <Button variant="secondary" icon="compass" href="/">Explorer les histoires</Button>
        </div>
    )
}
