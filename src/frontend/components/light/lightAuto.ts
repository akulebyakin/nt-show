// NT Show: the lights follow the song. When another part (or a presentation, a video, an empty screen) goes on the screen,
// its scene is started in Lightkey. A light action of the slide itself is stronger, and the operator can take over at any moment.

import { get, writable } from "svelte/store"
import type { OutData } from "../../../types/Output"
import { actions, categories, outputDisplay, outputs, shows, showsCache, special } from "../../stores"
import { findPart, getParts } from "../../utils/songPlan"
import { _show } from "../helpers/shows"
import { activeScenes, runScene } from "./light"
import { findScene, hasOwnLight, type LightMoment } from "./lightAutoData"
import { getLightSettings } from "./lightData"

/** slides do not change the lights, only the buttons do. Not saved: the next service starts automatically. */
export const manualLight = writable(false)

/** actions that a slide has started */
export const isLightIgnored = (source = "") => source === "slide" && get(manualLight)

export function startLightAuto() {
    ;[outputs, outputDisplay].forEach((store: any) => store.subscribe(schedule))
}

// one click changes the outputs many times
let isScheduled = false
function schedule() {
    if (isScheduled) return
    isScheduled = true
    queueMicrotask(() => {
        isScheduled = false
        update()
    })
}

type Place = { key: string; moment: LightMoment; group?: string; ownLight?: boolean }

let lastKey = ""
function update() {
    if (!get(outputDisplay)) {
        lastKey = ""
        return
    }

    const place = getPlace(Object.values(get(outputs)).find((a) => a.enabled && a.active !== false && !a.stageOutput)?.out)
    if (!place || place.key === lastKey) return
    // the operator can choose another scene until the next part
    lastKey = place.key
    if (get(manualLight) || place.ownLight) return

    const settings = getLightSettings(get(special).lightkey)
    const sceneId = settings.host ? findScene(settings.moments, place.moment, place.group) : ""
    if (sceneId && !get(activeScenes).includes(sceneId)) runScene(sceneId)
}

/** null: nothing that has a light of its own, for example a background picture */
function getPlace(out: Partial<OutData> | undefined): Place | null {
    const slide = out?.slide
    const background: any = out?.background

    if (!slide) {
        if (!background) return { key: "empty", moment: "empty" }
        return background.isStandalone !== false && background.type !== "image" ? { key: `video_${background.path || background.id}`, moment: "video" } : null
    }

    const show = (slide.type || "show") === "show" ? get(showsCache)[slide.id] : null
    // the Bible is not saved as a show
    if (!show || get(categories)[get(shows)[slide.id]?.category || ""]?.icon === "presentation") {
        const ownLight = !!show && hasOwnLight(getRef(slide)[slide.index ?? 0]?.data?.actions?.slideActions, get(actions))
        return { key: `presentation_${slide.id}`, moment: "presentation", ownLight }
    }

    const ref = getRef(slide)
    const index = slide.index ?? 0
    const parts = getParts(ref, show.slides || {})
    const position = findPart(parts, index)
    return { key: `song_${slide.id}_${slide.layout}_${position}`, moment: "song", group: parts[position]?.group, ownLight: hasOwnLight(ref[index]?.data?.actions?.slideActions, get(actions)) }
}

const getRef = (slide: { id: string; layout?: string }) =>
    _show(slide.id)
        .layouts([slide.layout || get(showsCache)[slide.id]?.settings?.activeLayout])
        .ref()[0] || []
