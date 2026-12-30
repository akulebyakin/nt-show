// NT Show: the transitions of a whole presentation (all slides of its open arrangement).
// A slide's own transition is stronger than the common one, so the transition window has to show and change both.

import type { SlideData, Transition, TransitionType } from "../../types/Show"

export type TransitionKey = "transition" | "mediaTransition"

export const DEFAULT_TRANSITIONS: { text: Transition; media: Transition } = {
    text: { type: "fade", duration: 500, easing: "sine", custom: {} },
    media: { type: "fade", duration: 800, easing: "sine", custom: {} }
}

type SlideRef = { data?: Partial<SlideData> | null }

/** own transitions of the slides, slides without one are left out */
function getOwnTransitions(ref: SlideRef[], key: TransitionKey): Transition[] {
    return ref.map((slide) => slide?.data?.[key]).filter((transition): transition is Transition => !!transition?.type)
}

/** "first" is what to show as the choice of the presentation, "mixed" means that its slides have different transitions */
export function getShowTransition(ref: SlideRef[], key: TransitionKey): { first: Transition | null; mixed: boolean } {
    const own = getOwnTransitions(ref, key)
    if (!own.length) return { first: null, mixed: false }

    const first = JSON.stringify(own[0])
    return { first: own[0], mixed: own.length < ref.length || own.some((transition) => JSON.stringify(transition) !== first) }
}

export function hasOwnTransitions(ref: SlideRef[]): boolean {
    return !!getOwnTransitions(ref, "transition").length || !!getOwnTransitions(ref, "mediaTransition").length
}

/**
 * Imported slides with no transition are stored as "none" with a duration of 0.
 * Changing only the type would keep the 0, and the chosen transition would never be seen.
 */
export function changeTransitionType<T extends { type?: TransitionType; duration?: number }>(data: T, type: TransitionType, defaultDuration: number): T {
    const duration = type !== "none" && !data.duration ? defaultDuration : data.duration
    return { ...data, type, duration }
}
