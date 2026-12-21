// NT Show: one action on many slides creates one history entry per slide.
// Entries next to each other with the same "group" are undone / redone / listed as a single step.

type Entry = { group?: string }

export function isSameGroup(a: Entry | undefined, b: Entry | undefined) {
    return !!a?.group && a.group === b?.group
}

// keep the newest steps, a group counts as one step and is never cut in half
export function trimHistory<T extends Entry>(entries: T[], maxSteps: number): T[] {
    let steps = 0
    for (let i = entries.length - 1; i >= 0; i--) {
        if (!isSameGroup(entries[i], entries[i + 1])) steps++
        if (steps > maxSteps) return entries.slice(i + 1)
    }
    return entries
}

// one entry per step
export function collapseGroups<T extends Entry>(entries: T[]): T[] {
    return entries.filter((entry, i) => !isSameGroup(entry, entries[i - 1]))
}

// the last entry, or for a group: every entry of that group at the end of the list (newest first)
export function getLastStep<T extends Entry>(entries: T[], group: string | undefined): T[] {
    const step: T[] = []
    for (let i = entries.length - 1; i >= 0; i--) {
        if (step.length && (!group || entries[i].group !== group)) break
        step.push(entries[i])
        if (!group || entries[i].group !== group) break
    }
    return step
}
