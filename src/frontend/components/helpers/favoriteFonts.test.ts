import { describe, expect, it } from "vitest"
import { favoritesFirst, toggleFavorite } from "./favoriteFonts"

const fonts = ["Arial", "Georgia", "Tahoma", "Verdana"].map((label) => ({ label, value: `'${label}'` }))
const labels = (options: { label: string }[]) => options.map((a) => a.label)

describe("favorite fonts", () => {
    it("puts favorites at the top and keeps the alphabetical order", () => {
        expect(labels(favoritesFirst(fonts, ["'Verdana'", "'Georgia'"]))).toEqual(["Georgia", "Verdana", "Arial", "Tahoma"])
    })

    it("ignores favorites that are not installed on this computer", () => {
        expect(labels(favoritesFirst(fonts, ["'Missing'"]))).toEqual(labels(fonts))
    })

    it("adds and removes a favorite", () => {
        expect(toggleFavorite(["'Arial'"], "'Tahoma'")).toEqual(["'Arial'", "'Tahoma'"])
        expect(toggleFavorite(["'Arial'", "'Tahoma'"], "'Arial'")).toEqual(["'Tahoma'"])
    })
})
