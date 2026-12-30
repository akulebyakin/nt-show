// NT Show: ready-made stage screen modes and helpers without stores (tested in screenModeData.test.ts)

import type { Output, Outputs } from "../../../types/Output"
import type { StageLayout, StageLayouts } from "../../../types/Stage"

export type Bounds = { x: number; y: number; width: number; height: number }
export type ConnectedDisplay = { id: number | string; label?: string; internal?: boolean; bounds: Bounds }
export type ScreenMode = { id: string; name: string }

/**
 * A mode is a stage layout with a fixed id, so a macro made on one computer works on another one.
 * It becomes a normal layout (that can be edited) the first time it is used.
 */
export const READY_MODES: { [id: string]: { name: string; items: StageLayout["items"] } } = {
    // the next slide has a set size: a short line would otherwise grow larger than the current text
    nt_current_next: {
        name: "nt.mode_current_next",
        items: {
            textCurrent: { type: "slide_text", style: "width:1840px;height:740px;left:40px;top:40px;font-weight:bold;", align: "" },
            textNext: { type: "slide_text", slideOffset: 1, lineCount: 3, textFit: "shrinkToFit", style: "width:1840px;height:230px;left:40px;top:810px;font-size:64px;color:#a0a0a8;", align: "" }
        }
    },
    nt_current: {
        name: "nt.mode_current",
        items: {
            textCurrent: { type: "slide_text", style: "width:1840px;height:1000px;left:40px;top:40px;font-weight:bold;", align: "" }
        }
    },
    nt_song_parts: {
        name: "nt.mode_song_parts",
        items: {
            textCurrent: { type: "slide_text", style: "width:1840px;height:640px;left:40px;top:30px;font-weight:bold;", align: "" },
            textNext: { type: "slide_text", slideOffset: 1, lineCount: 3, textFit: "shrinkToFit", style: "width:1840px;height:210px;left:40px;top:690px;font-size:64px;color:#a0a0a8;", align: "" },
            songPart: { type: "slide_tracker", tracker: { type: "part", accent: "#69a3f1" }, style: "width:1840px;height:130px;left:40px;top:930px;", align: "" }
        }
    },
    nt_mirror: {
        name: "nt.mode_mirror",
        items: {
            mainOutput: { type: "current_output", style: "width:1920px;height:1080px;left:0px;top:0px;", align: "" }
        }
    }
}

export function createReadyMode(id: string, translate: (key: string) => string): StageLayout | null {
    const mode = READY_MODES[id]
    if (!mode) return null
    return { name: translate(mode.name), disabled: false, password: "", settings: {}, items: JSON.parse(JSON.stringify(mode.items)) }
}

/** the ready-made modes first, then the church's own stage layouts by name */
export function listModes(layouts: StageLayouts, translate: (key: string) => string): ScreenMode[] {
    const ready = Object.keys(READY_MODES).map((id) => ({ id, name: layouts[id]?.name || translate(READY_MODES[id].name) }))
    const own = Object.entries(layouts)
        .filter(([id]) => !READY_MODES[id])
        .map(([id, layout]) => ({ id, name: layout.name || "—" }))
        .sort((a, b) => a.name.localeCompare(b.name))
    return [...ready, ...own]
}

const hasWindow = (output: Output) => output.enabled && !output.invisible
const isSame = (a: Bounds, b: Bounds) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
const isInside = (display: Bounds, x: number, y: number) => x >= display.x && x < display.x + display.width && y >= display.y && y < display.y + display.height

/** the display that an output window is on (its position says more than the saved id, which changes when a cable is moved) */
export function findDisplay<T extends ConnectedDisplay>(output: Output | undefined, displays: T[]): T | undefined {
    if (!output || output.invisible || !output.bounds) return
    const { x, y, width, height } = output.bounds
    return displays.find((a) => isSame(a.bounds, output.bounds)) || displays.find((a) => isInside(a.bounds, x + width / 2, y + height / 2)) || displays.find((a) => a.id.toString() === output.screen)
}

/** a display with no output on it and without the NT Show window */
export function findFreeDisplay<T extends ConnectedDisplay>(outputs: Outputs, displays: T[], appCenter: { x: number; y: number }): T | undefined {
    const used = Object.values(outputs)
        .filter(hasWindow)
        .map((a) => findDisplay(a, displays)?.id)
    return displays.find((a) => !used.includes(a.id) && !isInside(a.bounds, appCenter.x, appCenter.y))
}

/** another output that covers the same display */
export function findOverlap(outputId: string, outputs: Outputs, displays: ConnectedDisplay[]): Output | undefined {
    const output = outputs[outputId]
    if (!output || !hasWindow(output)) return
    const display = findDisplay(output, displays)
    if (!display) return
    return Object.entries(outputs).find(([id, a]) => id !== outputId && hasWindow(a) && findDisplay(a, displays)?.id === display.id)?.[1]
}

/** turn one layer on or off, the other values of the style (such as "!effects") stay */
export function toggleLayer(layers: string[], layer: string, isOn: boolean) {
    const others = layers.filter((a) => a !== layer)
    return isOn ? [...others, layer] : others
}
