import type { Metadata } from "next"
import Link from "next/link"
import { Icon, type IconName } from "@/components/ui/Icon"

export const metadata: Metadata = { title: "Lab — Studio et lecteur" }

const SHOWCASES: { href: string, icon: IconName, title: string, text: string }[] = [
    {
        href: '/lab/story/studio',
        icon: 'git-branch',
        title: '1. Graphe',
        text: "Les 5 types de nœuds (Début non supprimable, Page, Fin, Aiguillage, Note) et les 3 types d'arêtes (suite, choix, route). Tire un lien depuis une poignée, lâche-le dans le vide, P/F/A/N, Suppr, Ctrl Z.",
    },
    {
        href: '/lab/story/studio?select=p-gardien',
        icon: 'panel-right-close',
        title: '2. Panneau latéral',
        text: "Page « Le gardien » sélectionnée : contenu, sommaire des choix (ordre, badges), clic sur un choix → panneau Choix (conditions, masqué/verrouillé, effets, unique). Aussi : Aiguillage, Route, Fin, Variables.",
    },
    {
        href: '/lab/story/reader?companion=1',
        icon: 'layers',
        title: '3. Lecteur avec compagnon',
        text: "Page par page, sauvegarde automatique, touches 1–9, choix verrouillés, fins découvertes. Compagnon en maquette : sac, jauges, carte, carnet.",
    },
    {
        href: '/lab/story/reader?debug=1',
        icon: 'bug',
        title: '4. Lecteur en mode debug',
        text: "Variables éditables, « Aller à la page », parcours cliquable, choix masqués visibles, Recommencer / Éditer (ouvre le nœud dans le studio).",
    },
]

/** LAB — vitrines du studio et du lecteur, à valider par le PO avant le vrai développement. */
export default function StoryLabIndex() {
    return (
        <div className="min-h-dvh bg-background text-foreground">
            <div className="mx-auto max-w-260 px-6 pt-14 pb-20">
                <p className="text-[11.5px] font-semibold tracking-[.09em] text-muted uppercase">Taleway · Lab</p>
                <h1 className="mt-2 font-serif text-[clamp(2rem,4vw,3.1rem)]">Studio et lecteur</h1>
                <p className="mt-3 max-w-180 text-muted">
                    Prototypes à valider avant le développement réel. Histoire de démonstration « Le phare de Kerros ».
                    Tout est local : rien n&apos;est enregistré en base. « Tester » dans le studio ouvre le lecteur sur le graphe modifié.
                </p>
                <ul className="mt-10 grid gap-4 sm:grid-cols-2">
                    {SHOWCASES.map((showcase) => (
                        <li key={showcase.href}>
                            <Link
                                href={showcase.href}
                                className="flex h-full flex-col gap-2 rounded-lg border border-border bg-surface p-5 shadow-sm transition-[box-shadow,translate] duration-200 hover:-translate-y-0.5 hover:shadow-md"
                            >
                                <span className="grid size-9 place-items-center rounded-md bg-primary-soft text-primary-text"><Icon name={showcase.icon} size={18} /></span>
                                <span className="text-[17px] font-semibold">{showcase.title}</span>
                                <span className="text-sm text-muted">{showcase.text}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    )
}
