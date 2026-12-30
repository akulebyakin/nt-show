// NT Show: a multitrack player (Playback, Ableton Live...) switches songs and slides with MIDI cues.
// One note selects an item of the open playlist, another one shows a slide of that item,
// and the velocity of the note is the number of the item or the slide.

import { get, writable } from "svelte/store"
import { Main } from "../../../types/IPC/Main"
import type { ProjectShowRef } from "../../../types/Projects"
import type { OutSlide } from "../../../types/Show"
import { sendMain } from "../../IPC/main"
import { activePage, activeProject, activeShow, categories, outLocked, projects, shows, showsCache, special } from "../../stores"
import { getItemNumber, getServiceId } from "../../utils/churchPlanningCue"
import { getParts } from "../../utils/songPlan"
import { translateText } from "../../utils/language"
import { getFileName, removeExtension } from "../helpers/media"
import { getFirstActiveOutput } from "../helpers/output"
import { loadShows } from "../helpers/setShow"
import { playPdf, selectProjectShow } from "../helpers/showActions"
import { _show } from "../helpers/shows"
import { playProjectItem, selectSlideByIndex } from "./apiHelper"
import { findCueItem, getCueType, getNumberedItems, getPlayedSlide, readMidiCues, type MidiCount, type MidiCueMessage, type MidiCuesSettings, type MidiCueType, type PlayedSlide, type SelectedItem } from "./midiCueData"

// SETTINGS (of this computer only)

export function getMidiCuesSettings(updater = get(special)): MidiCuesSettings {
    return readMidiCues(updater.midiCues)
}

export function updateMidiCues(values: Partial<MidiCuesSettings>) {
    special.update((a) => ({ ...a, midiCues: { ...getMidiCuesSettings(a), ...values } }))
}

let sentConfig = ""
export function startMidiCues() {
    special.subscribe((a) => {
        const { enabled, input } = getMidiCuesSettings(a)
        const config = JSON.stringify({ enabled, input })
        // nothing to start or stop
        if (config === sentConfig || (!enabled && !sentConfig)) return

        sentConfig = config
        if (!enabled) {
            selected = null
            manualMode.set(false)
        }
        sendMain(Main.SET_MIDI_CUES, { enabled, input })
    })
}

// STATUS

export const midiCuesStatus = writable<{ devices: string[]; connected: string[] }>({ devices: [], connected: [] })

export type MidiCueLog = MidiCueMessage & { id: number; type: MidiCueType; result: string; failed: boolean }
export const midiCuesLog = writable<MidiCueLog[]>([])

const LOG_LENGTH = 6
let logId = 0
function addToLog(message: MidiCueMessage, type: MidiCueType, { result, failed = false }: CueResult) {
    midiCuesLog.update((a) => [{ ...message, id: ++logId, type, result, failed }, ...a].slice(0, LOG_LENGTH))
}

// MANUAL MODE

// the operator goes through the slides, the player keeps playing. Not saved: the next service starts with the player.
export const manualMode = writable(false)
export function setManualMode(isOn: boolean) {
    manualMode.set(isOn)
    lastPlayed = null
}

// CUES

type CueResult = { result: string; failed?: boolean }

let selected: SelectedItem | null = null
let lastPlayed: PlayedSlide | null = null

// the slide often comes right after the item, while the song is still loading
let queue: Promise<void> = Promise.resolve()
export function receivedMidiCue(message: MidiCueMessage) {
    queue = queue.then(() => runCue(message)).catch((err) => console.error("MIDI cue:", err))
}

async function runCue(message: MidiCueMessage) {
    const settings = getMidiCuesSettings()
    if (!settings.enabled) return

    const type = getCueType(message, settings)
    if (type === "item") addToLog(message, type, await selectItem(message.value, settings))
    else if (type === "slide" && get(manualMode)) addToLog(message, type, fail("manual"))
    else if (type === "slide") addToLog(message, type, await showSlide(message.value))
    else addToLog(message, type, { result: "" })
}

const fail = (key: string, value = ""): CueResult => ({ result: translateText(`midi_cues.${key}`, null, [value]), failed: true })

