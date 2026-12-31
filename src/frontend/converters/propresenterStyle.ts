// Text formatting for ProPresenter imports.
// ProPresenter stores the look of every text box as RTF (all versions) and, in Pro7, also as
// protobuf "attributes". Fonts in the RTF are usually PostScript names ("Montserrat-SemiBold",
// "HelveticaNeue-Light", "ArialMT"), which CSS can't use directly, so they are resolved to a
// family + weight + style here.

import type { Line } from "../../types/Show"
import { readRTFRuns, type RTFFormat } from "../../electron/data/propresenter/rtfText"

export type RTFStyle = {
    fontName?: string
    size?: number // px (1pt in ProPresenter = 1px on the slide)
    bold?: boolean
    italic?: boolean
    underline?: boolean
    strike?: boolean
    color?: string
    align?: "left" | "center" | "right" | "justify"
    caps?: boolean
    spacing?: number // letter spacing in px
}

export type ResolvedFont = { family: string; weight?: string; italic?: boolean }

export type LocalFontInfo = { family: string; style: string }
export type LocalFontLookup = Map<string, LocalFontInfo>

export type TextStyleResult = {
    textStyle: string // style for each text run
    lineAlign: string // style for each line
    itemAlign: string // vertical alignment of the item
    textFit?: "none" | "shrinkToFit" | "growToFit"
    fontName?: string // the font as written in the file (for missing font reports)
    fontFound?: boolean
}

// ----- RTF -----

// Find the end of the group that starts at `start` (which must point at "{").
function findGroupEnd(input: string, start: number): number {
    let depth = 0
    for (let i = start; i < input.length; i++) {
        const char = input[i]
        if (char === "\\") {
            i++ // skip escaped char
            continue
        }
        if (char === "{") depth++
        else if (char === "}") {
            depth--
            if (depth === 0) return i
        }
    }
    return input.length - 1
}

function getGroup(input: string, keyword: string): string {
    const index = input.indexOf("{\\" + keyword)
    if (index < 0) return ""
    return input.slice(index, findGroupEnd(input, index) + 1)
}

export function parseRTFFontTable(rtf: string): Record<number, string> {
    const fonts: Record<number, string> = {}
    let table = getGroup(rtf, "fonttbl")
    if (!table) return fonts

    table = table.slice("{\\fonttbl".length, -1)
    // remove optional destinations like {\*\panose ...} and alternative names
    table = table.replace(/\{\\\*[^{}]*\}/g, "").replace(/[{}]/g, "")

    const entryRegex = /\\f(\d+)((?:\\[a-zA-Z]+-?\d*\s?)*)\s*([^;\\]*);/g
    for (const match of table.matchAll(entryRegex)) {
        const name = match[3].trim()
        if (name) fonts[Number(match[1])] = name
    }

    return fonts
}

export function parseRTFColorTable(rtf: string): (string | null)[] {
    let table = getGroup(rtf, "colortbl")
    if (!table) return []

    table = table.slice("{\\colortbl".length, -1)
    return table
        .split(";")
        .slice(0, -1)
        .map((entry) => {
            const r = entry.match(/\\red(\d+)/)
            const g = entry.match(/\\green(\d+)/)
            const b = entry.match(/\\blue(\d+)/)
            if (!r || !g || !b) return null // "auto" color
            return rgbToHex(+r[1], +g[1], +b[1])
        })
}

const HEADER_GROUPS = ["fonttbl", "colortbl", "stylesheet", "info", "*"]

