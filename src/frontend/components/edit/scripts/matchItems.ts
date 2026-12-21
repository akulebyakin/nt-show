// NT Show: helpers for editing many slides at once (no stores, so they can be tested)

import type { Item } from "../../../../types/Show"

// find the same items on another slide
// all text boxes are picked = all text boxes there, just the second text box is picked = the second text box there
export function getMatchingItems(sourceItems: Item[], picked: number[], targetItems: Item[]): number[] {
    const getIndexesByType = (items: Item[]) => {
        const types: { [key: string]: number[] } = {}
        items.forEach((item, i) => {
            const type = item?.type || "text"
            if (!types[type]) types[type] = []
            types[type].push(i)
        })
        return types
    }

    const source = getIndexesByType(sourceItems)
    const target = getIndexesByType(targetItems)

    const matching = Object.entries(target).flatMap(([type, targetIndexes]) => {
        const sourceIndexes = source[type] || []
        if (!sourceIndexes.length) return []
        if (sourceIndexes.every((index) => picked.includes(index))) return targetIndexes
        return targetIndexes.filter((_, i) => picked.includes(sourceIndexes[i]))
    })

    return matching.sort((a, b) => a - b)
}

// changes to many slides with the same group are one step when undoing
export function getEditGroup(targets: { id: string }[], change: string): string | undefined {
    if (targets.length < 2) return undefined

    let hash = 0
    for (const char of targets.map(({ id }) => id).join()) hash = (hash * 31 + char.charCodeAt(0)) | 0
    return `slides_${targets.length}_${hash}_${change}`
}
