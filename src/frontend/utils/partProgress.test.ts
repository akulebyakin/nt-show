import { describe, expect, it } from "vitest"
import { getPartProgress, getPartText } from "./partProgress"

// verse (2 slides), chorus, bridge that is turned off, chorus, tag
const groups = [
    { name: "Куплет", index: 0 },
    { name: "Куплет", index: 0, child: 1 },
    { name: "Припев", index: 2 },
    { name: "—", index: 3, hide: true },
    { name: "Припев", index: 4 },
    { name: "Тэг", index: 5 }
]

describe("Part of the song", () => {
    it("says which time it is and what comes next", () => {
        expect(getPartProgress(groups, 1)).toEqual({ name: "Куплет", turn: 1, turns: 1, next: "Припев" })
        expect(getPartProgress(groups, 2)).toEqual({ name: "Припев", turn: 1, turns: 2, next: "Припев" })
        expect(getPartProgress(groups, 4)).toEqual({ name: "Припев", turn: 2, turns: 2, next: "Тэг" })
        expect(getPartProgress(groups, 5)).toEqual({ name: "Тэг", turn: 1, turns: 1, next: "" })
    })

    it("is not there for a slide that is turned off, or a presentation without parts", () => {
        expect(getPartProgress(groups, 3)).toBeNull()
        expect(getPartProgress(groups, -1)).toBeNull()
        expect(getPartProgress([{ name: "—", index: 0 }], 0)).toBeNull()
    })

    it("has a short text", () => {
        expect(getPartText({ name: "Припев", turn: 2, turns: 4, next: "" })).toBe("Припев 2/4")
        expect(getPartText({ name: "Тэг", turn: 1, turns: 1, next: "" })).toBe("Тэг")
    })
})