// Read the formatting that is active at the first visible character of the text.
export function parseRTFStyle(rtf: string): RTFStyle {
    if (typeof rtf !== "string" || !rtf.includes("\\rtf")) return {}

    const fonts = parseRTFFontTable(rtf)
    const colors = parseRTFColorTable(rtf)

    const defaultFont = rtf.match(/\\deff(\d+)/)
    type State = { font?: number; fs?: number; bold?: boolean; italic?: boolean; color?: number; align?: RTFStyle["align"]; caps?: boolean; expndtw?: number }
    let state: State = { font: defaultFont ? Number(defaultFont[1]) : undefined }
    const stack: State[] = []
    let firstTextState: State | null = null

    for (let i = 0; i < rtf.length && !firstTextState; i++) {
        const char = rtf[i]

        if (char === "{") {
            // skip header & ignorable groups
            const rest = rtf.slice(i + 1, i + 12)
            if (HEADER_GROUPS.some((key) => rest.startsWith("\\" + key))) {
                i = findGroupEnd(rtf, i)
                continue
            }
            stack.push({ ...state })
            continue
        }
        if (char === "}") {
            state = stack.pop() || state
            continue
        }
        if (char === "\r" || char === "\n") continue

        if (char === "\\") {
            const next = rtf[i + 1]
            // escaped text characters & unicode count as text
            if (next === "'" || next === "\\" || next === "{" || next === "}") {
                firstTextState = state
                break
            }

            const word = rtf.slice(i + 1).match(/^([a-zA-Z]+)(-?\d+)?\s?/)
            if (!word) {
                i++
                continue
            }
            i += word[0].length

            const [, name, param] = word
            const value = param === undefined ? undefined : Number(param)
            if (name === "u") {
                firstTextState = state
                break
            }

            switch (name) {
                case "f":
                    state.font = value
                    break
                case "fs":
                    state.fs = value
                    break
                case "b":
                    state.bold = value !== 0
                    break
                case "i":
                    state.italic = value !== 0
                    break
                case "cf":
                    state.color = value
                    break
                case "expndtw":
                    state.expndtw = value
                    break
                case "caps":
                    state.caps = value !== 0
                    break
                case "plain":
                    state = { ...state, fs: undefined, bold: undefined, italic: undefined, caps: undefined }
                    break
                case "pard":
                    state.align = undefined
                    break
                case "ql":
                    state.align = "left"
                    break
                case "qc":
                    state.align = "center"
                    break
                case "qr":
                    state.align = "right"
                    break
                case "qj":
                    state.align = "justify"
                    break
            }
            continue
        }

        if (char.trim() && char !== ";") firstTextState = state
    }

    const result = firstTextState || state
    const style: RTFStyle = {}
    if (result.font !== undefined && fonts[result.font]) style.fontName = fonts[result.font]
    if (result.fs) style.size = result.fs / 2
    if (result.bold !== undefined) style.bold = result.bold
    if (result.italic !== undefined) style.italic = result.italic
    if (result.color !== undefined && colors[result.color]) style.color = colors[result.color]!
    if (result.align) style.align = result.align
    if (result.caps) style.caps = true
    if (result.expndtw) style.spacing = result.expndtw / 20

    return style
}

// ----- Fonts -----

const WEIGHTS: [string, string][] = [
    ["extrablack", "950"],
    ["ultrablack", "950"],
    ["extrabold", "800"],
    ["ultrabold", "800"],
    ["semibold", "600"],
    ["demibold", "600"],
    ["extralight", "200"],
    ["ultralight", "200"],
    ["semilight", "350"],
    ["hairline", "100"],
    ["black", "900"],
    ["heavy", "900"],
    ["bold", "700"],
    ["medium", "500"],
    ["demi", "600"],
    ["light", "300"],
    ["thin", "100"],
    ["book", "400"],
    ["regular", "400"],
    ["normal", "400"],
    ["roman", "400"]
]

export function getWeightFromStyleName(style: string): string | undefined {
    const lower = style.toLowerCase().replace(/[\s_-]/g, "")
    return WEIGHTS.find(([key]) => lower.includes(key))?.[1]
}

function isItalicStyle(style: string) {
    return /italic|oblique/i.test(style)
}

// "SFProDisplay" -> "SF Pro Display", "TimesNewRomanPSMT" -> "Times New Roman"
function postscriptFamilyToName(name: string): string {
    let family = name.replace(/(PSMT|MT|PS)$/, "")
    family = family.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    return family.trim()
}

