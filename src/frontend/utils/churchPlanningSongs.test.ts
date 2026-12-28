import { describe, expect, it } from "vitest"
import type { Show, SlideData } from "../../types/Show"
import { findLayout, getTitleKey, keepLocalData } from "./churchPlanningSongs"

function song(layouts: { [id: string]: (string | SlideData)[] }, settings = {}): Show {
    const slides: Show["slides"] = {}
    const newLayouts = Object.entries(layouts).map(([id, list]) => {
        const data = list.map((a) => (typeof a === "string" ? { id: a } : a))
        // "chorus_new" is another text of the chorus
        data.forEach((a) => (slides[a.id] = { group: a.id.split("_")[0], color: null, settings: {}, notes: "", items: [] }))
        return [id, { name: id, notes: "", slides: data }]
    })
    return { name: "Song", settings: { activeLayout: Object.keys(layouts)[0], template: null, ...settings }, layouts: Object.fromEntries(newLayouts), slides, media: {} } as any
}

describe("Songs that are already in NT Show", () => {
    it("knows a title with a number, other signs or ё", () => {
        expect(getTitleKey("01. Твоё Имя!")).toBe(getTitleKey("Твое имя"))
        expect(getTitleKey("10 000 причин")).toBe("10 000 причин")
        expect(getTitleKey("Святой")).not.toBe(getTitleKey("Святой, святой"))
        expect(getTitleKey("???")).toBe("???")
    })

    it("keeps the light of a slide when the song is updated", () => {
        const light = { slideActions: [{ id: "x", triggers: ["light_scene:1"] }] } as any
        const previous = song({ cp_1: ["verse", "chorus", { id: "chorus", actions: light }], mine: ["chorus"] }, { stageMode: "next", activeLayout: "cp_1" })
        const updated = keepLocalData(song({ cp_1: ["intro", "verse", "chorus_new", "chorus_new"], cp_2: ["verse"] }), previous)

        expect(updated.layouts.cp_1.slides).toEqual([{ id: "intro" }, { id: "verse" }, { id: "chorus_new" }, { id: "chorus_new", actions: light }])
        expect(updated.settings).toMatchObject({ stageMode: "next", activeLayout: "cp_1" })
        expect(Object.keys(updated.layouts)).toEqual(["cp_1", "cp_2"])
    })

    it("chooses the closest arrangement of an older song", () => {
        const plan = [
            { position: 1, label: "Verse", group: "verse", repeats: 1 },
            { position: 2, label: "Chorus", group: "chorus", repeats: 2 }
        ]
        expect(findLayout(song({ long: ["verse", "chorus", "bridge", "chorus", "chorus"], short: ["verse", "chorus", "chorus"] }), plan)).toBe("short")
        expect(findLayout(song({ a: ["bridge"] }), plan)).toBe("")
        expect(findLayout(song({ a: ["verse"] }), undefined)).toBe("")
    })
})
