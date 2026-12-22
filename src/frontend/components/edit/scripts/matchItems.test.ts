import { describe, expect, it } from "vitest"
import { getEditGroup, getMatchingItems, getMatchingPositions } from "./matchItems"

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

    it("gives the items on another slide the same position as on the opened slide", () => {
        const at = (left: number) => ({ left }) as any
        const getLeft = (item: any) => item.left

        // the opened slide was at 0 already, the other one was not
        expect(getMatchingPositions([at(0)], [at(50)], [0], getLeft, () => 0)).toEqual([0])
        // two text boxes, moved by 10 on the opened slide
        const opened = [at(100), at(300)]
        expect(getMatchingPositions(opened, [at(5), at(7)], [0, 1], getLeft, (i) => opened[i].left + 10)).toEqual([110, 310])
        // an extra text box is moved along
        expect(getMatchingPositions([at(0)], [at(50), at(80)], [0, 1], getLeft, () => 0)).toEqual([0, 30])
    })

    it("only groups changes to more than one slide", () => {
        expect(getEditGroup([{ id: "a" }], "size")).toBeUndefined()
        expect(getEditGroup([{ id: "a" }, { id: "b" }], "size")).toBe(getEditGroup([{ id: "a" }, { id: "b" }], "size"))
        expect(getEditGroup([{ id: "a" }, { id: "b" }], "size")).not.toBe(getEditGroup([{ id: "a" }, { id: "c" }], "size"))
    })
})
