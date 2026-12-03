import Link from "next/link"
import type { ReactNode } from "react"
import { Breadcrumbs } from "@/components/ui/Navigation"

/** Adresse de contact unique (éditeur, données personnelles, signalements). */
const CONTACT_EMAIL = 'contact@taleway.co'

/** Date de dernière mise à jour des trois textes (à changer à chaque modification d'un texte). */
const UPDATED_AT = '3 décembre 2026'

/**
 * Gabarit des pages légales (/legal, /privacy, /terms — docs/DESIGN.md §5 « Pages légales ») :
 * fil d'Ariane, H1, date de mise à jour, colonne de lecture, sections H2.
 * Textes statiques (Server Components prérendus) ; tutoiement comme le reste du site.
 */
export function LegalPage({ title, intro, children }: { title: string, intro?: ReactNode, children: ReactNode }) {
    return (
        <div className="mx-auto w-full max-w-200 px-4 pt-6 pb-16 sm:px-7">
            <Breadcrumbs items={[{ label: 'Accueil', href: '/' }, { label: title }]} />
            <h1 className="mt-3 font-serif text-[clamp(1.875rem,3.5vw,2.5rem)]">{title}</h1>
            <p className="mt-2 text-small text-muted">Dernière mise à jour : {UPDATED_AT}</p>
            {intro && <div className="mt-6 flex flex-col gap-3 text-foreground/90">{intro}</div>}
            <div className="mt-8 flex flex-col gap-9">{children}</div>
        </div>
    )
}

/** Section numérotée d'un texte légal : H2 + paragraphes / listes. */
export function LegalSection({ title, children }: { title: string, children: ReactNode }) {
    return (
        <section className="flex flex-col gap-3 text-foreground/90 [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">
            <h2 className="text-[19px] text-foreground">{title}</h2>
            {children}
        </section>
    )
}

/** Lien dans le texte (interne ou externe). */
export function LegalLink({ href, children }: { href: string, children: ReactNode }) {
    const className = 'font-medium text-primary-text underline underline-offset-2 hover:text-foreground'
    return href.startsWith('/')
        ? <Link href={href} className={className}>{children}</Link>
        : <a href={href} className={className} rel="noopener noreferrer" target={href.startsWith('mailto:') ? undefined : '_blank'}>{children}</a>
}

/** Lien `mailto:` vers l'adresse de contact. */
export function ContactLink() {
    return <LegalLink href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</LegalLink>
}
