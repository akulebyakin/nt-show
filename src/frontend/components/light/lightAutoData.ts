// NT Show: which light scene fits what is on the screen. The part without any app state (see lightAuto.ts).

import type { SlideAction } from "../../../types/Show"

/** Global groups of a song, and "song" for every part that has no scene of its own */
export const SONG_MOMENTS = ["intro", "verse", "pre_chorus", "chorus", "bridge", "break", "tag", "outro", "song"] as const
export const OTHER_MOMENTS = ["presentation", "video", "empty"] as const
export type LightMoment = (typeof SONG_MOMENTS)[number] | (typeof OTHER_MOMENTS)[number]
export type LightMoments = { [moment in LightMoment]?: string }

const isMoment = (key: string): key is LightMoment => ([...SONG_MOMENTS, ...OTHER_MOMENTS] as string[]).includes(key)

/** Without scenes that have been deleted */
export function readMoments(saved: any, scenes: { id: string }[]): LightMoments {
    const moments: LightMoments = {}
    Object.entries(saved || {}).forEach(([key, id]) => {
        if (isMoment(key) && scenes.some((a) => a.id === id)) moments[key] = id as string
    })
    return moments
}

/** `group`: the global group of the part, only in a song */
export function findScene(moments: LightMoments, moment: LightMoment, group = ""): string {
    if (moment !== "song") return moments[moment] || ""
    return (isMoment(group) && moments[group]) || moments.song || ""
}

const LIGHT_ACTIONS = ["light_scene", "light_blackout"]
const withoutId = (trigger: string) => trigger.split(":")[0]

/** The slide changes the lights itself, also with a macro */
export function hasOwnLight(slideActions: SlideAction[] | undefined, macros: { [id: string]: { triggers?: string[]; actionValues?: any } }, depth = 0): boolean {
    if (!Array.isArray(slideActions) || depth > 3) return false

    return slideActions.some((action) =>
        action?.triggers?.some((trigger) => {
            if (LIGHT_ACTIONS.includes(withoutId(trigger))) return true
            if (withoutId(trigger) !== "run_action") return false
            const macro = macros[action.actionValues?.[trigger]?.id]
            return !!macro && hasOwnLight([macro as SlideAction], macros, depth + 1)
        })
    )
}
