import { describe, expect, it } from "vitest"
import type { PlannedSection } from "../../types/Projects"
import { findPart, getParts, getPlannedPlaces } from "./songPlan"

const plan: PlannedSection[] = [
    { position: 1, label: "Интро", group: "intro", repeats: 1 },
    { position: 2, label: "1 куплет", group: "verse", repeats: 1 },
    { position: 3, label: "Припев", group: "chorus", repeats: 1 },
    { position: 4, label: "2 куплет", group: "verse", repeats: 1 },
    { position: 5, label: "Припев", group: "chorus", repeats: 2 },
    { position: 6, label: "Тэг", group: "tag", repeats: 1 }
]

// every name is a part of two slides
function song(names: string[], disabled = -1) {
    const slides = Object.fromEntries(
        names.flatMap((group) => [
            [group, { group }],
            [`${group}_2`, { group: null }]
        ])
    )
    const ref = names.flatMap((id, i) => [
        { type: "parent" as const, id, data: { disabled: i === disabled } },
        { type: "child" as const, id: `${id}_2` }
    ])
    return getParts(ref, slides)
}
const places = (names: string[]) => getPlannedPlaces(song(names), plan).map((a) => a && `${a.sectionPosition}.${a.turn}`)

describe("Parts of a song", () => {
    it("counts how many times a part is played", () => {
        const parts = song(["Куплет 1", "Припев", "Куплет 2", "Припев"])
        expect(parts.map((a) => [a.start, a.end, a.name, a.group, a.turn, a.turns])).toEqual([
            [0, 1, "Куплет 1", "verse", 1, 1],
            [2, 3, "Припев", "chorus", 1, 2],
            [4, 5, "Куплет 2", "verse", 1, 1],
            [6, 7, "Припев", "chorus", 2, 2]
        ])
        expect(findPart(parts, 5)).toBe(2)
        expect(findPart(parts, 8)).toBe(-1)
    })

    it("leaves out a part that is turned off", () => {
        const parts = song(["Куплет 1", "Припев", "Куплет 2"], 1)
        expect(parts.map((a) => a.name)).toEqual(["Куплет 1", "Куплет 2"])
        expect(findPart(parts, 3)).toBe(-1)
    })
})

describe("Place in the plan", () => {
    it("knows every repeat of an imported song", () => {
        expect(places(["Интро", "1 куплет", "Припев", "2 куплет", "Припев", "Припев", "Тэг"])).toEqual(["1.1", "2.1", "3.1", "4.1", "5.1", "5.2", "6.1"])
    })

    it("knows an older song with other names and without the intro", () => {
        expect(places(["Verse 1", "Chorus", "Verse 2", "Chorus", "Chorus"])).toEqual(["2.1", "3.1", "4.1", "5.1", "5.2"])
        expect(places(["Куплет I", "Припев I", "Куплет II", "Припев II", "Припев III"])).toEqual(["2.1", "3.1", "4.1", "5.1", "5.2"])
    })

    it("takes the first of two repeats when the song has only one, and skips what is not in the plan", () => {
        expect(places(["Куплет 1", "Припев", "Бридж", "Куплет 2", "Припев"])).toEqual(["2.1", "3.1", null, "4.1", "5.1"])
    })

    it("does not guess for another song or without a plan", () => {
        expect(places(["Бридж", "Bridge", "Припев"])).toEqual([null, null, null])
        expect(getPlannedPlaces(song(["Припев"]), undefined)).toEqual([null])
    })
})
