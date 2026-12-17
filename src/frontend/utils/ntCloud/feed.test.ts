import { describe, expect, it } from "vitest"
import { addEntry, addMissed, describeOps, type FeedEntry } from "./feed"

const entry = (data: Partial<FeedEntry> = {}): FeedEntry => ({
    by: "Мария",
    at: 1_000_000,
    kind: "show",
    id: "a",
    name: "Песня",
    action: "slide",
    slide: 1,
    ...data
})

describe("NT Cloud feed", () => {
    it("leaves out files that were sent after the song", () => {
        const sent = { p: ["media", "m"], v: { path: "ntcloud://1/a.jpg" } }
        expect(describeOps("show", [sent])).toBe(null)
        expect(describeOps("show", [sent, { p: ["layouts", "L"], v: {} }])).toEqual({ action: "layout" })
        expect(describeOps("show", [{ p: ["media", "m"] }])).toEqual({ action: "changed" })
    })

    it("tells which slide was changed", () => {
        expect(
            describeOps(
                "show",
                [
                    { p: ["slides", "s2"], v: {} },
                    { p: ["timestamps", "modified"], v: 1 }
                ],
                ["s1", "s2"]
            )
        ).toEqual({ action: "slide", slide: 2 })
        expect(
            describeOps(
                "show",
                [
                    { p: ["slides", "s1"], v: {} },
                    { p: ["slides", "s2"], v: {} }
                ],
                ["s1", "s2"]
            )
        ).toEqual({ action: "slides" })
        expect(describeOps("show", [{ p: ["slides", "s3"] }], ["s1", "s2"])).toEqual({ action: "slides" })
    })

    it("skips changes nobody would notice", () => {
        expect(describeOps("show", [{ p: ["timestamps", "modified"], v: 1 }])).toBeNull()
        expect(describeOps("project", [{ p: ["modified"], v: 1 }])).toBeNull()
    })

    it("joins repeated edits of the same slide", () => {
        const feed = addEntry([entry()], entry({ at: 1_005_000 }))
        expect(feed).toEqual([entry({ at: 1_005_000 })])
        expect(addEntry(feed, entry({ at: 1_006_000, slide: 2 }))).toHaveLength(2)
        expect(addEntry(feed, entry({ at: 9_000_000 }))).toHaveLength(2)
    })

    it("adds what was missed, without repeating known changes", () => {
        const docs = [
            {
                kind: "show" as const,
                id: "a",
                version: 3,
                hash: "",
                name: "Песня",
                updatedAt: 1_000_500,
                updatedBy: "Мария"
            },
            {
                kind: "project" as const,
                id: "p",
                version: 1,
                hash: "",
                name: "Воскресенье",
                updatedAt: 2_000_000,
                updatedBy: "Даниил"
            }
        ]
        const feed = addMissed([entry()], docs)
        expect(feed.map((a) => [a.by, a.action])).toEqual([
            ["Даниил", "created"],
            ["Мария", "slide"]
        ])
    })
})
