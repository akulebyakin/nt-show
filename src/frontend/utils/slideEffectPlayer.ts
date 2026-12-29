// NT Show: shows the effects of slideEffects.ts on real elements.

import type { Transition, TransitionType } from "../../types/Show"
import { getEffectFrame, getEffectVariant, MASK_STEPS, slideEffects, type EffectBox, type EffectRole } from "./slideEffects"

// ----- MASK IMAGES -----

const maskImages: { [key: string]: string } = {}

/** All steps of an effect under each other in one image. Moving it is much cheaper than drawing a new mask for every frame. */
function getMaskImage(type: TransitionType, variant: string, role: EffectRole): string {
    const key = `${type}_${variant}_${role}`
    if (maskImages[key]) return maskImages[key]

    const effect = slideEffects[type]
    const [width, height] = effect?.grid || [64, 36]
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height * MASK_STEPS
    const context = canvas.getContext("2d")
    if (!effect?.order || !context) return ""

    const image = context.createImageData(canvas.width, canvas.height)
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const order = effect.order((x + 0.5) / width, (y + 0.5) / height, variant)
            // the first step shows nothing and the last one everything
            const firstStep = 1 + Math.min(MASK_STEPS - 2, Math.floor(order * (MASK_STEPS - 1)))
            for (let step = 0; step < MASK_STEPS; step++) {
                const shown = role === "in" ? step >= firstStep : step < firstStep
                if (shown) image.data[((step * height + y) * width + x) * 4 + 3] = 255
            }
        }
    }
    context.putImageData(image, 0, 0)

    maskImages[key] = `url(${canvas.toDataURL()})`
    return maskImages[key]
}

/** The styles that stay the same during the effect. */
export function setEffectMask(node: HTMLElement, type: TransitionType, role: EffectRole, custom: any) {
    clearEffectMask(node)
    if (!slideEffects[type]?.order) return

    node.style.maskImage = getMaskImage(type, getEffectVariant(type, custom), role)
    node.style.maskSize = `100% ${MASK_STEPS * 100}%`
    node.style.maskRepeat = "no-repeat"
    node.style.imageRendering = "pixelated"
}

export function clearEffectMask(node: HTMLElement) {
    if (!node.style.maskImage) return
    ;["mask-image", "mask-size", "mask-repeat", "image-rendering"].forEach((key) => node.style.removeProperty(key))
}

// ----- PLAY -----

/** size in the units of the element itself, it is inside a zoomed slide */
export function getEffectBox(node: Element, solid = false): EffectBox {
    const style = getComputedStyle(node)
    return { width: parseFloat(style.width) || 1920, height: parseFloat(style.height) || 1080, solid }
}

function toKeyframe(css: string): Keyframe {
    const keyframe: Keyframe = {}
    css.split(";").forEach((declaration) => {
        const index = declaration.indexOf(":")
        if (index < 0) return
        const key = declaration
            .slice(0, index)
            .trim()
            .replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())
        keyframe[key] = declaration.slice(index + 1).trim()
    })
    return keyframe
}

const FRAME_TIME = 1000 / 60

interface PlayOptions {
    easing: (t: number) => number
    box: EffectBox
    part?: number
}

export function playEffect(node: HTMLElement, transition: Transition, role: EffectRole, { easing, box, part }: PlayOptions): Animation {
    const duration = Math.max(1, transition.duration || 0)
    const count = Math.min(300, Math.max(2, Math.ceil(duration / FRAME_TIME)))

    setEffectMask(node, transition.type, role, transition.custom)
    const frames = Array.from({ length: count + 1 }, (_, i) => toKeyframe(getEffectFrame(transition.type, easing(i / count), role, transition.custom, box, part)))
    return node.animate(frames, { duration, fill: "both" })
}

// ----- COPY OF A SLIDE -----

/** A still copy of what is on the screen. Videos and drawings keep the picture they have right now. */
export function copyElement(element: HTMLElement): HTMLElement {
    const copy = element.cloneNode(true) as HTMLElement
    const originals = Array.from(element.querySelectorAll<HTMLElement>("*"))
    const copies = Array.from(copy.querySelectorAll<HTMLElement>("*"))

    copy.removeAttribute("id")
    copies.forEach((node, i) => {
        node.removeAttribute("id")
        const original = originals[i]

        if (original instanceof HTMLCanvasElement) drawTo(node as HTMLCanvasElement, original, original.width, original.height)
        else if (original instanceof HTMLVideoElement) {
            const canvas = document.createElement("canvas")
            canvas.className = original.className
            canvas.style.cssText = original.style.cssText
            const fit = getComputedStyle(original).objectFit
            canvas.style.objectFit = fit
            drawTo(canvas, original, original.videoWidth, original.videoHeight)
            // the copied video must not load or play
            node.removeAttribute("src")
            ;(node as HTMLVideoElement).muted = true
            node.replaceWith(canvas)
        } else if (["IFRAME", "WEBVIEW", "AUDIO"].includes(original.tagName)) node.replaceWith(document.createElement("div"))
    })

    return copy
}

function drawTo(canvas: HTMLCanvasElement, source: HTMLCanvasElement | HTMLVideoElement, width: number, height: number) {
    if (!width || !height) return
    canvas.width = width
    canvas.height = height
    try {
        canvas.getContext("2d")?.drawImage(source, 0, 0)
    } catch {
        // a protected picture can't be copied, the slide is shown without it for the moment
    }
}

/** Scrolling text goes on from the same place in the copy. Both have to be on the page. */
export function syncAnimations(original: HTMLElement, copy: HTMLElement) {
    const running = original.getAnimations({ subtree: true }).filter((animation): animation is CSSAnimation => animation instanceof CSSAnimation)
    if (!running.length) return

    const originals = Array.from(original.querySelectorAll("*"))
    const copies = Array.from(copy.querySelectorAll("*"))
    running.forEach((animation) => {
        const target = (animation.effect as KeyframeEffect | null)?.target
        const same = target ? copies[originals.indexOf(target)] : null
        const copied = same?.getAnimations().find((a) => a instanceof CSSAnimation && a.animationName === animation.animationName)
        if (copied) copied.currentTime = animation.currentTime
    })
}
