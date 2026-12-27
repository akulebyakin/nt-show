import { describe, expect, it } from "vitest"
import { dragKeyframes, getSlideKey } from "./slideDrag"

describe("slide drag", () => {
    it("starts outside of the preview, never goes back and ends exactly in place", () => {
        const left = dragKeyframes((a) => String(a)).map((a) => Number(a.transform))
        expect(left[0]).toBe(1)
        expect(left[left.length - 1]).toBe(0)
        expect([...left].sort((a, b) => b - a)).toEqual(left)
    })

    it("sees another slide or other lines, but not an edited slide", () => {
        const slide = { id: "song", layout: "default", index: 1, line: 0 }
        expect(getSlideKey({ ...slide, index: 2 })).not.toBe(getSlideKey(slide))
        expect(getSlideKey({ ...slide, line: 1 })).not.toBe(getSlideKey(slide))
        expect(getSlideKey({ ...slide, revealCount: 2 })).toBe(getSlideKey(slide))
        expect(getSlideKey(null)).toBe("")
    })
})
