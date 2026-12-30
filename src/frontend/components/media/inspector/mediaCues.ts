// NT Show: starts the actions of the markers of a video or a sound while it is playing

import { get } from "svelte/store"
import type { MediaMarker } from "../../../../types/Show"
import { videoMarkers } from "../../../stores"
import { runActionId } from "../../actions/actions"
import { getPassedMarkers } from "./playback"

const lastTimes = new Map<string, number>()

/** call often while it is playing */
export function checkMarkers(path: string, time: number, startTime = 0) {
    const markers = get(videoMarkers)[path]
    if (!markers?.length) return

    const passed = getPassedMarkers(markers, lastTimes.get(path) ?? null, time, startTime)
    lastTimes.set(path, time)
    passed.forEach(runMarker)
}

/** a new start: a marker at exactly this moment is still to come */
export function resetMarkers(path: string, startTime?: number) {
    if (startTime === undefined) lastTimes.delete(path)
    else lastTimes.set(path, startTime - 0.001)
}

/** the slider was moved to this marker, so its action should start now */
export function jumpedToMarker(path: string, marker: MediaMarker) {
    lastTimes.set(path, marker.time)
    runMarker(marker)
}

function runMarker(marker: MediaMarker) {
    if (marker.action) runActionId(marker.action, "marker")
}