function normalizeName(name: string) {
    return name.toLowerCase().replace(/[\s_-]/g, "")
}

// fonts that come with NT Show (public/fonts), so they are never missing
const INCLUDED_FONTS = ["montserrat"]
function isFamilyAvailable(family: string, lookup: LocalFontLookup | null) {
    return !lookup?.size || !!lookup.get(normalizeName(family)) || INCLUDED_FONTS.includes(normalizeName(family))
}

export function createFontLookup(fonts: { postscriptName?: string; fullName?: string; family: string; style: string }[]): LocalFontLookup {
    const lookup: LocalFontLookup = new Map()
    fonts.forEach((font) => {
        const info = { family: font.family, style: font.style }
        if (font.postscriptName) lookup.set(normalizeName(font.postscriptName), info)
        if (font.fullName && !lookup.has(normalizeName(font.fullName))) lookup.set(normalizeName(font.fullName), info)
    })
    // plain family names map to their regular face
    fonts.forEach((font) => {
        const key = normalizeName(font.family)
        const existing = lookup.get(key)
        if (!existing || existing.family !== font.family) {
            if (!existing) lookup.set(key, { family: font.family, style: "Regular" })
        }
    })
    return lookup
}

let localFontLookup: LocalFontLookup | null = null
export async function getLocalFontLookup(): Promise<LocalFontLookup> {
    if (localFontLookup) return localFontLookup
    try {
        const fonts = await (window as any).queryLocalFonts()
        localFontLookup = createFontLookup(fonts)
    } catch (err) {
        console.warn("Could not load local fonts:", err)
        localFontLookup = new Map()
    }
    return localFontLookup
}

function fromStyleName(family: string, style: string): ResolvedFont {
    const resolved: ResolvedFont = { family }
    const weight = getWeightFromStyleName(style)
    if (weight && weight !== "400") resolved.weight = weight
    if (isItalicStyle(style)) resolved.italic = true
    return resolved
}

// Turn a font name from a ProPresenter file into a CSS family, weight and style.
export function resolveFont(name: string, lookup: LocalFontLookup | null, hint?: { family?: string; face?: string }): { font: ResolvedFont; found: boolean } | null {
    name = (name || "").trim()
    if (!name && !hint?.family) return null

    const local = name ? lookup?.get(normalizeName(name)) : undefined
    if (local) return { font: fromStyleName(local.family, local.style), found: true }

    // not installed (or fonts can't be listed): guess from the PostScript name
    const dash = name.indexOf("-")
    const familyPart = dash > 0 ? name.slice(0, dash) : name
    const stylePart = dash > 0 ? name.slice(dash + 1).replace(/(PSMT|MT|PS)$/, "") : ""

    if (hint?.family) {
        // Pro7 leaves out the face for some fonts ("Montserrat-Medium" has only the family)
        return { font: fromStyleName(hint.family, hint.face || stylePart), found: isFamilyAvailable(hint.family, lookup) }
    }

    const family = name.includes(" ") ? name : postscriptFamilyToName(familyPart)
    return { font: fromStyleName(family, stylePart), found: isFamilyAvailable(family, lookup) }
}

// ----- CSS -----

function pro7ShadowToCss(shadow: any, scale = 1): string {
    const angle = ((shadow.angle || 0) * Math.PI) / 180
    const offset = (shadow.offset || 0) * scale
    const x = Number((Math.cos(angle) * offset).toFixed(1))
    const y = Number((-Math.sin(angle) * offset).toFixed(1))
    const color = { ...(shadow.color || {}), alpha: (shadow.color?.alpha ?? 1) * (shadow.opacity ?? 1) }
    return `text-shadow: ${x}px ${y}px ${roundTo((shadow.radius || 0) * scale)}px ${pro7ColorToCss(color)};`
}

const roundTo = (value: number, decimals = 1) => Number(value.toFixed(decimals))

function quoteFamily(family: string) {
    return `'${family.replace(/'/g, "")}'`
}

