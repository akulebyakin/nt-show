import { describe, expect, it } from "vitest"
import { buildTextStyle, createFontLookup, parseRTFFontTable, parseRTFStyle, resolveFont } from "./propresenterStyle"

// What ProPresenter 7 on macOS writes (NSAttributedString RTF)
const PRO7_RTF = `{\\rtf1\\ansi\\ansicpg1252\\cocoartf2639
\\cocoatextscaling0\\cocoaplatform0{\\fonttbl\\f0\\fswiss\\fcharset0 Helvetica;\\f1\\fnil\\fcharset0 Montserrat-SemiBold;}
{\\colortbl;\\red255\\green255\\blue255;\\red255\\green214\\blue0;}
{\\*\\expandedcolortbl;;\\cssrgb\\c100000\\c85000\\c0;}
\\pard\\pardirnatural\\qc\\partightenfactor0

\\f1\\fs160 \\cf2 \\kerning1\\expnd0\\expndtw0 \\CocoaLigature0 \\u1058 \\u1099  \\u1089 \\u1074 \\u1103 \\u1090 \\'85}`

// ProPresenter 6 on Windows
const PRO6_RTF = `{\\rtf1\\ansi\\ansicpg1251\\deff0\\nouicompat{\\fonttbl{\\f0\\fnil\\fcharset204 Arial;}{\\f1\\fnil\\fcharset204 Bebas Neue;}}
{\\colortbl ;\\red0\\green0\\blue0;\\red250\\green250\\blue250;}
\\viewkind4\\uc1\\pard\\qr\\f1\\fs120\\b\\cf2\\lang1049 Hello\\par
}`

describe("ProPresenter RTF formatting", () => {
    it("reads both font table styles", () => {
        expect(parseRTFFontTable(PRO7_RTF)).toEqual({ 0: "Helvetica", 1: "Montserrat-SemiBold" })
        expect(parseRTFFontTable(PRO6_RTF)).toEqual({ 0: "Arial", 1: "Bebas Neue" })
    })

    it("reads the formatting of the first text run (Pro7)", () => {
        expect(parseRTFStyle(PRO7_RTF)).toEqual({ fontName: "Montserrat-SemiBold", size: 80, color: "#ffd600", align: "center" })
    })

    it("reads the formatting of the first text run (Pro6)", () => {
        expect(parseRTFStyle(PRO6_RTF)).toEqual({ fontName: "Bebas Neue", size: 60, bold: true, color: "#fafafa", align: "right" })
    })
})

describe("font names", () => {
    const lookup = createFontLookup([
        { postscriptName: "Montserrat-SemiBold", fullName: "Montserrat SemiBold", family: "Montserrat", style: "SemiBold" },
        { postscriptName: "Montserrat-Regular", fullName: "Montserrat Regular", family: "Montserrat", style: "Regular" },
        { postscriptName: "HelveticaNeue-LightItalic", fullName: "Helvetica Neue Light Italic", family: "Helvetica Neue", style: "Light Italic" }
    ])

    it("uses installed fonts for PostScript names", () => {
        expect(resolveFont("Montserrat-SemiBold", lookup)).toEqual({ font: { family: "Montserrat", weight: "600" }, found: true })
        expect(resolveFont("HelveticaNeue-LightItalic", lookup)).toEqual({ font: { family: "Helvetica Neue", weight: "300", italic: true }, found: true })
        expect(resolveFont("Montserrat", lookup)).toEqual({ font: { family: "Montserrat" }, found: true })
    })

    it("guesses the family of fonts that are not installed", () => {
        expect(resolveFont("OpenSans-ExtraBoldItalic", lookup)).toEqual({ font: { family: "Open Sans", weight: "800", italic: true }, found: false })
        expect(resolveFont("TimesNewRomanPSMT", null)?.font).toEqual({ family: "Times New Roman" })
        expect(resolveFont("Arial-BoldMT", null)?.font).toEqual({ family: "Arial", weight: "700" })
        expect(resolveFont("SFProDisplay-Bold", null)?.font).toEqual({ family: "SF Pro Display", weight: "700" })
    })

    it("uses the Pro7 family and face when given", () => {
        expect(resolveFont("Gotham-Bold", null, { family: "Gotham", face: "Bold" })?.font).toEqual({ family: "Gotham", weight: "700" })
        // Pro7 sometimes leaves out the face (seen with Montserrat-Medium)
        expect(resolveFont("Montserrat-Medium", null, { family: "Montserrat" })?.font).toEqual({ family: "Montserrat", weight: "500" })
    })
})

describe("buildTextStyle", () => {
    it("builds CSS for a Pro7 text element", () => {
        const pro7Text = {
            attributes: { font: { name: "Montserrat-SemiBold", size: 80, family: "Montserrat", face: "SemiBold" }, textSolidFill: { red: 1, green: 1, blue: 1, alpha: 1 }, capitalization: "CAPITALIZATION_ALL_CAPS", paragraphStyle: { alignment: "ALIGNMENT_CENTER" } },
            verticalAlignment: "VERTICAL_ALIGNMENT_BOTTOM",
            scaleBehavior: "SCALE_BEHAVIOR_SCALE_FONT_DOWN"
        }
        const result = buildTextStyle({ rtf: PRO7_RTF, pro7Text, lookup: null })
        expect(result.textStyle).toBe("font-family: 'Montserrat';font-weight: 600;font-size: 80px;color: #ffffff;text-transform: uppercase;")
        expect(result.lineAlign).toBe("")
        expect(result.itemAlign).toBe("align-items: flex-end;")
        expect(result.textFit).toBe("shrinkToFit")
    })

    it("adds letter spacing and enabled shadows", () => {
        const pro7Text = { attributes: { font: { name: "Montserrat-Medium", size: 87, family: "Montserrat" }, kerning: 1 }, shadow: { angle: 315, offset: 5, radius: 5, color: { alpha: 1 }, opacity: 0.75, enable: true } }
        const result = buildTextStyle({ pro7Text, lookup: null })
        expect(result.textStyle).toBe("font-family: 'Montserrat';font-weight: 500;font-size: 87px;letter-spacing: 1px;text-shadow: 3.5px 3.5px 5px rgb(0 0 0 / 0.75);")
        // disabled shadows are left out
        expect(buildTextStyle({ pro7Text: { ...pro7Text, shadow: { ...pro7Text.shadow, enable: false } }, lookup: null }).textStyle).not.toContain("text-shadow")
    })

    it("falls back to Pro7 attributes without RTF", () => {
        const pro7Text = { attributes: { font: { name: "ArialMT", size: 72, family: "Arial", face: "Regular" }, paragraphStyle: {} } }
        const result = buildTextStyle({ pro7Text, lookup: null })
        expect(result.textStyle).toBe("font-family: 'Arial';font-size: 72px;")
        expect(result.lineAlign).toBe("text-align: left;")
        expect(result.itemAlign).toBe("align-items: flex-start;")
    })

    it("builds CSS for a Pro6 text element", () => {
        const result = buildTextStyle({ rtf: PRO6_RTF, pro6Element: { "@verticalAlignment": "1" }, lookup: null })
        expect(result.textStyle).toBe("font-family: 'Bebas Neue';font-weight: bold;font-size: 60px;color: #fafafa;")
        expect(result.lineAlign).toBe("text-align: right;")
        expect(result.itemAlign).toBe("")
    })
})
