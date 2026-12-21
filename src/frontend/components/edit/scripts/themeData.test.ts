import { describe, expect, it } from "vitest"
import type { Item, Slide } from "../../../../types/Show"
import { slideToTheme, themeSignature } from "./themeData"

const textbox = (lines: [string, string][][], extra: Partial<Item> = {}): Item => ({ style: "top:10px;left:20px;", lines: lines.map((text) => ({ align: "text-align: left;", text: text.map(([value, style]) => ({ value, style })) })), ...extra })
const slide = (items: Item[], settings: Slide["settings"] = {}): Slide => ({ group: "Verse", color: null, settings, notes: "", items })

describe("theme from a slide", () => {
    it("keeps the font, position, objects and background", () => {
        const source = slide([textbox([[["Amazing grace", "font-size:120px;"]]], { autoFontSize: 80 }), { type: "media", style: "top:0px;", src: "/logo.png", fromTemplate: true }], { color: "#112233" })
        const theme = slideToTheme(source, { name: "Mine", category: "song", backgroundPath: "/bg.jpg" })

        expect(theme).toEqual({
            name: "Mine",
            color: null,
            category: "song",
            settings: { backgroundColor: "#112233", backgroundPath: "/bg.jpg" },
            items: [textbox([[["Amazing grace", "font-size:120px;"]]]), { type: "media", style: "top:0px;", src: "/logo.png" }]
        })
        // the slide stays as it was
        expect(source.items[0].autoFontSize).toBe(80)
    })

    it("does not take one highlighted word as the style of a line, or the chords", () => {
        const item = textbox([
            [
                ["O ", "color:red;"],
                ["happy day", "color:white;"]
            ]
        ])
        item.lines![0].chords = [{ id: "a", pos: 0, key: "C" }]
        expect(slideToTheme(slide([item]), { name: "" }).items[0].lines).toEqual([{ align: "text-align: left;", text: [{ value: "O happy day", style: "color:white;" }] }])
    })

    it("does not make a list of a song because of one dash", () => {
        const values = (lines: string[]) => slideToTheme(slide([textbox(lines.map((a) => [[a, ""]]))]), { name: "" }).items[0].lines!.map((a) => a.text[0].value)
        expect(values(["- Holy", "is the Lord"])).toEqual(["Holy", "is the Lord"])
        expect(values(["• One", "• Two"])).toEqual(["• One", "• Two"])
    })

    it("keeps dynamic values, and shows a sample in an empty text box", () => {
        const theme = slideToTheme(slide([textbox([[["{show_name}", "color:red;"]]]), textbox([[["", "color:blue;"]]])]), { name: "", sampleText: "Text" })
        expect(theme.items.map((a) => a.lines![0].text[0])).toEqual([
            { value: "{show_name}", style: "color:red;" },
            { value: "Text", style: "color:blue;" }
        ])
    })
})

describe("theme signature", () => {
    it("changes with the objects and the background, not with styles", () => {
        const theme = slideToTheme(slide([textbox([[["a", ""]]])]), { name: "" })
        const styled = slideToTheme(slide([textbox([[["a", "color:red;"]]], { style: "top:500px;" })]), { name: "" })
        expect(themeSignature(styled)).toBe(themeSignature(theme))
        expect(themeSignature({ ...theme, items: [...theme.items, ...theme.items] })).not.toBe(themeSignature(theme))
        expect(themeSignature({ ...theme, settings: { backgroundPath: "/a.jpg" } })).not.toBe(themeSignature(theme))
    })
})
