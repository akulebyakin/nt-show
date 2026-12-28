import { describe, expect, it } from "vitest"
import type { Output, Outputs } from "../../../types/Output"
import { createReadyMode, findDisplay, findFreeDisplay, findOverlap, listModes, READY_MODES, toggleLayer } from "./screenModeData"

const laptop = { id: 1, internal: true, bounds: { x: 0, y: 0, width: 1920, height: 1200 } }
const projector = { id: 2, bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }
const stageTv = { id: 3, bounds: { x: 3840, y: 0, width: 1280, height: 720 } }
const displays = [laptop, projector, stageTv]
const app = { x: 900, y: 600 }

const output = (values: Partial<Output>): Output => ({ enabled: true, active: true, name: "", color: "", screen: null, bounds: projector.bounds, ...values })

describe("screen modes", () => {
    it("lists the ready-made modes first and keeps a changed name", () => {
        const modes = listModes({ b: { name: "Band", settings: {}, items: {} }, a: { name: "Actors", settings: {}, items: {} }, nt_mirror: { name: "Same", settings: {}, items: {} } }, (key) => key)
        expect(modes.map((a) => a.name)).toEqual(["nt.mode_current_next", "nt.mode_current", "nt.mode_song_parts", "Same", "Actors", "Band"])
    })

    it("creates a layout that can be edited without changing the ready-made one", () => {
        const layout = createReadyMode("nt_current_next", (key) => key)!
        layout.items.textNext.style = ""
        expect(READY_MODES.nt_current_next.items.textNext.style).toContain("font-size:64px")
        expect(createReadyMode("something", (key) => key)).toBe(null)
    })
})

describe("displays", () => {
    it("finds the display of an output by position, also when the size differs", () => {
        expect(findDisplay(output({ screen: "1" }), displays)).toBe(projector)
        expect(findDisplay(output({ bounds: { x: 3900, y: 50, width: 800, height: 600 } }), displays)).toBe(stageTv)
        expect(findDisplay(output({ bounds: { x: 9000, y: 0, width: 100, height: 100 }, screen: "3" }), displays)).toBe(stageTv)
        expect(findDisplay(output({ invisible: true }), displays)).toBe(undefined)
    })

    it("offers a free display, never the one with the NT Show window", () => {
        const outputs: Outputs = { main: output({}) }
        expect(findFreeDisplay(outputs, displays, app)).toBe(stageTv)
        expect(findFreeDisplay(outputs, [laptop, projector], app)).toBe(undefined)
        expect(findFreeDisplay({ main: output({ enabled: false }) }, [laptop, projector], app)).toBe(projector)
    })

    it("notices two outputs on one display", () => {
        const outputs: Outputs = { main: output({ name: "Main" }), stage: output({ name: "Stage" }), ndi: output({ invisible: true }) }
        expect(findOverlap("stage", outputs, displays)?.name).toBe("Main")
        expect(findOverlap("ndi", outputs, displays)).toBe(undefined)
        expect(findOverlap("stage", { ...outputs, stage: output({ bounds: stageTv.bounds }) }, displays)).toBe(undefined)
    })
})

it("turns a layer on and off", () => {
    expect(toggleLayer(["background", "slide", "!effects"], "slide", false)).toEqual(["background", "!effects"])
    expect(toggleLayer(["background"], "background", true)).toEqual(["background"])
})
