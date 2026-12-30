// NT Show: tells Church Planning what is on the screen, so that Stage Mode of the musicians follows.
// The main process sends it (src/electron/contentProviders/churchPlanning/live.ts).

import { get, writable } from "svelte/store"
import type { ChurchPlanningLive, ChurchPlanningLiveStatus } from "../../types/ChurchPlanning"
import { Main } from "../../types/IPC/Main"
import type { OutData } from "../../types/Output"
import { getFileName, removeExtension } from "../components/helpers/media"
import { _show } from "../components/helpers/shows"
import { stageOutputs } from "../components/output/mainLock"
import { sendMain } from "../IPC/main"
import { activeProject, activeShow, contentProviderData, outputDisplay, projects, providerConnections, shows, showsCache } from "../stores"
import { findServiceItem, getOtherCue, getServiceId, getSlideLines, getSongCue } from "./churchPlanningCue"
import { getParts } from "./songPlan"

export const churchPlanningLiveStatus = writable<ChurchPlanningLiveStatus>("off")

// the playlist of the last song, so another playlist can be opened during the service
let live: { projectId: string; index: number } | null = null
let sent: string | null = ""

export function startChurchPlanningLive() {
    const stores = [stageOutputs, outputDisplay, projects, activeProject, activeShow, showsCache, contentProviderData, providerConnections]
    stores.forEach((store) => store.subscribe(schedule))
    // signed in again: the last message might have been refused
    providerConnections.subscribe(() => (sent = null))
}

// one click changes many stores
let isScheduled = false
function schedule() {
    if (isScheduled) return
    isScheduled = true
    queueMicrotask(() => {
        isScheduled = false
        update()
    })
}

function update() {
    const isOn = get(outputDisplay) && !!get(providerConnections).churchplanning && get(contentProviderData).churchplanning?.live !== false
    const cue = isOn ? getLive() : null
    if (!cue) live = null

    const content = cue ? JSON.stringify(cue) : ""
    if (content === sent) return
    sent = content
    sendMain(Main.CHURCH_PLANNING_LIVE, cue)
}

/** null until the first song of a service is on the screen */
function getLive(): ChurchPlanningLive | null {
    // the stage has its own slide while the main screen is locked
    const out = Object.values(get(stageOutputs)).find((a) => a.enabled && a.active !== false && !a.stageOutput)?.out
    const slide = out?.slide
    const showId = slide && (slide.type || "show") === "show" ? slide.id : ""

    const song = showId ? findSong(showId) : null
    if (song) live = song
    if (!live) return null

    const serviceId = getServiceId(live.projectId)!
    const item = song && get(projects)[song.projectId].shows[song.index]
    if (!item || !get(showsCache)[showId]) return { serviceId, cue: getOtherCue(getName(out)) }

    const ref =
        _show(showId)
            .layouts([slide!.layout || get(showsCache)[showId].settings.activeLayout])
            .ref()[0] || []
    const slides = get(showsCache)[showId].slides || {}
    const index = slide!.index ?? 0
    return { serviceId, cue: getSongCue(item, getName(out), getParts(ref, slides), index, getSlideLines(slides[ref[index]?.id]?.items)) }
}

function findSong(showId: string) {
    const openProject = get(activeProject) || ""
    for (const projectId of new Set([openProject, live?.projectId || ""])) {
        const items = get(projects)[projectId]?.shows
        if (!items || getServiceId(projectId) === null) continue

        const openIndex = projectId === openProject ? (get(activeShow)?.index ?? -1) : -1
        const index = findServiceItem(items, showId, openIndex, projectId === live?.projectId ? live.index : 0)
        if (index > -1) return { projectId, index }
    }
    return null
}

function getName(out: OutData | undefined): string {
    const slide = out?.slide
    if (slide) return get(shows)[slide.id]?.name || slide.name || ""
    const file = out?.background?.name || out?.background?.path || ""
    return file ? removeExtension(getFileName(file)) : ""
}
