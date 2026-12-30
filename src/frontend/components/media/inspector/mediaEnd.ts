// NT Show: what happens on the screen when a background has ended, see END_BEHAVIORS in playback.ts

import { get } from "svelte/store"
import type { MediaEndBehavior } from "../../../../types/Main"
import type { OutBackground } from "../../../../types/Show"
import { outputs } from "../../../stores"
import { clearBackground } from "../../output/clear"

/** the outputs need a moment to get "cut" before the background is gone */
const CUT_DELAY = 80

function isShown(path: string, outputId: string) {
    const background = get(outputs)[outputId]?.out?.background
    return !!background && (background.path || background.id) === path
}

function changeBackground(path: string, outputIds: string[], data: Partial<OutBackground>) {
    const ids = outputIds.filter((id) => isShown(path, id))
    if (!ids.length) return

    outputs.update((a) => {
        ids.forEach((id) => (a[id].out!.background = { ...a[id].out!.background, ...data }))
        return a
    })
}

export function endBackground(path: string, outputIds: string[], behavior: MediaEndBehavior) {
    if (behavior === "hold") return

    if (behavior === "black" || behavior === "fade_black") {
        changeBackground(path, outputIds, { ended: behavior })
        return
    }

    const clear = () => outputIds.filter((id) => isShown(path, id)).forEach((id) => clearBackground(id))
    if (behavior === "fade_clear") return clear()

    changeBackground(path, outputIds, { cut: true })
    setTimeout(clear, CUT_DELAY)
}

/** it is played again: remove the black picture */
export function clearEnded(path: string) {
    const ids = Object.keys(get(outputs)).filter((id) => isShown(path, id) && get(outputs)[id].out!.background!.ended)
    if (ids.length) changeBackground(path, ids, { ended: undefined })
}

// PICTURES

let pictureTimer: NodeJS.Timeout | null = null

/** a picture with its own duration ends by itself, a new background stops the timer */
export function startPictureTimer(path: string, outputIds: string[], seconds: number | undefined, behavior: MediaEndBehavior | "" | undefined) {
    if (pictureTimer) clearTimeout(pictureTimer)
    pictureTimer = null
    if (!seconds || seconds <= 0) return

    pictureTimer = setTimeout(() => {
        pictureTimer = null
        endBackground(path, outputIds, behavior || "fade_clear")
    }, seconds * 1000)
}
