// NT Show: the main screen inside a stage item, without stores (tested in mirrorBox.test.ts)

import type { Resolution } from "../../../types/Settings"

const FULL = "width: 100%;height: 100%;"
const percent = (value: number) => `${Number((value * 100).toFixed(4))}%`

/** the size of a stage item, from its style (the last value counts, as in CSS) */
export function getBoxSize(style: string): Resolution | null {
    const read = (key: string) => Number([...style.matchAll(new RegExp(`(?:^|;)\\s*${key}:\\s*([\\d.]+)px`, "g"))].pop()?.[1] || 0)
    const [width, height] = [read("width"), read("height")]
    return width && height ? { width, height } : null
}

/**
 * Keeps the proportions of the main screen in a box of any shape (a 16:9 slide on a 16:10 display).
 * Stretched to the whole box, the slide background showed as a strip below the slide.
 */
export function fitMirror(main: Resolution, box: Resolution | null): string {
    if (!box || !main?.width || !main?.height) return FULL

    const scale = main.width / main.height / (box.width / box.height)
    // sizes are rounded to whole pixels: no hairline when the proportions are the same
    if (!Number.isFinite(scale) || Math.abs(scale - 1) < 0.002) return FULL
    return scale > 1 ? `width: 100%;height: ${percent(1 / scale)};` : `width: ${percent(scale)};height: 100%;`
}
