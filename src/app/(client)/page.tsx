import { Suspense } from "react"
import { Catalog, CatalogSkeleton } from "@/components/catalog/Catalog"

/**
 * Accueil = catalogue des histoires publiées, sans hero (décision PO, docs/DESIGN.md §5).
 * Le titre est statique (prérendu) ; le catalogue lit `?q=` et la base, donc sous <Suspense>.
 */
export default function Home({ searchParams }: PageProps<"/">) {
    return (
        <div className="mx-auto w-full max-w-310 px-4 pt-8 pb-16 sm:px-7">
            <h1 className="font-serif text-[clamp(1.875rem,3.5vw,2.5rem)]">Explorer</h1>
            <Suspense fallback={<CatalogSkeleton />}>
                <Catalog searchParams={searchParams} />
            </Suspense>
        </div>
    )
}
