import { describe, expect, it } from "vitest"
import { countItems, DEFAULT_LISTS_HEIGHT, formatLength, limitListsHeight } from "./playlistSummary"

describe("playlist summary", () => {
    it("counts items without headings and broken entries", () => {
        expect(countItems([{ type: "section" }, {}, { type: "video" }, null, "id"])).toBe(2)
        expect(countItems([])).toBe(0)
    })

    it("shows the length in hours and minutes", () => {
        expect(formatLength(0, "h", "min")).toBe("")
        expect(formatLength(NaN, "h", "min")).toBe("")
        expect(formatLength(20, "h", "min")).toBe("1 min")
        expect(formatLength(425, "h", "min")).toBe("7 min")
        expect(formatLength(3600, "h", "min")).toBe("1 h")
        expect(formatLength(3599, "h", "min")).toBe("1 h")
        expect(formatLength(17940, "h", "min")).toBe("4 h 59 min")
    })

    it("keeps both parts of the column visible", () => {
        expect(limitListsHeight(undefined)).toBe(DEFAULT_LISTS_HEIGHT)
        expect(limitListsHeight(0)).toBe(0.12)
        expect(limitListsHeight(1)).toBe(0.8)
        expect(limitListsHeight(0.5)).toBe(0.5)
    })
})
