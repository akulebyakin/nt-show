// The mascot changes the slide in the operator's preview by hand: she pulls the new slide over the old one.
// This is only drawn in the preview. The real outputs change right away and know nothing about it.

import { get, writable } from "svelte/store"
import type { OutSlide } from "../../../types/Show"
import { outputs, special } from "../../stores"

export interface SlideDrag {
    id: number
    // the preview in the window
    left: number
    width: number
    bottom: number
    // false when it was interrupted
    completed: boolean
}

/** Set while a slide is dragged. */
export const slideDrag = writable<SlideDrag | null>(null)

export const DRAG_DURATION = 900
// when slides change faster than this she does not touch them
const QUIET_TIME = 1200

// she pulls three times: the offset is how much of the way is left
const PULLS = [
    { offset: 0, left: 1 },
    { offset: 0.28, left: 0.64 },
    { offset: 0.38, left: 0.64 },
    { offset: 0.64, left: 0.3 },
    { offset: 0.74, left: 0.3 },
    { offset: 1, left: 0 }
]

export function dragKeyframes(getTransform: (left: number) => string): Keyframe[] {
    return PULLS.map(({ offset, left }) => ({ offset, transform: getTransform(left), easing: "ease-in-out" }))
}

/** Changes when another slide (or other lines of it) is shown, but not when its content is edited. */
export function getSlideKey(slide: OutSlide | null | undefined): string {
    if (!slide) return ""
    const temp = slide.id === "temp" ? slide.tempItems : null
    return JSON.stringify([slide.id, slide.layout, slide.index, slide.line, slide.page, temp])
}

/** For the element around the preview of an output, the preview has to be its first child. */
export function dragSlides(container: HTMLElement, options: { outputId: string; enabled: boolean }) {
    let { outputId, enabled } = options
    let slideKey: string | null = null
    let lastChange = -Infinity
    let stopDrag: ((completed: boolean) => void) | null = null

    // this runs before Svelte updates the page, so the old slide is still in the preview
    const unsubscribe = outputs.subscribe((a) => {
        const slide = a[outputId]?.out?.slide
        const newKey = getSlideKey(slide)
        if (newKey === slideKey) return
        const isFirst = slideKey === null
        slideKey = newKey
        if (isFirst || slide?.silentIndexUpdate) return

        const now = performance.now()
        const isQuiet = now - lastChange > QUIET_TIME
        lastChange = now

        stopDrag?.(false)
        if (newKey && isQuiet && enabled && get(special).cursorThief && !get(slideDrag)) startDrag()
    })

    function startDrag() {
        const preview = container.firstElementChild as HTMLElement | null
        const box = preview?.getBoundingClientRect()
        if (!preview || !box?.width || !box.height) return

        const oldSlide = copyPicture(preview)
        Object.assign(oldSlide.style, { position: "absolute", inset: "0", pointerEvents: "none" })
        container.insertBefore(oldSlide, preview)

        // above the old slide
        preview.style.position = "relative"
        // the edge she holds, two black slides would look like one without it
        preview.style.boxShadow = "-1px 0 0 rgb(255 255 255 / 0.5), -8px 0 12px rgb(0 0 0 / 0.6)"
        const animation = preview.animate(
            dragKeyframes((left) => `translateX(${left * 100}%)`),
            { duration: DRAG_DURATION, fill: "both" }
        )

        const drag: SlideDrag = { id: performance.now(), left: box.left, width: box.width, bottom: box.bottom, completed: false }
        stopDrag = (completed) => {
            stopDrag = null
            animation.onfinish = null
            animation.cancel()
            preview.style.position = ""
            preview.style.boxShadow = ""
            oldSlide.remove()
            drag.completed = completed
            slideDrag.set(null)
        }
        animation.onfinish = () => stopDrag?.(true)
        slideDrag.set(drag)
    }

    return {
        update(newOptions: { outputId: string; enabled: boolean }) {
            if (newOptions.outputId !== outputId) slideKey = getSlideKey(get(outputs)[newOptions.outputId]?.out?.slide)
            outputId = newOptions.outputId
            enabled = newOptions.enabled
            if (!enabled) stopDrag?.(false)
        },
        destroy() {
            unsubscribe()
            stopDrag?.(false)
        }
    }
}

// a still copy: nothing in it plays, loads or makes a sound
function copyPicture(element: HTMLElement): HTMLElement {
    const copy = element.cloneNode(true) as HTMLElement
    copy.removeAttribute("id")
    copy.querySelectorAll("[id]").forEach((a) => a.removeAttribute("id"))

    const pictures = element.querySelectorAll<HTMLCanvasElement | HTMLVideoElement>("canvas, video")
    copy.querySelectorAll<HTMLCanvasElement | HTMLVideoElement>("canvas, video").forEach((a, i) => {
        const original = pictures[i]
        const canvas = document.createElement("canvas")
        canvas.className = a.className
        canvas.style.cssText = a.style.cssText

        const isVideo = original instanceof HTMLVideoElement
        const width = isVideo ? original.videoWidth : original.width
        const height = isVideo ? original.videoHeight : original.height
        if (width && height) {
            // the preview is small
            const scale = Math.min(1, 640 / width)
            canvas.width = Math.round(width * scale)
            canvas.height = Math.round(height * scale)
            canvas.getContext("2d")?.drawImage(original, 0, 0, canvas.width, canvas.height)
        }

        if (a instanceof HTMLVideoElement) stopLoading(a)
        a.replaceWith(canvas)
    })

    copy.querySelectorAll("audio").forEach(stopLoading)
    copy.querySelectorAll("audio, iframe, webview").forEach((a) => a.remove())
    return copy
}

function stopLoading(media: HTMLMediaElement) {
    media.autoplay = false
    media.removeAttribute("src")
    media.querySelectorAll("source").forEach((a) => a.remove())
    media.load()
}
