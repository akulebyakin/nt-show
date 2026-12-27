// NT Show: fills the empty edges around a picture or video with a blurred copy of it ("blur" media fit)

import type { MediaStyle } from "../../../types/Main"

/** blur radius in pixels on a 1920 pixels wide screen, so every preview looks like the output */
export const DEFAULT_BLUR_AMOUNT = 40
export const DEFAULT_BLUR_OPACITY = 1

const REFERENCE_WIDTH = 1920
/** a smaller difference in proportions leaves no visible bars */
const ASPECT_TOLERANCE = 0.01

type Size = { width: number; height: number }

export function hasBars(media: Size, screen: Size) {
    if (!media.width || !media.height || !screen.width || !screen.height) return false
    return Math.abs(media.width / media.height - screen.width / screen.height) > ASPECT_TOLERANCE
}

/** the part of the media that covers the whole screen, centered */
export function getCoverCrop(media: Size, screen: Size) {
    const scale = Math.max(screen.width / media.width, screen.height / media.height)
    const width = screen.width / scale
    const height = screen.height / scale
    return { x: (media.width - width) / 2, y: (media.height - height) / 2, width, height }
}

/** details lost by the blur are never drawn: the stronger the blur, the smaller the copy */
export function getCopySize(screen: Size, blurAmount: number): Size {
    const longSide = Math.min(960, Math.max(160, Math.round(6400 / Math.max(1, blurAmount))))
    const scale = longSide / Math.max(screen.width, screen.height)
    return { width: Math.max(1, Math.round(screen.width * scale)), height: Math.max(1, Math.round(screen.height * scale)) }
}

export function getBlurFillStyle(mediaStyle: MediaStyle) {
    const amount = mediaStyle.fitOptions?.blurAmount ?? DEFAULT_BLUR_AMOUNT
    const opacity = mediaStyle.fitOptions?.blurOpacity || DEFAULT_BLUR_OPACITY
    const blur = Number(((amount / REFERENCE_WIDTH) * 100).toFixed(3))
    // a blur fades out at its edges, so they are kept outside of the screen
    const overscan = blur * 2.5

    return `inset: -${overscan}cqw;width: calc(100% + ${overscan * 2}cqw);height: calc(100% + ${overscan * 2}cqw);filter: ${mediaStyle.filter || ""} blur(${blur}cqw) opacity(${opacity});transform: scale(${mediaStyle.flipped ? "-1" : "1"}, ${mediaStyle.flippedY ? "-1" : "1"});`
}