function rgbToHex(r: number, g: number, b: number) {
    const hex = (c: number) => ("0" + Math.round(Math.max(0, Math.min(255, c))).toString(16)).slice(-2)
    return `#${hex(r)}${hex(g)}${hex(b)}`
}

// Pro7 colors are 0-1 floats where zero values are left out of the file.
export function pro7ColorToCss(color: any): string {
    if (!color || typeof color !== "object") return ""
    const r = (color.red || 0) * 255
    const g = (color.green || 0) * 255
    const b = (color.blue || 0) * 255
    const alpha = color.alpha === undefined ? 1 : color.alpha
    if (alpha >= 1) return rgbToHex(r, g, b)
    return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)} / ${Number(alpha.toFixed(2))})`
}

const PRO7_ALIGN: Record<string, RTFStyle["align"]> = {
    ALIGNMENT_LEFT: "left",
    ALIGNMENT_RIGHT: "right",
    ALIGNMENT_CENTER: "center",
    ALIGNMENT_JUSTIFIED: "justify",
    ALIGNMENT_NATURAL: "left"
}

const VERTICAL_ALIGN: Record<string, string> = {
    top: "align-items: flex-start;",
    middle: "",
    bottom: "align-items: flex-end;"
}

type BuildOptions = {
    rtf?: string
    pro7Text?: any // Pro7 element.text
    pro6Element?: any // Pro4-6 RVTextElement
    lookup?: LocalFontLookup | null
    rtfStyle?: RTFStyle // the formatting of one piece of the text (default: where the text starts)
    scale?: number // slides of another size are scaled to 1920x1080
}

// The RTF is what ProPresenter shows. The attributes next to it are often left at the default white, for example in
// presentations that ProPresenter imported from PowerPoint: dark text on a light picture would become invisible.
// They are only better when both are the same color, because the RTF colors are rounded and have no opacity.
function getTextColor(solidFill: any, rtfColor: string | undefined): string {
    if (!solidFill) return rtfColor || ""
    if (!rtfColor) return pro7ColorToCss(solidFill)

    const channels = [solidFill.red, solidFill.green, solidFill.blue].map((value) => (value || 0) * 255)
    const isSame = channels.every((value, i) => Math.abs(value - parseInt(rtfColor.slice(1 + i * 2, 3 + i * 2), 16)) <= 24)
    return isSame ? pro7ColorToCss(solidFill) : rtfColor
}

// how much ProPresenter made the text smaller to fit its box (the sizes in the RTF are the original ones)
function getFontScale(pro7Text: any): number {
    if (pro7Text?.scaleBehavior !== "SCALE_BEHAVIOR_SCALE_FONT_DOWN") return 1
    const factors: number[] = (pro7Text.attributes?.customAttributes || []).map((attribute: any) => attribute.fontScaleFactor).filter((factor: any) => factor > 0 && factor < 1)
    return factors.length ? Math.min(...factors) : 1
}

export function buildTextStyle({ rtf, pro7Text, pro6Element, lookup = null, rtfStyle = parseRTFStyle(rtf || ""), scale = 1 }: BuildOptions): TextStyleResult {
    const attributes = pro7Text?.attributes || {}
    const pro7Font = attributes.font || {}

    const fontName: string = rtfStyle.fontName || pro7Font.name || ""
    const hint = pro7Font.family && (!rtfStyle.fontName || normalizeName(rtfStyle.fontName) === normalizeName(pro7Font.name || "")) ? { family: pro7Font.family, face: pro7Font.face } : undefined
    const resolved = resolveFont(fontName, lookup, hint)

    let style = ""
    if (resolved) {
        const { font } = resolved
        style += `font-family: ${quoteFamily(font.family)};`

        const bold = rtfStyle.bold ?? pro7Font.bold
        const weight = font.weight || (bold ? "bold" : "")
        if (weight) style += `font-weight: ${weight};`

        const italic = font.italic || (rtfStyle.italic ?? pro7Font.italic)
        if (italic) style += "font-style: italic;"
    } else {
        if (rtfStyle.bold ?? pro7Font.bold) style += "font-weight: bold;"
        if (rtfStyle.italic ?? pro7Font.italic) style += "font-style: italic;"
    }

    const size = rtfStyle.size || pro7Font.size
    if (size) style += `font-size: ${roundTo(Number(size) * scale * getFontScale(pro7Text))}px;`

    const color = getTextColor(attributes.textSolidFill, rtfStyle.color)
    if (color) style += `color: ${color};`

    if (rtfStyle.caps || attributes.capitalization === "CAPITALIZATION_ALL_CAPS") style += "text-transform: uppercase;"

    const decorations = [rtfStyle.underline ? "underline" : "", rtfStyle.strike ? "line-through" : ""].filter(Boolean)
    if (decorations.length) style += `text-decoration: ${decorations.join(" ")};`

    // character spacing (RTF \expndtw is in twips, Pro7 kerning in points)
    const spacing = attributes.kerning ?? rtfStyle.spacing
    if (spacing) style += `letter-spacing: ${roundTo(Number(spacing) * scale, 2)}px;`

    const shadow = pro7Text?.shadow
    if (shadow?.enable) style += pro7ShadowToCss(shadow, scale)
    // without this the text would get the default shadow of NT Show
    else if (pro7Text) style += "text-shadow: 0 0 0 rgb(0 0 0 / 0);"

    // horizontal alignment (FreeShow default is center)
    // (a missing alignment means left, both in RTF and in Pro7 files)
    const pro7Align = attributes.paragraphStyle ? PRO7_ALIGN[attributes.paragraphStyle.alignment || "ALIGNMENT_LEFT"] : undefined
    const hasRTF = !!rtf && rtf.includes("\\rtf")
    const align = rtfStyle.align || (hasRTF ? "left" : pro7Align)
    const lineAlign = align && align !== "center" ? `text-align: ${align};` : ""

    // vertical alignment (ProPresenter default is top)
    let vertical = ""
    if (pro7Text) {
        const value = pro7Text.verticalAlignment || "VERTICAL_ALIGNMENT_TOP"
        if (value === "VERTICAL_ALIGNMENT_MIDDLE") vertical = "middle"
        else if (value === "VERTICAL_ALIGNMENT_BOTTOM") vertical = "bottom"
        else vertical = "top"
    } else if (pro6Element) {
        const value = pro6Element["@verticalAlignment"]
        if (value === "0") vertical = "top"
        else if (value === "2") vertical = "bottom"
        else if (value === "1") vertical = "middle"
    }
    const itemAlign = vertical ? VERTICAL_ALIGN[vertical] : ""

    let textFit: TextStyleResult["textFit"]
    const scaleBehavior = pro7Text?.scaleBehavior
    // the file says how much the text was made smaller: every piece keeps its own size
    if (getFontScale(pro7Text) !== 1) textFit = undefined
    else if (scaleBehavior === "SCALE_BEHAVIOR_SCALE_FONT_DOWN") textFit = "shrinkToFit"
    else if (scaleBehavior === "SCALE_BEHAVIOR_SCALE_FONT_UP" || scaleBehavior === "SCALE_BEHAVIOR_SCALE_FONT_UP_DOWN") textFit = "growToFit"

    return { textStyle: style, lineAlign, itemAlign, textFit, fontName: fontName || hint?.family, fontFound: resolved?.found }
}

// ----- Lines -----

// Lists are saved as text: tabs, the bullet, tabs. The bullet gets the width of the indent, so the text lines up.
function separateBullet(line: Line) {
    const match = line.text[0]?.value.match(/^\t*([^\s\t]{1,4})\t+/)
    const indent = line.align.match(/text-indent: -([\d.]+)px/)?.[1]
    if (!match || !indent) return

    const { value, style } = line.text[0]
    const rest = value.slice(match[0].length)
    line.text.splice(0, 1, { value: match[1], style: `${style}display: inline-block;min-width: ${indent}px;text-indent: 0;` }, ...(rest ? [{ value: rest, style }] : []))
}

/** the lines of a text box, where every piece of text keeps its own font, size and color */
export function buildStyledLines(options: BuildOptions & { rtf: string }): { lines: Line[]; style: TextStyleResult } {
    const { rtf } = options
    const style = buildTextStyle(options)

    const fonts = parseRTFFontTable(rtf)
    const colors = parseRTFColorTable(rtf)
    // an empty text box of PowerPoint has an invisible character
    const runs = readRTFRuns(rtf).map((run) => ({ ...run, text: run.text.replace(/\u200b/g, "") }))

    // when some of the text is bold, the rest of it is not (else the attributes of the whole box decide)
    const hasBold = runs.some((run) => run.format.bold)
    const hasItalic = runs.some((run) => run.format.italic)
    const toStyle = (format: RTFFormat): RTFStyle => ({
        fontName: format.font === undefined ? undefined : fonts[format.font],
        size: format.size ? format.size / 2 : undefined,
        bold: hasBold ? !!format.bold : format.bold,
        italic: hasItalic ? !!format.italic : format.italic,
        underline: format.underline,
        strike: format.strike,
        color: (format.color === undefined ? null : colors[format.color]) || undefined,
        align: format.align,
        caps: format.caps,
        spacing: format.spacing ? format.spacing / 20 : undefined
    })

    const toPx = (twips = 0) => roundTo((twips / 20) * (options.scale ?? 1))
    const addParagraphStyle = (textStyle: TextStyleResult, format: RTFFormat): TextStyleResult => {
        const indent = Math.max(0, toPx(format.indent))
        const firstIndent = Math.max(-indent, toPx(format.firstIndent))

        let { lineAlign, textStyle: css } = textStyle
        // "inline-start" because a "left" in this style would be read as the text alignment
        if (indent) lineAlign += `padding-inline-start: ${indent}px;`
        if (firstIndent) lineAlign += `text-indent: ${firstIndent}px;`
        if (format.spaceBefore) lineAlign += `padding-top: ${toPx(format.spaceBefore)}px;`
        // a normal line is about 1.2 times the font size
        if (format.lineHeight && format.lineHeight > 0 && format.lineHeight !== 240) css += `line-height: ${roundTo((format.lineHeight / 240) * 1.2, 2)}em;`
        return { ...textStyle, lineAlign, textStyle: css }
    }

    const styles = new Map<RTFFormat, TextStyleResult>()
    const getStyle = (format: RTFFormat) => {
        if (!styles.has(format)) styles.set(format, addParagraphStyle(buildTextStyle({ ...options, rtfStyle: toStyle(format) }), format))
        return styles.get(format)!
    }

    const lines: Line[] = [{ align: style.lineAlign, text: [] }]
    // an empty line keeps the size of its line break
    const closeLine = (textStyle: string) => {
        const line = lines[lines.length - 1]
        if (!line.text.length) line.text.push({ value: "", style: textStyle })
    }

    runs.forEach((run) => {
        const { textStyle, lineAlign } = getStyle(run.format)
        run.text.split("\n").forEach((value, i) => {
            if (i > 0) {
                closeLine(textStyle)
                lines.push({ align: lineAlign, text: [] })
            }
            if (!value) return

            const line = lines[lines.length - 1]
            if (!line.text.length) line.align = lineAlign
            const last = line.text[line.text.length - 1]
            if (last?.style === textStyle) last.value += value
            else line.text.push({ value, style: textStyle })
        })
    })
    closeLine(style.textStyle)

    // the paragraph mark at the end of the text is not an empty line
    const isEmpty = (line: Line) => line.text.every((text) => !text.value)
    while (lines.length > 1 && isEmpty(lines[lines.length - 1])) lines.pop()

    lines.forEach((line, i) => {
        separateBullet(line)
        // no space above the first line
        if (i === 0) line.align = line.align.replace(/padding-top: [^;]+;/, "")
    })

    return { lines, style }
}
