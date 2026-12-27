import { describe, expect, it } from "vitest"
import { findProjectItem, getShownItem } from "./itemStageModeData"

describe("the item on the screen", () => {
    it("knows songs, PDF files and standalone media", () => {
        expect(getShownItem({ slide: { id: "s1", projectIndex: 2 } as any })).toEqual({ id: "s1", type: "show", index: 2 })
        expect(getShownItem({ slide: { id: "/a.pdf", type: "pdf" } as any })).toMatchObject({ id: "/a.pdf", type: "file" })
        expect(getShownItem({ slide: null, background: { path: "/a.mp4", isStandalone: true } as any })).toEqual({ id: "/a.mp4", type: "file" })
    })

    it("ignores the background of a song and temporary text", () => {
        expect(getShownItem({ slide: null, background: { path: "/a.mp4", isStandalone: false } as any })).toBeNull()
        expect(getShownItem({ slide: { id: "temp" } as any })).toBeNull()
        expect(getShownItem({ slide: { id: "s1" } as any, background: { path: "/a.mp4" } as any })?.id).toBe("s1")
        expect(getShownItem(undefined)).toBeNull()
    })

    it("prefers the opened one of two same files", () => {
        const items = [{ id: "x", type: "pdf", stageMode: "one" }, { id: "s" }, { id: "x", type: "pdf", stageMode: "two" }] as any[]
        expect(findProjectItem(items, { id: "x", type: "file" }, 2)?.stageMode).toBe("two")
        expect(findProjectItem(items, { id: "x", type: "file" }, 1)?.stageMode).toBe("one")
        expect(findProjectItem(items, { id: "y", type: "file" })).toBeUndefined()
    })
})
