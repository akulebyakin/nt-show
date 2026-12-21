import { describe, expect, it } from "vitest"
import { collapseGroups, getLastStep, trimHistory } from "./historyGroup"

const entry = (id: number, group?: string) => ({ id, group })

describe("history groups", () => {
    it("counts a group as one step and never cuts it", () => {
        const entries = [entry(1), entry(2, "a"), entry(3, "a"), entry(4, "a"), entry(5)]
        expect(trimHistory(entries, 2).map((a) => a.id)).toEqual([2, 3, 4, 5])
        expect(trimHistory(entries, 1).map((a) => a.id)).toEqual([5])
        expect(trimHistory(entries, 3)).toHaveLength(5)
    })

    it("lists a group once, entries without a group stay separate", () => {
        const entries = [entry(1), entry(2), entry(3, "a"), entry(4, "a"), entry(5, "b"), entry(6, "a")]
        expect(collapseGroups(entries).map((a) => a.id)).toEqual([1, 2, 3, 5, 6])
    })

    it("finds the entries of the last group only", () => {
        const entries = [entry(1, "a"), entry(2), entry(3, "a"), entry(4, "a")]
        expect(getLastStep(entries, "a").map((a) => a.id)).toEqual([4, 3])
        expect(getLastStep(entries, "b").map((a) => a.id)).toEqual([4])
    })
})