async function selectItem(number: number, settings: MidiCuesSettings): Promise<CueResult> {
    const projectId = get(activeProject) || ""
    const items = get(projects)[projectId]?.shows
    if (!items) return fail("no_playlist")

    const found = getItemNumbers(projectId, settings.count)[number - 1]
    if (!found) return fail("no_item", number.toString())

    const { item, index } = found
    if (isShow(item)) await loadShows([item.id])
    selected = { projectId, index, id: item.id, liveId: getLiveId() }

    // open it, but don't interrupt someone who is editing
    if (get(activePage) === "show" && !get(manualMode)) selectProjectShow(index)

    return { result: getItemName(item) }
}

async function showSlide(number: number): Promise<CueResult> {
    // stay in the playlist of the selected item, even if another one has been opened
    if (selected && !get(projects)[selected.projectId]) selected = null
    const projectId = selected?.projectId || get(activeProject) || ""
    const items = get(projects)[projectId]?.shows || []
    const activeIndex = projectId === get(activeProject) ? (get(activeShow)?.index ?? -1) : -1

    const item = items[findCueItem(items, selected, getLiveId(), activeIndex)]
    if (!item) return fail("no_selected")

    const done = { result: `${getItemName(item)}, ${number}` }

    if (isShow(item)) {
        await loadShows([item.id])
        const layoutId = getItemLayout(item)
        const ref = _show(item.id).layouts([layoutId]).ref()[0] || []

        // the operator has chosen another slide since the last cue
        const shown = getFirstActiveOutput()?.out?.slide
        if (shown?.id !== item.id || shown.index !== lastPlayed?.index) lastPlayed = null
        const parts = getParts(ref, get(showsCache)[item.id]?.slides || {}).map((a) => ({ ...a, id: ref[a.start].id }))
        const played = getPlayedSlide(parts, number, `${item.id}_${layoutId}`, lastPlayed, Date.now())

        const slide = ref[played.index]
        if (!slide) return fail("no_slide", `${getItemName(item)}, ${number}`)
        if (slide.data?.disabled) return fail("slide_disabled", `${getItemName(item)}, ${number}`)

        // what happens when the output is locked is decided there
        await selectSlideByIndex({ showId: item.id, layoutId, index: played.index })
        lastPlayed = played
        return { result: `${getItemName(item)}, ${played.index + 1}` }
    }

    if (get(outLocked)) return fail("locked")

    if (item.type === "pdf") {
        await playPdf({ type: "pdf", id: item.id, name: item.name } as OutSlide, false, false, number - 1)
        // nothing happens if there is no such page
        const page = getFirstActiveOutput()?.out?.slide?.page
        return page === number - 1 ? done : fail("no_slide", `${getItemName(item)}, ${number}`)
    }

    if (!MEDIA_TYPES.includes(item.type || "")) return fail("no_slides", getItemName(item))

    // any number shows the file, but don't restart it
    const background = getFirstActiveOutput()?.out?.background
    if ((background?.path || background?.id) !== item.id) await playProjectItem(item)
    return { result: getItemName(item) }
}

// HELPERS

/** The items of a playlist that have a number for the player */
export function getItemNumbers(projectId: string, count: MidiCount, _updater?: any) {
    // Church Planning counts only its own songs, not what was added here (docs/CHURCH_PLANNING_SYNC.md)
    const isService = getServiceId(projectId) !== null
    const isSong = (item: ProjectShowRef) => {
        if (isService) return !!getItemNumber(item) && (isShow(item) || item.type === "show_placeholder")
        return isShow(item) && get(categories)[get(shows)[item.id]?.category || ""]?.icon !== "presentation"
    }
    return getNumberedItems(get(projects)[projectId]?.shows || [], count, isSong)
}

const MEDIA_TYPES = ["image", "video", "player"]

const isShow = (item: ProjectShowRef) => (item.type || "show") === "show"

export function getItemName(item: ProjectShowRef): string {
    if (isShow(item)) return get(shows)[item.id]?.name || item.name || ""
    return item.name || removeExtension(getFileName(item.id))
}

// the arrangement chosen in the playlist (same as swichProjectItem)
function getItemLayout(item: ProjectShowRef): string {
    const show = get(showsCache)[item.id]
    if (!item.layout) return show?.settings?.activeLayout || ""
    return show?.layouts?.[item.layout] ? item.layout : Object.keys(show?.layouts || {})[0] || ""
}

function getLiveId(): string {
    const out = getFirstActiveOutput()?.out
    return out?.slide?.id || out?.background?.path || out?.background?.id || ""
}
