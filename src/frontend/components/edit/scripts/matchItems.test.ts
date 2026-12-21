import { describe, expect, it } from "vitest"
import { getEditGroup, getMatchingItems } from "./matchItems"

const text = () => ({ style: "" }) as any
const media = () => ({ type: "media", style: "" }) as any

describe("editing many slides", () => {
    it("changes every text box when all of them are picked", () => {
        expect(getMatchingItems([text()], [0], [media(), text(), text()])).toEqual([1, 2])
    })

    it("changes just the same text box when one of many is picked", () => {
        expect(getMatchingItems([text(), text()], [1], [text(), media(), text()])).toEqual([2])
        expect(getMatchingItems([text(), text()], [1], [text()])).toEqual([])
    })

    it("does not touch items of a type that is not picked", () => {
        expect(getMatchingItems([text(), media()], [0], [text(), media()])).toEqual([0])
        expect(getMatchingItems([text()], [0], [media()])).toEqual([])
    })

    it("only groups changes to more than one slide", () => {
        expect(getEditGroup([{ id: "a" }], "size")).toBeUndefined()
        expect(getEditGroup([{ id: "a" }, { id: "b" }], "size")).toBe(getEditGroup([{ id: "a" }, { id: "b" }], "size"))
        expect(getEditGroup([{ id: "a" }, { id: "b" }], "size")).not.toBe(getEditGroup([{ id: "a" }, { id: "c" }], "size"))
    })
})
