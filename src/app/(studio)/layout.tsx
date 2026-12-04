/**
 * Studio en pleine fenêtre (canevas) : ni header ni footer du site (docs/DESIGN.md §5, « Étape canevas »).
 */
export default function StudioLayout({ children }: { children: React.ReactNode }) {
    return <main className="flex min-h-dvh flex-col">{children}</main>
}
