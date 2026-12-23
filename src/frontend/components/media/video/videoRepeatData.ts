// NT Show: whether a video repeats and what happens at its end (no stores here, so it can be tested)

/** what a background video does when it reaches its end */
export type BackgroundVideoEnd = "freeze" | "clear" | "repeat"

export const DEFAULT_BACKGROUND_END: BackgroundVideoEnd = "freeze"

export function getBackgroundEnd(setting: unknown): BackgroundVideoEnd {
    return setting === "clear" || setting === "repeat" || setting === "freeze" ? setting : DEFAULT_BACKGROUND_END
}

/**
 * @param choice the choice made with a repeat button, wins over everything
 * @param requested the caller plays the video as a (repeating) background
 */
export function resolveRepeat(choice: boolean | null | undefined, requested: boolean, setting: unknown): boolean {
    if (typeof choice === "boolean") return choice
    return requested && getBackgroundEnd(setting) === "repeat"
}

/**
 * The choice of a video that is already in a song or in a playlist, null when there is none.
 * The choice of the file itself is not used: it is only for the places the file is added to later.
 */
export function getPlacedRepeat(item: { repeat?: boolean; loop?: boolean; type?: string } | null | undefined, isProjectItem = false): boolean | null {
    if (typeof item?.repeat === "boolean") return item.repeat
    // a playlist item only has a loop value when somebody pressed the button (older versions)
    if (isProjectItem && typeof item?.loop === "boolean") return item.loop
    return null
}
