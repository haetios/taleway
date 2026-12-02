'use client'

import { useEffect, useId, useRef, type ReactNode } from "react"
import { cn } from "@/lib/cn"
import { Icon, type IconName } from "./Icon"
import { toneStyle, type Tone } from "./tone"

/**
 * Modale (dialog natif : focus piégé, Échap, fond assombri). Contrôlée par `open` / `onClose`.
 * Confirmation : <Modal open={open} onClose={close} icon="trash-2" tone="danger" title="Supprimer « La cave » ?"
 *                       description="3 choix pointent vers cette page." actions={<>…boutons…</>} />
 */
export function Modal(
    {
        open,
        onClose,
        title,
        description,
        icon,
        tone = 'primary',
        actions,
        className,
        children,
    }:
    {
        open: boolean
        onClose: () => void
        title: ReactNode
        description?: ReactNode
        /** Pastille d'icône à gauche du titre (ex : "trash-2" + tone="danger") */
        icon?: IconName
        tone?: Tone
        /** Boutons du pied, alignés à droite */
        actions?: ReactNode
        className?: string
        children?: ReactNode
    }
) {
    const ref = useRef<HTMLDialogElement>(null)
    const titleId = useId()

    useEffect(() => {
        const dialog = ref.current
        if (!dialog) return
        if (open && !dialog.open) dialog.showModal()
        if (!open && dialog.open) dialog.close()
    }, [open])

    return (
        <dialog
            ref={ref}
            onClose={onClose}
            // Clic sur le fond (hors du contenu) = fermeture
            onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
            aria-labelledby={titleId}
            className={cn(
                'm-auto w-[calc(100%-2rem)] max-w-105 rounded-lg border border-border bg-surface p-0 text-foreground shadow-lg',
                'backdrop:bg-foreground/40',
                className,
            )}
        >
            <div className="flex items-start gap-3 px-5 pt-4.5">
                {icon && (
                    <span
                        style={toneStyle(tone)}
                        className="grid size-9 shrink-0 place-items-center rounded-md bg-[color-mix(in_oklab,var(--tone)_14%,transparent)] text-(--tone)"
                    >
                        <Icon name={icon} />
                    </span>
                )}
                <div className="flex-1">
                    <h4 id={titleId} className="text-base">{title}</h4>
                    {description && <p className="mt-1 text-sm text-muted">{description}</p>}
                </div>
            </div>
            {children && <div className="px-5 pt-4">{children}</div>}
            {actions && <div className="flex justify-end gap-2 p-4">{actions}</div>}
        </dialog>
    )
}
