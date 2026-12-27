import { describe, expect, it } from "vitest"
import { getBlurFillStyle, getCopySize, getCoverCrop, hasBars } from "./blurFill"

const screen = { width: 1920, height: 1080 }

describe("blur fill", () => {
    it("is only needed when the proportions differ", () => {
        expect(hasBars({ width: 1366, height: 768 }, screen)).toBe(false)
        expect(hasBars({ width: 3840, height: 2160 }, screen)).toBe(false)
        expect(hasBars({ width: 1024, height: 768 }, screen)).toBe(true)
        expect(hasBars({ width: 1080, height: 1920 }, screen)).toBe(true)
        expect(hasBars({ width: 0, height: 0 }, screen)).toBe(false)
    })

    it("covers the screen without stretching the media", () => {
        expect(getCoverCrop({ width: 1080, height: 1920 }, screen)).toEqual({ x: 0, y: 656.25, width: 1080, height: 607.5 })
        expect(getCoverCrop({ width: 3840, height: 1080 }, screen)).toEqual({ x: 960, y: 0, width: 1920, height: 1080 })
    })

    it("uses a small copy for a strong blur and a sharper one for a weak blur", () => {
        expect(getCopySize(screen, 40)).toEqual({ width: 160, height: 90 })
        expect(getCopySize(screen, 0)).toEqual({ width: 960, height: 540 })
    })

    it("keeps the filters and the mirroring of the media", () => {
        const style = getBlurFillStyle({ filter: "sepia(1)", flipped: true, fitOptions: { blurAmount: 19.2, blurOpacity: 0.5 } })
        expect(style).toContain("filter: sepia(1) blur(1cqw) opacity(0.5)")
        expect(style).toContain("scale(-1, 1)")
    })
})
