// Where songs go after an import started from the "Import and export" window.
// Reading a file takes a while, and its converter only knows the songs, not what was chosen in the window.

const VALID_FOR = 5 * 60 * 1000

let target: {
    projectId: string | null
    imports: number
    until: number
} | null = null

/** `projectId`: the playlist that gets the songs, or null for the library only.
 *  `imports`: how many times songs will arrive (every PDF arrives by itself, other files of one format together) */
export function setImportTarget(projectId: string | null, imports: number) {
    target = imports > 0 ? { projectId, imports, until: Date.now() + VALID_FOR } : null
}

/** undefined: the import was not started from the window */
export function takeImportTarget(): string | null | undefined {
    if (!target || Date.now() > target.until) {
        target = null
        return undefined
    }

    const { projectId } = target
    target.imports--
    if (!target.imports) target = null
    return projectId
}
