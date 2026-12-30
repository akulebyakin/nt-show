// NT Show: rules of the media inspector (repeats, end, markers, channels). No stores here, so it can be tested.

import type { MediaChannel, MediaEndBehavior, MediaSettings, MediaStyle } from "../../../../types/Main"
import type { MediaMarker } from "../../../../types/Show"

// REPEAT

type RepeatLimits = Pick<MediaSettings, "playCount" | "playTime">

export function hasRepeatLimit(options: RepeatLimits | undefined | null): boolean {
    return !!options && (Number(options.playCount) > 0 || Number(options.playTime) > 0)
}

/** @param played how many times it has already been played to the end */
export function canRepeat(options: RepeatLimits | undefined | null, played: number): boolean {
    const count = Number(options?.playCount) || 0
    return !count || played + 1 < count
}

/** seconds until it stops for good, Infinity when it repeats without a limit */
export function getRemainingTime(options: RepeatLimits & { loop?: boolean }, data: { time: number; end: number; speed: number; played: number; playedTime: number }): number {
    const untilEnd = options.loop && canRepeat(options, data.played) ? Infinity : Math.max(0, data.end - data.time) / (data.speed || 1)
    const untilLimit = options.loop && Number(options.playTime) > 0 ? Math.max(0, Number(options.playTime) - data.playedTime) : Infinity
    return Math.min(untilEnd, untilLimit)
}

// END

export const END_BEHAVIORS: MediaEndBehavior[] = ["hold", "black", "clear", "fade_black", "fade_clear"]

export function getEndBehavior(value: unknown): MediaEndBehavior | "" {
    return END_BEHAVIORS.includes(value as MediaEndBehavior) ? (value as MediaEndBehavior) : ""
}

// MARKERS

/** a longer step means that somebody moved the slider, the markers in between are skipped */
const MAX_STEP = 1.5

/** markers that were passed since the last check */
export function getPassedMarkers(markers: MediaMarker[] | undefined, previous: number | null, now: number, start = 0): MediaMarker[] {
    if (!markers?.length) return []

    // just started, or repeated from the start
    const isRestart = previous === null || now < previous
    if (isRestart && now - start > MAX_STEP) return []
    if (!isRestart && now - previous > MAX_STEP) return []

    return markers.filter((a) => a.time <= now && (isRestart ? a.time >= start : a.time > previous))
}

/** the last marker that was passed, and the next one */
export function getMarkersAround(markers: MediaMarker[] | undefined, now: number): { current: MediaMarker | null; next: MediaMarker | null } {
    const sorted = sortMarkers(markers || [])
    return { current: sorted.filter((a) => a.time <= now).pop() || null, next: sorted.find((a) => a.time > now) || null }
}

export function sortMarkers(markers: MediaMarker[]): MediaMarker[] {
    return [...markers].sort((a, b) => a.time - b.time)
}

// CHANNELS

export const MAX_CHANNELS = 8

/** volume and output of each channel of the file, null when nothing is changed */
export function getChannelMap(channels: MediaChannel[] | undefined | null, count: number): { gain: number; to: number }[] | null {
    if (!channels?.some((a) => a && (a.muted || a.solo || (a.volume ?? 1) !== 1 || a.to !== undefined))) return null

    const hasSolo = channels.some((a) => a?.solo)
    return Array.from({ length: count }, (_, i) => {
        const channel = channels[i] || {}
        const isSilent = channel.muted || (hasSolo && !channel.solo)
        return { gain: isSilent ? 0 : Math.max(0, channel.volume ?? 1), to: Math.min(MAX_CHANNELS - 1, Math.max(0, channel.to ?? i)) }
    })
}

// PLACE ON THE SCREEN

type Placed = Pick<MediaStyle, "fit" | "fitOptions" | "fitPosition" | "rotation" | "cropping" | "flipped" | "flippedY">

export const POSITIONS = ["0% 0%", "50% 0%", "100% 0%", "0% 50%", "", "100% 50%", "0% 100%", "50% 100%", "100% 100%"]

/** the position is chosen on the screen, but the browser turns and mirrors it together with the file */
export function getObjectPosition(style: Placed): string {
    if (style.fitPosition) {
        const [left, top] = style.fitPosition.split(" ").map((a) => parseFloat(a))
        const rotation = getRotation(style)
        let [x, y] = [left, top]
        if (rotation === 90) [x, y] = [top, 100 - left]
        else if (rotation === 180) [x, y] = [100 - left, 100 - top]
        else if (rotation === 270) [x, y] = [100 - top, left]
        return `${style.flipped ? 100 - x : x}% ${style.flippedY ? 100 - y : y}%`
    }
    return style.fit === "cover" ? style.fitOptions?.fitPosition || "center" : "center"
}

export function getRotation(style: Placed): number {
    const rotation = Number(style.rotation) || 0
    return (((Math.round(rotation / 90) * 90) % 360) + 360) % 360
}

export function hasCropping(style: Placed): boolean {
    const cropping = style.cropping
    return !!(cropping?.top || cropping?.right || cropping?.bottom || cropping?.left)
}

/** @param cropWithCss the browser cuts the edges (videos), pictures are cut before they are shown */
export function getPlacementCss(style: Placed, cropWithCss = false): string {
    const rotation = getRotation(style)
    const isSideways = rotation === 90 || rotation === 270
    const flip = `scale(${style.flipped ? "-1" : "1"}, ${style.flippedY ? "-1" : "1"})`

    let css = `object-fit: ${style.fit === "blur" ? "contain" : style.fit || "contain"};object-position: ${getObjectPosition(style)};`

    // the sides are swapped, the parent has to be a size container
    if (isSideways) css += `position: absolute;top: 50%;left: 50%;width: 100cqh;height: 100cqw;max-width: none;max-height: none;transform: translate(-50%, -50%) rotate(${rotation}deg) ${flip};`
    else css += `width: 100%;height: 100%;transform: ${rotation ? `rotate(${rotation}deg) ` : ""}${flip};`

    if (cropWithCss && hasCropping(style)) {
        const cropping = style.cropping!
        css += `object-view-box: inset(${[cropping.top, cropping.right, cropping.bottom, cropping.left].map((a) => `${Number(a) || 0}px`).join(" ")});`
    }

    return css
}
