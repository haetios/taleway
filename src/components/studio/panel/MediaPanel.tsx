'use client'

import Link from "next/link"
import { useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/Button"
import { Alert, Progress } from "@/components/ui/Feedback"
import { Icon } from "@/components/ui/Icon"
import { Modal } from "@/components/ui/Modal"
import { formatBytes, MEDIA_LIMITS, type MediaKind } from "@/lib/media-files"
import { mediaUsage } from "@/story/media"
import { usePanel } from "./context"
import { INPUT_ACCEPT, useMedia, usageLabel, type MediaAccept, type MediaDto } from "./media"
import { PanelFrame } from "./PanelFrame"

/**
 * Onglet « Médias » et fenêtre « Choisir une image / un son » (docs/DESIGN.md « Étape médias », ADR 0039).
 * Médiathèque par histoire : téléverser, quota, « Utilisé dans N blocs », supprimer partout (après confirmation).
 */

const MIB = 1024 * 1024

/** Bouton « Téléverser » + sélecteur de fichiers caché ; `onUploaded` reçoit le média une fois validé. */
function UploadButton({ accept, onUploaded }: { accept: MediaAccept, onUploaded?: (media: MediaDto) => void }) {
    const { upload, uploading } = useMedia()
    const input = useRef<HTMLInputElement>(null)
    return (
        <>
            <Button variant="secondary" size="sm" icon="upload" loading={uploading !== null} onClick={() => input.current?.click()}>
                Téléverser
            </Button>
            <input
                ref={input}
                type="file"
                hidden
                accept={INPUT_ACCEPT[accept]}
                onChange={async (event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (!file) return
                    const media = await upload(file, accept)
                    if (media) onUploaded?.(media)
                }}
            />
        </>
    )
}

function UploadFeedback() {
    const { uploading, error } = useMedia()
    return (
        <>
            {uploading && <p className="text-xs text-muted" role="status">Envoi de « {uploading} »…</p>}
            {error && <Alert tone="danger">{error}</Alert>}
        </>
    )
}

function RightsReminder() {
    return (
        <p className="text-xs text-muted">
            N&apos;envoie que des fichiers dont tu as les droits et conformes aux{' '}
            <Link href="/terms" target="_blank" className="text-primary-text underline">conditions d&apos;utilisation</Link>.
        </p>
    )
}

function Thumbnail({ media }: { media: MediaDto }) {
    if (media.kind === 'sound') {
        return <span className="grid size-10 shrink-0 place-items-center rounded-sm bg-surface-2 text-muted"><Icon name="music" size={18} /></span>
    }
    // Fichier servi tel quel par Supabase Storage (pas d'optimisation next/image : hôte variable, plan gratuit)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={media.url} alt="" loading="lazy" className="size-10 shrink-0 rounded-sm border border-border object-cover" />
}

export function MediaPanel() {
    const { graph } = usePanel()
    const { items, quota, remove } = useMedia()
    const usage = useMemo(() => mediaUsage(graph), [graph])
    const [confirming, setConfirming] = useState<MediaDto | null>(null)
    const [deleting, setDeleting] = useState(false)
    const confirmingUses = confirming ? usage.get(confirming.id) ?? 0 : 0

    return (
        <PanelFrame icon="image" eyebrow="Histoire" title={`Médias (${items.length})`} footer={<UploadButton accept="any" />}>
            <div className="flex flex-col gap-1.5">
                <Progress value={(quota.used / quota.quota) * 100} label="Espace utilisé" />
                <p className="text-xs text-muted tabular-nums">
                    {(quota.used / MIB).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo / {MEDIA_LIMITS.storyQuotaBytes / MIB} Mo
                </p>
            </div>
            <RightsReminder />
            <UploadFeedback />
            {items.length === 0
                ? <p className="text-sm text-muted">Aucun média. Téléverse des images (JPEG, PNG, WebP, GIF : 5 Mo max) ou des sons (MP3, OGG, M4A : 10 Mo max).</p>
                : (
                    <ul className="flex flex-col gap-2">
                        {items.map((media) => (
                            <li key={media.id} className="flex items-center gap-2.5 rounded-md border border-border bg-surface p-2">
                                <Thumbnail media={media} />
                                <div className="flex min-w-0 flex-1 flex-col">
                                    <span className="truncate text-sm font-medium" title={media.name}>{media.name}</span>
                                    <span className="text-xs text-muted">{formatBytes(media.size)} · {usageLabel(usage.get(media.id) ?? 0)}</span>
                                </div>
                                <Button variant="danger-ghost" size="sm" icon="trash-2" aria-label="Supprimer le média" onClick={() => setConfirming(media)} />
                            </li>
                        ))}
                    </ul>
                )}

            <Modal
                open={confirming !== null}
                onClose={() => setConfirming(null)}
                icon="trash-2"
                tone="danger"
                title={`Supprimer « ${confirming?.name ?? ''} » ?`}
                description={confirmingUses > 0
                    ? `${usageLabel(confirmingUses)} : ils seront retirés. Action définitive.`
                    : 'Action définitive.'}
                actions={(
                    <>
                        <Button variant="secondary" onClick={() => setConfirming(null)}>Annuler</Button>
                        <Button
                            variant="danger"
                            loading={deleting}
                            onClick={async () => {
                                if (!confirming) return
                                setDeleting(true)
                                await remove(confirming.id)
                                setDeleting(false)
                                setConfirming(null)
                            }}
                        >
                            Supprimer
                        </Button>
                    </>
                )}
            />
        </PanelFrame>
    )
}

/** Fenêtre « Choisir une image / un son » : médias de ce type, ou téléverser (le fichier envoyé est choisi aussitôt). */
export function MediaPicker(
    { kind, open, onClose, onPick }:
    { kind: MediaKind, open: boolean, onClose: () => void, onPick: (media: MediaDto) => void }
) {
    const { items, clearError, uploading } = useMedia()
    const choices = items.filter((media) => media.kind === kind)
    const close = () => {
        clearError()
        onClose()
    }
    return (
        <Modal
            open={open}
            onClose={close}
            icon={kind === 'image' ? 'image' : 'music'}
            title={kind === 'image' ? 'Choisir une image' : 'Choisir un son'}
            actions={(
                <>
                    <UploadButton accept={kind} onUploaded={onPick} />
                    <Button variant="ghost" onClick={close}>Fermer</Button>
                </>
            )}
        >
            <div className="flex flex-col gap-2.5">
                {choices.length === 0
                    ? <p className="text-sm text-muted">{kind === 'image' ? 'Aucune image' : 'Aucun son'} dans la médiathèque : téléverses-en un.</p>
                    : (
                        <ul className="flex max-h-72 flex-col gap-1.5 overflow-y-auto">
                            {choices.map((media) => (
                                <li key={media.id}>
                                    <button
                                        type="button"
                                        disabled={uploading !== null}
                                        onClick={() => onPick(media)}
                                        className="flex w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 items-center gap-2.5 rounded-md border border-border p-2 text-left transition-colors duration-150 hover:bg-hover"
                                    >
                                        <Thumbnail media={media} />
                                        <span className="truncate text-sm font-medium">{media.name}</span>
                                        <span className="ml-auto shrink-0 text-xs text-muted">{formatBytes(media.size)}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                <RightsReminder />
                <UploadFeedback />
            </div>
        </Modal>
    )
}
