import type { ReactNode } from "react"
import { Icon, type IconName } from "@/components/ui/Icon"

/** Gabarit d'un onglet du panneau : en-tête (surtitre + H2), contenu défilant, pied d'actions. */
export function PanelFrame(
    { icon, eyebrow, title, back, footer, children }:
    { icon: IconName, eyebrow: ReactNode, title: ReactNode, back?: ReactNode, footer?: ReactNode, children: ReactNode }
) {
    return (
        <>
            <header className="border-b border-border px-4 pt-3 pb-3.5">
                {back}
                <div className="flex items-center gap-1.5 text-[11.5px] font-semibold tracking-[.09em] text-muted uppercase">
                    <Icon name={icon} size={13} /> {eyebrow}
                </div>
                <h2 className="mt-1 truncate text-[17px]">{title}</h2>
            </header>
            <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">{children}</div>
            {footer && <footer className="flex items-center justify-between gap-2 border-t border-border bg-surface-2 px-4 py-2.5">{footer}</footer>}
        </>
    )
}

export function Section({ title, action, children }: { title: string, action?: ReactNode, children: ReactNode }) {
    return (
        <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
                <h3 className="text-[11.5px] font-semibold tracking-[.09em] text-muted uppercase">{title}</h3>
                {action}
            </div>
            {children}
        </section>
    )
}
