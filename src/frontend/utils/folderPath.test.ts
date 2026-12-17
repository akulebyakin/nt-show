import { describe, expect, it } from "vitest"
import { getParentInside, isInsideFolder } from "./folderPath"

describe("isInsideFolder", () => {
    it("accepts the folder itself and anything in it", () => {
        expect(isInsideFolder("/media/videos", "/media/videos")).toBe(true)
        expect(isInsideFolder("/media/videos/", "/media/videos")).toBe(true)
        expect(isInsideFolder("/media/videos/a/b", "/media/videos")).toBe(true)
        expect(isInsideFolder("C:\\Media\\a", "C:\\Media")).toBe(true)
    })

    it("refuses anything else", () => {
        expect(isInsideFolder("/media", "/media/videos")).toBe(false)
        expect(isInsideFolder("/media/videos2", "/media/videos")).toBe(false)
        expect(isInsideFolder("/media/videos/../../etc", "/media/videos")).toBe(false)
        expect(isInsideFolder("C:\\Media\\..\\Users", "C:\\Media")).toBe(false)
        expect(isInsideFolder("/anything", "")).toBe(false)
    })
})

describe("getParentInside", () => {
    it("goes up until the root", () => {
        expect(getParentInside("/media/videos/a/b", "/media/videos")).toBe("/media/videos/a")
        expect(getParentInside("/media/videos/a", "/media/videos")).toBe("")
        expect(getParentInside("/media/videos", "/media/videos")).toBe(null)
        expect(getParentInside("C:\\Media\\a\\b", "C:\\Media")).toBe("C:\\Media\\a")
    })
})
