// NT Show: what the buttons in the header of a presentation show and change (all slides of its open arrangement).
// Kept free of components, tested in headerTools.test.ts

import { writable } from "svelte/store"
import type { SlideData } from "../../../types/Show"

type SlideRef = { data?: Partial<SlideData> | null }

/** the strip with the parts of the song under the header */
export const arrangementOpen = writable(false)

/** seconds is the time of every slide, 0 when the slides have different times */
export function getSlideshow(ref: SlideRef[]): { isOn: boolean; seconds: number } {
    const times = ref.filter((slide) => !slide?.data?.disabled).map((slide) => Number(slide?.data?.nextTimer || 0))
    const isOn = times.some((time) => time > 0)
    return { isOn, seconds: isOn && times.every((time) => time === times[0]) ? times[0] : 0 }
}

/**
 * The screens that the slides go to, a slide without its own choice goes to all of them.
 * "screens" are the ones that every slide goes to, "mixed" means that the slides have different choices.
 * A saved screen can be an id or a name from another computer, so "isBound" compares them.
 */
export function getDestination(ref: SlideRef[], outputIds: string[], isBound: (bindings: string[], outputId: string) => boolean): { screens: string[]; isAll: boolean; mixed: boolean } {
    const choices = ref.map((slide) => {
        const bindings = slide?.data?.bindings || []
        const screens = bindings.length ? outputIds.filter((id) => isBound(bindings, id)) : outputIds
        // none of the chosen screens is on this computer: the slides go to all of them
        return screens.length ? screens : outputIds
    })

    return {
        screens: outputIds.filter((id) => choices.every((screens) => screens.includes(id))),
        isAll: choices.every((screens) => screens.length === outputIds.length),
        mixed: choices.some((screens) => screens.join() !== choices[0].join())
    }
}

/** the new choice for all slides, undefined is all screens (also when the last screen is turned off) */
export function toggleScreen(current: { screens: string[]; isAll: boolean }, outputId: string, outputIds: string[]): string[] | undefined {
    // from "all screens" the first click chooses only this one
    const isOn = current.screens.includes(outputId)
    const screens = current.isAll ? [outputId] : outputIds.filter((id) => (id === outputId ? !isOn : current.screens.includes(id)))
    return screens.length && screens.length < outputIds.length ? screens : undefined
}
