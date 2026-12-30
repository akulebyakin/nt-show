import { describe, expect, it } from "vitest"
import type { ProjectShowRef } from "../../types/Projects"
import { findServiceItem, getOtherCue, getServiceId, getSlideLines, getSongCue } from "./churchPlanningCue"
import { getParts } from "./songPlan"

const item: ProjectShowRef = { id: "song", providerItemId: "item_412", plan: [{ position: 3, label: "Припев", group: "chorus", repeats: 2 }] }
const parts = (names: string[]) =>
    getParts(
        names.map((id) => ({ type: "parent" as const, id })),
        Object.fromEntries(names.map((group) => [group, { group }]))
    )

describe("What Church Planning hears", () => {
    it("reads the service from the playlist", () => {
        expect(getServiceId("churchplanning_b7-4_service_20")).toBe(20)
        expect(getServiceId("my playlist")).toBeNull()
        expect(getServiceId(null)).toBeNull()
    })

    it("says the section and the repeat, with the name from the plan", () => {
        expect(getSongCue(item, "Песня", parts(["Припев I", "Припев I"]), 1, "Слова")).toEqual({ itemId: 412, sectionPosition: 3, turn: 2, group: "Припев", presentation: "Песня", text: "Слова", slideIndex: 1, bridge: "NT Show" })
    })

    it("says the part of the song and leaves the section out without a plan", () => {
        const cue = getSongCue({ ...item, plan: undefined }, "Песня", parts(["Припев", "Куплет", "Припев"]), 2, "")
        expect(cue).toEqual({ itemId: 412, group: "Припев", turn: 2, presentation: "Песня", slideIndex: 2, bridge: "NT Show" })
    })

    it("says nothing about a song when something else is on the screen", () => {
        expect(getOtherCue("Проповедь")).toEqual({ presentation: "Проповедь", bridge: "NT Show" })
        expect(getOtherCue("")).toEqual({ bridge: "NT Show" })
    })

    it("finds the right place of a song that is in the service twice", () => {
        const items: ProjectShowRef[] = [{ id: "song", providerItemId: "item_1" }, { id: "cp_2", type: "section", providerItemId: "item_2" }, { id: "other", providerItemId: "item_3" }, { id: "song", providerItemId: "item_4" }, { id: "added" }]
        expect(findServiceItem(items, "song", 3, 0)).toBe(3)
        expect(findServiceItem(items, "song", -1, 0)).toBe(0)
        expect(findServiceItem(items, "song", 2, 2)).toBe(3)
        expect(findServiceItem(items, "other", 0, 3)).toBe(2)
        expect(findServiceItem(items, "added", 4, 0)).toBe(-1)
    })

    it("keeps the lines of a slide apart", () => {
        const line = (...words: string[]) => ({ align: "", text: words.map((value) => ({ value, style: "" })) })
        expect(getSlideLines([{ style: "", lines: [line("Первая ", "строка"), line(""), line("Вторая")] }, { style: "" }])).toBe("Первая строка\nВторая")
    })
})
