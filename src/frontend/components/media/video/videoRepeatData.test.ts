import { describe, expect, it } from "vitest"
import { getBackgroundEnd, getPlacedRepeat, resolveRepeat } from "./videoRepeatData"

describe("resolveRepeat", () => {
    it("does not repeat backgrounds by default", () => {
        expect(resolveRepeat(undefined, true, undefined)).toBe(false)
        expect(resolveRepeat(null, true, "clear")).toBe(false)
    })
    it("repeats backgrounds when the setting says so, but not normal videos", () => {
        expect(resolveRepeat(undefined, true, "repeat")).toBe(true)
        expect(resolveRepeat(undefined, false, "repeat")).toBe(false)
    })
    it("lets the choice win", () => {
        expect(resolveRepeat(true, false, "freeze")).toBe(true)
        expect(resolveRepeat(false, true, "repeat")).toBe(false)
    })
})

describe("getPlacedRepeat", () => {
    it("ignores the default loop value of a song background", () => {
        expect(getPlacedRepeat({ loop: true })).toBe(null)
        expect(getPlacedRepeat({ loop: true, repeat: true })).toBe(true)
    })
    it("keeps the choice made for a playlist item in older versions", () => {
        expect(getPlacedRepeat({ loop: true }, true)).toBe(true)
        expect(getPlacedRepeat({ loop: true, repeat: false }, true)).toBe(false)
        expect(getPlacedRepeat({}, true)).toBe(null)
    })
})

describe("getBackgroundEnd", () => {
    it("falls back to the last frame", () => {
        expect(getBackgroundEnd(undefined)).toBe("freeze")
        expect(getBackgroundEnd("other")).toBe("freeze")
        expect(getBackgroundEnd("clear")).toBe("clear")
    })
})
