/**
 * Lecteur en pleine fenêtre (docs/DESIGN.md §5 « Lecteur ») : ni header ni footer du site, la barre du lecteur
 * les remplace. La page fournit son `<main>`.
 */
export default function ReaderLayout({ children }: { children: React.ReactNode }) {
    return <div className="flex min-h-dvh flex-col">{children}</div>
}
