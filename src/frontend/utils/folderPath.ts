function getParts(path: string) {
    return path.split(/[\\/]+/).filter(Boolean)
}

export function isInsideFolder(path: string, root: string) {
    const parts = getParts(path)
    const rootParts = getParts(root)
    if (!rootParts.length || parts.includes("..") || parts.includes(".")) return false

    return rootParts.every((part, i) => parts[i] === part)
}

// the folder above, "" when that is the root itself, or null when already at the root
export function getParentInside(path: string, root: string) {
    const depth = getParts(path).length - getParts(root).length
    if (depth <= 0 || !isInsideFolder(path, root)) return null
    if (depth === 1) return ""

    return path.replace(/[\\/]+$/, "").replace(/[\\/]+[^\\/]+$/, "")
}
