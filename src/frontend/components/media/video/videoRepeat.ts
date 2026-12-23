// NT Show: the repeat choice of a video file

import { get } from "svelte/store"
import { media, special } from "../../../stores"
import { resolveRepeat } from "./videoRepeatData"

/** @param choice the choice of the place the video is played from (null = none), undefined when it is played from the library */
export function shouldRepeat(path: string, requested: boolean, choice?: boolean | null): boolean {
    return resolveRepeat(choice === undefined ? get(media)[path]?.loop : choice, requested, get(special).backgroundVideoEnd)
}

/** used when the file is played from the library, and copied to the places it is added to from now on */
export function setFileRepeat(paths: string[], repeat: boolean) {
    media.update((a) => {
        paths.forEach((path) => (a[path] = { ...(a[path] || {}), loop: repeat }))
        return a
    })
}

/** the choice of the file, to store with a video that is being added to a song or a playlist */
export function copyFileRepeat(path: string | undefined, type: string | undefined): { repeat?: boolean } {
    const repeat = type === "video" && path ? get(media)[path]?.loop : undefined
    return typeof repeat === "boolean" ? { repeat } : {}
}
