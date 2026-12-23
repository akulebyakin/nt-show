// NT Show: MIDI cues of a multitrack player, the part without any app state (see midiCues.ts)

export type MidiCuesSettings = {
    enabled: boolean
    input: string // empty = any device
    channel: number // 0 = any channel
    itemNote: number
    slideNote: number
    countSections: boolean
}

// The common layout for presentation software when the first command is on note 0:
// 17 = playlist, 18 = playlist item, 19 = slide. The velocity is the number, counted from 1.
export const defaultMidiCues: MidiCuesSettings = { enabled: false, input: "", channel: 0, itemNote: 18, slideNote: 19, countSections: false }

export type MidiCueMessage = { channel: number; note: number; value: number }
export type MidiCueType = "item" | "slide" | "other"

export function getCueType(message: MidiCueMessage, settings: MidiCuesSettings): MidiCueType {
    if (settings.channel && message.channel !== settings.channel) return "other"
    if (message.note === settings.itemNote) return "item"
    if (message.note === settings.slideNote) return "slide"
    return "other"
}

/** Use a note for a type of cue. If the other type had this note, they swap. */
export function assignNote(settings: MidiCuesSettings, type: "item" | "slide", note: number): MidiCuesSettings {
    const key = type === "item" ? "itemNote" : "slideNote"
    const otherKey = type === "item" ? "slideNote" : "itemNote"
    const newSettings = { ...settings, [key]: note }
    if (settings[otherKey] === note) newSettings[otherKey] = settings[key]
    return newSettings
}

type PlaylistItem = { id: string; type?: string }

/** The playlist items as the player counts them, with their real index in the playlist */
export function getNumberedItems<T extends PlaylistItem>(items: T[], countSections: boolean): { item: T; index: number }[] {
    return items.map((item, index) => ({ item, index })).filter(({ item }) => countSections || item.type !== "section")
}

export type SelectedItem = {
    projectId: string
    index: number
    id: string
    liveId: string // what was on the screen when the item was selected
}

/**
 * Find the playlist item that a slide number belongs to: the one selected by the last cue.
 * If the operator has put another item of the playlist on the screen since then, that one is used.
 * Returns the index in the playlist, or -1.
 */
export function findCueItem(items: PlaylistItem[], selected: SelectedItem | null, liveId: string, activeIndex: number): number {
    const find = (id: string) => (items[activeIndex]?.id === id ? activeIndex : items.findIndex((a) => a.id === id))

    const liveIndex = liveId ? find(liveId) : -1

    if (selected) {
        // the playlist might have been reordered
        const selectedIndex = items[selected.index]?.id === selected.id ? selected.index : items.findIndex((a) => a.id === selected.id)
        const isOverridden = liveIndex > -1 && liveId !== selected.id && liveId !== selected.liveId
        if (selectedIndex > -1 && !isOverridden) return selectedIndex
    }

    if (liveIndex > -1) return liveIndex
    return items[activeIndex] ? activeIndex : -1
}
