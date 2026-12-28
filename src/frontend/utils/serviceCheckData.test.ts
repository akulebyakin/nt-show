import { describe, expect, it } from "vitest"
import { findSongProblems } from "./serviceCheckData"
import type { SongPart } from "./songPlan"

const part = (start: number, end: number, name: string, group: string): SongPart => ({ start, end, name, group, turn: 1, turns: 1 })
const parts = [part(0, 0, "Intro", "intro"), part(1, 2, "Verse 1", "verse"), part(3, 4, "Chorus", "chorus"), part(5, 6, "Chorus", "chorus")]
const words = ["", "a", "b", "c", "d", "c", "d"]
const section = (position: number, label: string, group: string, slides: number, repeats = 1) => ({ position, label, group, slides, repeats })
const plan = [section(1, "Intro", "intro", 1), section(2, "Verse 1", "verse", 2), section(3, "Chorus", "chorus", 2, 2)]

describe("ready for the service", () => {
    it("a song that follows the plan has no problems", () => {
        expect(findSongProblems(parts, words, plan, { useNumbers: true })).toEqual([])
        expect(findSongProblems(parts, words, undefined)).toEqual([])
    })

    it("finds missing words, but not in the intro", () => {
        expect(findSongProblems(parts, ["", "", "", "c", "d", "c", "d"], plan)).toEqual([{ key: "no_words", value: "Verse 1" }])
        expect(findSongProblems([], [], plan)).toEqual([{ key: "no_words" }])
    })

    it("finds parts that are not as planned", () => {
        expect(findSongProblems(parts.slice(0, 3), words.slice(0, 5), plan)).toEqual([{ key: "part_missing", value: "Chorus" }])
        expect(findSongProblems([...parts, part(7, 7, "Bridge", "bridge")], [...words, "e"], plan)).toEqual([{ key: "part_extra", value: "Bridge" }])
        expect(findSongProblems([parts[0], part(1, 1, "Verse 1", "verse"), part(2, 3, "Chorus", "chorus"), part(4, 5, "Chorus", "chorus")], ["", "a", "c", "d", "c", "d"], plan)).toEqual([{ key: "part_slides", value: "Verse 1" }])
    })

    it("numbers matter only with a multitrack player", () => {
        const long = Array.from({ length: 130 }, () => "a")
        expect(findSongProblems([part(0, 129, "Verse", "verse")], long, undefined, { disabled: 2 })).toEqual([])
        expect(findSongProblems([part(0, 129, "Verse", "verse")], long, undefined, { disabled: 2, useNumbers: true }).map((a) => a.key)).toEqual(["disabled", "too_long"])
    })
})
