// NT Show: "9 items, 12 min" above the content of a playlist, kept free of stores so it can be tested

type SummaryItem = { type?: string } | null | undefined | string

/** headings are not items of the service */
export function countItems(items: SummaryItem[]): number {
    return items.filter((a) => a && typeof a === "object" && a.type !== "section").length
}

/** "4 h 59 min", empty when nothing in the list has a length */
export function formatLength(seconds: number, hourUnit: string, minuteUnit: string): string {
    if (!Number.isFinite(seconds) || seconds <= 0) return ""

    const minutes = Math.max(1, Math.round(seconds / 60))
    const hours = Math.floor(minutes / 60)
    return [hours && `${hours} ${hourUnit}`, minutes % 60 && `${minutes % 60} ${minuteUnit}`].filter(Boolean).join(" ")
}

export const DEFAULT_LISTS_HEIGHT = 0.4

/** the list of playlists as a part of the column, the rest is the content of the open one */
export function limitListsHeight(height: unknown): number {
    if (typeof height !== "number" || !Number.isFinite(height)) return DEFAULT_LISTS_HEIGHT
    return Math.min(0.8, Math.max(0.12, height))
}
