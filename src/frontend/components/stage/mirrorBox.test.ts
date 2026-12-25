import { describe, expect, it } from "vitest"
import { fitMirror, getBoxSize } from "./mirrorBox"

const wide = { width: 16, height: 9 }

describe("main screen inside a stage item", () => {
    it("fills a box with the same proportions", () => {
        expect(fitMirror(wide, { width: 1920, height: 1080 })).toBe("width: 100%;height: 100%;")
        expect(fitMirror(wide, { width: 1366, height: 768 })).toBe("width: 100%;height: 100%;")
    })

    it("is lower than a taller box (16:10 and 4:3 displays)", () => {
        expect(fitMirror(wide, { width: 1920, height: 1200 })).toBe("width: 100%;height: 90%;")
        expect(fitMirror(wide, { width: 1920, height: 1440 })).toBe("width: 100%;height: 75%;")
    })

    it("is narrower than a wider box", () => {
        expect(fitMirror(wide, { width: 1920, height: 810 })).toBe("width: 75%;height: 100%;")
        expect(fitMirror({ width: 4, height: 3 }, { width: 1920, height: 1080 })).toBe("width: 75%;height: 100%;")
    })

    it("fills the box when a size is unknown", () => {
        expect(fitMirror(wide, null)).toBe("width: 100%;height: 100%;")
        expect(fitMirror({ width: 0, height: 0 }, { width: 1920, height: 1200 })).toBe("width: 100%;height: 100%;")
    })

    it("reads the last size of a style", () => {
        expect(getBoxSize("width:1920px;height:1080px;left:0px;top:0px;;width: 1920px;height: 1200px;")).toEqual({ width: 1920, height: 1200 })
        expect(getBoxSize("line-height: 5px;border-width: 3px;")).toBeNull()
    })
})
