'use client'

import { useEffect, useRef, useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { Input } from "@/components/ui/Input"
import { Kbd } from "@/components/ui/Feedback"

/**
 * Recherche du header : Ctrl/⌘ K pour focus, Entrée → catalogue filtré (/?q=…).
 * Syntaxe reprise de GET /api/story : "@auteur", "#tag", ":catégorie", titre.
 */
export function HeaderSearch() {
    const router = useRouter()
    const inputRef = useRef<HTMLInputElement>(null)
    const [query, setQuery] = useState('')

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault()
                inputRef.current?.focus()
                inputRef.current?.select()
            }
        }
        document.addEventListener('keydown', onKeyDown)
        return () => document.removeEventListener('keydown', onKeyDown)
    }, [])

    const submit = (event: FormEvent) => {
        event.preventDefault()
        const q = query.trim()
        router.push(q ? `/?q=${encodeURIComponent(q)}` : '/')
        inputRef.current?.blur()
    }

    return (
        <form role="search" onSubmit={submit} className="hidden w-65 lg:block">
            <Input
                ref={inputRef}
                type="text"
                enterKeyHint="search"
                controlSize="sm"
                icon="search"
                aria-label="Rechercher une histoire"
                placeholder="Titre, @auteur, #tag…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') e.currentTarget.blur() }}
                suffix={<Kbd>Ctrl K</Kbd>}
            />
        </form>
    )
}
