// NT Show: settings of a background (volume, speed, filters...) that stay with the place where it was added.
// No stores here, so it can be tested on its own.
//
// media[path]                 settings of the file in the library, used for places added from now on
// media[path].placedSettings  settings from before the first change, for places that were added without a copy
// (place).settings            copy that was made when the file was added to a slide, playlist, theme or style

import type { MediaSettings, MediaStyle } from "../../../types/Main"

export const mediaSettingKeys = ["filter", "flipped", "flippedY", "blend", "fit", "speed", "volume", "pitch", "fromTime", "toTime", "softLoop", "videoType", "cropping", "playCount", "playTime", "endBehavior", "retrigger", "delay", "duration", "fitPosition", "rotation", "transition", "fadeIn", "fadeOut", "channels"] as const

export function pickSettings(data: MediaStyle | undefined | null): MediaSettings {
    const settings: any = {}
    mediaSettingKeys.forEach((key) => {
        const value = data?.[key]
        if (value !== undefined) settings[key] = typeof value === "object" && value !== null ? JSON.parse(JSON.stringify(value)) : value
    })
    return settings
}

/** library data of a file (tags, codecs, subtitles...), but with these settings */
export function withSettings(data: MediaStyle | undefined, settings: MediaSettings | undefined): MediaStyle {
    if (!settings) return data || {}

    const result: MediaStyle = { ...data }
    mediaSettingKeys.forEach((key) => delete result[key])
    return { ...result, ...settings }
}

/** settings of a place, "own" is the copy that is stored there (if any) */
export function resolveSettings(data: MediaStyle | undefined, own: MediaSettings | undefined): MediaSettings {
    return own || data?.placedSettings || pickSettings(data)
}

/** settings to store in a new place, nothing is needed until the file has been changed once */
export function settingsForNewPlace(data: MediaStyle | undefined): MediaSettings | undefined {
    return data?.placedSettings ? pickSettings(data) : undefined
}

export function isSameSettings(a: MediaSettings | undefined, b: MediaSettings | undefined) {
    return toText(a) === toText(b)
}
function toText(settings: MediaSettings | undefined) {
    return settings ? JSON.stringify(mediaSettingKeys.map((key) => settings[key] ?? null)) : ""
}
