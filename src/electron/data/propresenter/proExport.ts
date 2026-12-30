// Export shows as ProPresenter 7 documents (.pro), so a song made in NT Show opens in ProPresenter
// with its groups, group colors, arrangements, text formatting, backgrounds and notes.
// Format: https://github.com/greyshirtguy/ProPresenter7-Proto (proto files in public/proto)

import crypto from "crypto"
import type { Item, Line, Show, Slide, SlideData } from "../../../types/Show"

export const PRO_DEFAULT_SIZE = { width: 1920, height: 1080 }
const DEFAULT_FONT = { name: "HelveticaNeue", family: "Helvetica Neue", size: 100 }
const DEFAULT_TEXT_COLOR = { red: 1, green: 1, blue: 1, alpha: 1 }

// ProPresenter's own default group colors (used when a slide has no color)
const GROUP_COLORS: Record<string, string> = {
    verse: "#3a67d6",
    chorus: "#c9443a",
    pre_chorus: "#d0782a",
    bridge: "#7c4fd6",
    tag: "#b0751f",
    intro: "#2f8a5b",
    outro: "#2a8f8a",
    break: "#6b6b73"
}

type RGBA = { red: number; green: number; blue: number; alpha: number }
// eslint-disable-next-line id-blacklist
type ProUUID = { string: string }

export type ProTextStyle = {
    fontName: string // PostScript name, e.g. "HelveticaNeue-Bold"
    family: string
    size: number
    bold: boolean
    italic: boolean
    color: RGBA
    align: "left" | "center" | "right" | "justify"
}

// ----- helpers -----

export function proUUID(seed?: string): ProUUID {
    // eslint-disable-next-line id-blacklist
    if (!seed) return { string: crypto.randomUUID().toUpperCase() }

    // stable UUID from a FreeShow id, so re-exporting gives the same identifiers
    const hash = crypto.createHash("sha1").update(seed).digest("hex")
    const uuid = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`
    // eslint-disable-next-line id-blacklist
    return { string: uuid.toUpperCase() }
}

export function parseCSS(style = ""): Record<string, string> {
    const result: Record<string, string> = {}
    style.split(";").forEach((declaration) => {
        const index = declaration.indexOf(":")
        if (index < 0) return
        const key = declaration.slice(0, index).trim().toLowerCase()
        const value = declaration.slice(index + 1).trim()
        if (key) result[key] = value
    })
    return result
}

export function cssColorToRGBA(value = ""): RGBA | null {
    value = value.trim().toLowerCase()
    if (!value) return null

    const hex = value.match(/^#([0-9a-f]{3,8})$/)
    if (hex) {
        let h = hex[1]
        if (h.length === 3 || h.length === 4)
            h = h
                .split("")
                .map((c) => c + c)
                .join("")
        const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255
        return { red: n(0), green: n(2), blue: n(4), alpha: h.length === 8 ? n(6) : 1 }
    }

    const rgb = value.match(/^rgba?\(([^)]+)\)$/)
    if (rgb) {
        const parts = rgb[1].split(/[\s,/]+/).filter(Boolean)
        if (parts.length < 3) return null
        const channel = (p: string) => (p.endsWith("%") ? parseFloat(p) / 100 : parseFloat(p) / 255)
        const alphaPart = parts[3]
        const alpha = alphaPart === undefined ? 1 : alphaPart.endsWith("%") ? parseFloat(alphaPart) / 100 : parseFloat(alphaPart)
        return { red: channel(parts[0]), green: channel(parts[1]), blue: channel(parts[2]), alpha }
    }

    const named: Record<string, RGBA> = { white: DEFAULT_TEXT_COLOR, black: { red: 0, green: 0, blue: 0, alpha: 1 }, transparent: { red: 0, green: 0, blue: 0, alpha: 0 } }
    return named[value] || null
}

function px(value?: string): number | null {
    if (!value) return null
    const n = parseFloat(value)
    return isNaN(n) ? null : n
}

// "Montserrat SemiBold", 600 -> "Montserrat-SemiBold" (macOS PostScript naming)
export function toPostScriptName(family: string, bold: boolean, italic: boolean): string {
    const base = family.replace(/\s+/g, "")
    let face = bold ? "Bold" : ""
    if (italic) face += "Italic"
    if (!face) return base
    return `${base}-${face}`
}

export function getTextStyle(item: Item, line?: Line): ProTextStyle {
    const itemCSS = parseCSS(item.style)
    const textCSS = parseCSS(line?.text?.[0]?.style || item.lines?.[0]?.text?.[0]?.style || "")
    const lineCSS = parseCSS(line?.align || item.lines?.[0]?.align || "")

    const familyRaw = textCSS["font-family"] || itemCSS["font-family"] || ""
    const family = familyRaw.split(",")[0].replace(/["']/g, "").trim() || DEFAULT_FONT.family
    const weight = textCSS["font-weight"] || ""
    const bold = weight === "bold" || parseInt(weight, 10) >= 600
    const italic = (textCSS["font-style"] || "") === "italic"

    const alignValue = (lineCSS["text-align"] || "center") as ProTextStyle["align"]
    const align = ["left", "center", "right", "justify"].includes(alignValue) ? alignValue : "center"

    return {
        fontName: family === DEFAULT_FONT.family ? (bold ? "HelveticaNeue-Bold" : DEFAULT_FONT.name) : toPostScriptName(family, bold, italic),
        family,
        size: px(textCSS["font-size"]) || px(itemCSS["font-size"]) || DEFAULT_FONT.size,
        bold,
        italic,
        color: cssColorToRGBA(textCSS.color || itemCSS.color) || DEFAULT_TEXT_COLOR,
        align
    }
}

// ----- RTF -----

function escapeRTFText(text: string): string {
    let result = ""
    for (const char of text) {
        const code = char.codePointAt(0)!
        if (char === "\\" || char === "{" || char === "}") result += "\\" + char
        else if (code === 0x09) result += "\\tab "
        else if (code < 0x80) result += char
        else if (code <= 0xffff) result += `\\u${code > 0x7fff ? code - 0x10000 : code} `
        else {
            // surrogate pair
            const high = Math.floor((code - 0x10000) / 0x400) + 0xd800
            const low = ((code - 0x10000) % 0x400) + 0xdc00
            result += `\\u${high - 0x10000} \\u${low - 0x10000} `
        }
    }
    return result
}

const RTF_ALIGN = { left: "\\ql", center: "\\qc", right: "\\qr", justify: "\\qj" }

// Same shape as the RTF ProPresenter writes on macOS (Cocoa RTF), with unicode escapes for non-Latin text.
export function buildRTF(lines: string[], style: ProTextStyle): string {
    const c = style.color
    const to255 = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255)
    const toCocoa = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100000)

    const header = [
        "{\\rtf1\\ansi\\ansicpg1252\\cocoartf2639",
        "\\cocoatextscaling0\\cocoaplatform0{\\fonttbl\\f0\\fnil\\fcharset0 " + style.fontName + ";}",
        `{\\colortbl;\\red255\\green255\\blue255;\\red${to255(c.red)}\\green${to255(c.green)}\\blue${to255(c.blue)};}`,
        `{\\*\\expandedcolortbl;;\\csgenericrgb\\c${toCocoa(c.red)}\\c${toCocoa(c.green)}\\c${toCocoa(c.blue)}\\c${toCocoa(c.alpha)};}`,
        `\\deftab1680\\pard\\pardeftab1680\\pardirnatural${RTF_ALIGN[style.align]}\\partightenfactor0`,
        ""
    ].join("\n")

    const fontSize = Math.round(style.size * 2) // half-points
    // \\uc0: no fallback character after \\uN (like Cocoa writes), else readers skip the next character
    const formatting = `\\uc0\\f0${style.bold ? "\\b" : ""}${style.italic ? "\\i" : ""}\\fs${fontSize} \\cf2 \\CocoaLigature0 `
    const body = lines.map(escapeRTFText).join("\\\n")

    return header + formatting + body + "}"
}

// ----- slides -----

function getItemBounds(item: Item, size: { width: number; height: number }) {
    const css = parseCSS(item.style)
    const left = px(css.left) ?? 50
    const top = px(css.top) ?? 88
    const width = px(css.width) ?? size.width - 100
    const height = px(css.height) ?? size.height - 176
    return { origin: { x: left, y: top }, size: { width, height } }
}

function getVerticalAlignment(item: Item): number {
    const align = item.align || ""
    if (align.includes("flex-start")) return 0
    if (align.includes("flex-end")) return 2
    return 1
}

function getLineText(line: Line): string {
    // an imported bullet is its own block with a fixed width, in a file it's followed by a tab
    const isBullet = (style?: string) => !!style?.includes("inline-block") && style.includes("min-width")
    return (line.text || []).map((t) => (t.value || "") + (isBullet(t.style) ? "\t" : "")).join("")
}

function isTextItem(item: Item) {
    return (item.type || "text") === "text" && Array.isArray(item.lines)
}

function isMediaItem(item: Item) {
    return item.type === "media" && !!item.src && getProMediaKind({ path: item.src }) !== "audio"
}

function getRotationAndOpacity(item: Item) {
    const css = parseCSS(item.style)
    const rotation = parseFloat(css.transform?.match(/rotate\((-?[\d.]+)deg\)/)?.[1] || "0")
    const opacity = parseFloat(css.opacity ?? "1")
    return { rotation, opacity: isNaN(opacity) ? 1 : opacity }
}

// scale behavior: 0 fit, 1 fill, 2 stretch
function getSlideMedia(item: Item) {
    const drawing = { scaleBehavior: { cover: 1, fill: 2 }[item.fit || ""] || 0, flippedHorizontally: !!item.flipped, flippedVertically: !!item.flippedY }
    if (getProMediaKind({ path: item.src }) === "image") return { image: { drawing } }
    return { video: { drawing, transport: { playbackBehavior: item.loop === false ? 0 : 1 } } }
}

// an image or video on the slide is an element filled with it
function buildMediaElement(item: Item, index: number, size: { width: number; height: number }, seed: string) {
    return {
        element: {
            uuid: proUUID(`${seed}-element-${index}`),
            name: `${getProMediaKind({ path: item.src }) === "image" ? "Image" : "Video"} ${index + 1}`,
            bounds: getItemBounds(item, size),
            ...getRotationAndOpacity(item),
            path: {
                closed: true,
                points: [
                    { point: { x: 0, y: 0 }, q0: { x: 0, y: 0 }, q1: { x: 0, y: 0 } },
                    { point: { x: 1, y: 0 }, q0: { x: 1, y: 0 }, q1: { x: 1, y: 0 } },
                    { point: { x: 1, y: 1 }, q0: { x: 1, y: 1 }, q1: { x: 1, y: 1 } },
                    { point: { x: 0, y: 1 }, q0: { x: 0, y: 1 }, q1: { x: 0, y: 1 } }
                ],
                shape: { type: 1 }
            },
            fill: {
                enable: true,
                media: { uuid: proUUID(`${seed}-element-${index}-media`), url: { absoluteString: toFileURL(item.src || ""), platform: process.platform === "win32" ? 2 : 1 }, metadata: {}, ...getSlideMedia(item) }
            },
            stroke: { width: 0, color: DEFAULT_TEXT_COLOR },
            feather: { radius: 0.05 }
        },
        info: 0
    }
}

function buildTextElement(item: Item, index: number, size: { width: number; height: number }, seed: string) {
    const style = getTextStyle(item)
    const lines = (item.lines || []).map(getLineText)
    const rtf = buildRTF(lines, style)

    const fillColor = cssColorToRGBA(parseCSS(item.style)["background-color"])
    const scaleBehavior = item.textFit === "growToFit" ? 4 : item.textFit === "none" ? 0 : 2

    return {
        element: {
            uuid: proUUID(`${seed}-element-${index}`),
            name: index === 0 ? "Text" : `Text ${index + 1}`,
            bounds: getItemBounds(item, size),
            ...getRotationAndOpacity(item),
            path: {
                closed: true,
                points: [
                    { point: { x: 0, y: 0 }, q0: { x: 0, y: 0 }, q1: { x: 0, y: 0 } },
                    { point: { x: 1, y: 0 }, q0: { x: 1, y: 0 }, q1: { x: 1, y: 0 } },
                    { point: { x: 1, y: 1 }, q0: { x: 1, y: 1 }, q1: { x: 1, y: 1 } },
                    { point: { x: 0, y: 1 }, q0: { x: 0, y: 1 }, q1: { x: 0, y: 1 } }
                ],
                shape: { type: 1 }
            },
            fill: { enable: !!fillColor, color: fillColor || { red: 0.13, green: 0.59, blue: 0.95, alpha: 1 } },
            stroke: { width: 3, color: DEFAULT_TEXT_COLOR },
            shadow: { angle: 315, offset: 5, radius: 5, color: { alpha: 1 }, opacity: 0.75 },
            feather: { radius: 0.05 },
            text: {
                attributes: {
                    font: { name: style.fontName, size: style.size, family: style.family, bold: style.bold, italic: style.italic },
                    textSolidFill: style.color,
                    paragraphStyle: { alignment: { left: 0, right: 1, center: 2, justify: 3 }[style.align] }
                },
                shadow: { angle: 315, offset: 5, radius: 5, color: { alpha: 1 }, opacity: 0.75 },
                rtfData: Buffer.from(rtf, "utf8"),
                verticalAlignment: getVerticalAlignment(item),
                scaleBehavior,
                margins: { left: 0, right: 0, top: 0, bottom: 0 }
            }
        },
        info: 3
    }
}

function getSlideSize(slide: Slide) {
    const res = slide.settings?.resolution
    if (res?.width && res?.height) return { width: res.width, height: res.height }
    return PRO_DEFAULT_SIZE
}

function buildCue(show: Show, slideId: string, slide: Slide, layoutSlide: SlideData | null, name = "") {
    const size = getSlideSize(slide)
    const seed = `${show.id || show.name}-${slideId}`
    const elements = (slide.items || [])
        .map((item, i) => (isTextItem(item) ? buildTextElement(item, i, size, seed) : isMediaItem(item) ? buildMediaElement(item, i, size, seed) : null))
        .filter(Boolean)
        // ProPresenter lists the front element first, NT Show the back one
        .reverse()

    const background = slide.settings?.color ? cssColorToRGBA(slide.settings.color) : null

    const actions: any[] = [
        {
            uuid: proUUID(`${seed}-slide-action`),
            isEnabled: true,
            type: 11, // ACTION_TYPE_PRESENTATION_SLIDE
            slide: {
                presentation: {
                    baseSlide: {
                        elements,
                        drawsBackgroundColor: !!background,
                        backgroundColor: background || { red: 0, green: 0, blue: 0, alpha: 1 },
                        size,
                        uuid: proUUID(`${seed}-base`)
                    },
                    notes: slide.notes ? { rtfData: Buffer.from(buildRTF(slide.notes.split("\n"), { ...getTextStyle({ style: "" } as Item), size: 20, align: "left" }), "utf8") } : undefined,
                    chordChart: {},
                    transition: {}
                }
            }
        }
    ]

    // background media and audio on the layout slide
    const mediaId = layoutSlide?.background
    const media = mediaId ? show.media?.[mediaId] : null
    if (media?.path) actions.push(buildMediaAction(media, `${seed}-media`))
    ;(layoutSlide?.audio || []).forEach((audioId, i) => {
        const audio = show.media?.[audioId]
        if (audio?.path) actions.push(buildMediaAction({ ...audio, type: "audio" }, `${seed}-audio-${i}`))
    })

    return {
        uuid: proUUID(`${seed}-cue`),
        name,
        completionTargetType: 0,
        completionActionType: 0,
        actions,
        isEnabled: !layoutSlide?.disabled
    }
}

const AUDIO_EXTENSIONS = ["mp3", "wav", "m4a", "aac", "flac", "ogg", "aif", "aiff", "wma"]
const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "bmp", "webp", "tif", "tiff", "heic", "svg"]

export function getProMediaKind(media: { path?: string; type?: string }): "image" | "video" | "audio" {
    if (media.type === "audio") return "audio"
    if (media.type === "image") return "image"
    if (media.type === "video") return "video"
    const ext = (media.path || "").split(".").pop()?.toLowerCase() || ""
    if (AUDIO_EXTENSIONS.includes(ext)) return "audio"
    if (IMAGE_EXTENSIONS.includes(ext)) return "image"
    return "video"
}

export function buildMediaAction(media: { path?: string; type?: string; loop?: boolean }, seed: string) {
    const kind = getProMediaKind(media)
    const typeData: any = {}
    if (kind === "image") typeData.image = {}
    else if (kind === "video")
        typeData.video = { playbackBehavior: media.loop === false ? 0 : 1 } // loop by default, like backgrounds in Pro
    else typeData.audio = { playbackBehavior: media.loop ? 1 : 0, audioType: 0 }

    return {
        uuid: proUUID(`${seed}-action`),
        isEnabled: true,
        type: 2, // ACTION_TYPE_MEDIA
        media: {
            element: {
                uuid: proUUID(seed),
                url: { absoluteString: toFileURL(media.path || ""), platform: process.platform === "win32" ? 2 : 1 },
                metadata: {},
                [kind]: {} // the kind ProPresenter reads (the action-level oneof is not reliable)
            },
            layerType: 0, // background layer
            ...typeData
        }
    }
}

export function toFileURL(path: string): string {
    if (/^[a-z]+:\/\//i.test(path)) return path
    const normalized = path.replace(/\\/g, "/")
    const encoded = normalized
        .split("/")
        .map((part, i) => (i === 0 && /^[a-z]:$/i.test(part) ? part : encodeURIComponent(part)))
        .join("/")
    return "file://" + (normalized.startsWith("/") ? "" : "/") + encoded
}

function capitalize(text: string) {
    return text.charAt(0).toUpperCase() + text.slice(1).replace(/_/g, " ")
}

function getGroupName(slide: Slide): string {
    if (slide.group) return slide.group
    if (slide.globalGroup) return capitalize(slide.globalGroup)
    return ""
}

function getGroupColor(slide: Slide): RGBA {
    const color = slide.color || (slide.globalGroup ? GROUP_COLORS[slide.globalGroup] : "") || "#6b6b73"
    return cssColorToRGBA(color) || { red: 0.4, green: 0.4, blue: 0.45, alpha: 1 }
}

// ----- presentation -----

export const APPLICATION_INFO = {
    platform: process.platform === "win32" ? 2 : 1,
    platformVersion: { majorVersion: 14 },
    application: 1, // ProPresenter
    applicationVersion: { majorVersion: 7, minorVersion: 16, build: "NT Show" }
}

/** a layout of a song has the same id in its .pro file and in a playlist that uses it */
export const getArrangementUUID = (showSeed: string, layoutId: string) => proUUID(`${showSeed}-arrangement-${layoutId}`)

export function showToPresentation(show: Show, showId = show.id || "") {
    const seed = showId || show.name
    const cues: any[] = []
    const cueGroups: any[] = []
    const groupIdBySlide: Record<string, ProUUID> = {}

    const layouts = Object.entries(show.layouts || {})
    const layoutSlideById: Record<string, SlideData> = {}
    // the same slide can be in several layouts: prefer the entry that carries media
    const hasMedia = (ls: SlideData) => !!(ls.background || ls.audio?.length || (ls.children && Object.keys(ls.children).length))
    layouts.forEach(([, layout]) =>
        layout.slides?.forEach((ls) => {
            const current = layoutSlideById[ls.id]
            if (!current || (!hasMedia(current) && hasMedia(ls))) layoutSlideById[ls.id] = ls
        })
    )

    // every parent slide is one group, with the parent + children as its slides (cues)
    const parentIds = Object.keys(show.slides || {}).filter((id) => show.slides[id].group !== null)
    // groups keep the show's own slide order (the order they were imported or created in),
    // the song order itself lives in the arrangements
    const ordered = parentIds

    ordered.forEach((parentId) => {
        const parent = show.slides[parentId]
        const groupUUID = proUUID(`${seed}-group-${parentId}`)
        groupIdBySlide[parentId] = groupUUID

        const slideIds = [parentId, ...(parent.children || [])].filter((id) => show.slides[id])
        const cueIds = slideIds.map((id) => {
            const parentLayout = layoutSlideById[parentId] || null
            // a child slide's own media lives in the parent's layout entry under `children`
            const layoutData = id === parentId ? parentLayout : ({ ...(parentLayout?.children?.[id] || {}), disabled: parentLayout?.disabled } as SlideData)
            const cue = buildCue({ ...show, id: seed }, id, show.slides[id], layoutData)
            cues.push(cue)
            return cue.uuid
        })

        cueGroups.push({
            group: { uuid: groupUUID, name: getGroupName(parent), color: getGroupColor(parent), hotKey: {}, applicationGroupIdentifier: {} },
            cueIdentifiers: cueIds
        })
    })

    // the "every group" layout only keeps media of unused groups, it is not a ProPresenter arrangement
    const arrangementLayouts = layouts.filter(([, layout]) => !layout.allGroups)
    const arrangements = arrangementLayouts.map(([layoutId, layout]) => ({
        uuid: getArrangementUUID(seed, layoutId),
        name: layout.name || "",
        groupIdentifiers: (layout.slides || []).map(({ id }) => groupIdBySlide[id]).filter(Boolean)
    }))

    const activeLayout = show.settings?.activeLayout
    const selected = arrangements.find((_, i) => arrangementLayouts[i][0] === activeLayout) || arrangements[0]

    const meta = show.meta || {}
    const ccliNumber = parseInt(meta.CCLI || "", 10)
    const year = parseInt(meta.year || "", 10)

    const now = Math.floor(Date.now() / 1000)
    const timestamp = (ms?: number | null) => ({ seconds: ms ? Math.floor(ms / 1000) : now })

    return {
        applicationInfo: APPLICATION_INFO,
        uuid: proUUID(`${seed}-presentation`),
        name: show.name || "",
        lastDateUsed: timestamp(show.timestamps?.used),
        lastModifiedDate: timestamp(show.timestamps?.modified),
        category: "",
        notes: layouts.find(([id]) => id === activeLayout)?.[1]?.notes || "",
        background: { color: { alpha: 1 } },
        chordChart: {},
        selectedArrangement: selected?.uuid,
        arrangements: arrangements.filter((a) => a.groupIdentifiers.length),
        cueGroups,
        cues,
        ccli: {
            author: meta.author || "",
            artistCredits: meta.artist || "",
            songTitle: meta.title || "",
            publisher: meta.publisher || meta.copyright || "",
            copyrightYear: isNaN(year) ? 0 : year,
            songNumber: isNaN(ccliNumber) ? 0 : ccliNumber,
            display: false
        },
        timeline: { duration: 0 },
        musicKey: meta.key || ""
    }
}

// slides in presentation order (for tests and text exports)
export function getOrderedSlides(show: Show): Slide[] {
    const layout = show.layouts?.[show.settings?.activeLayout] || Object.values(show.layouts || {})[0]
    const result: Slide[] = []
    layout?.slides?.forEach(({ id }) => {
        const slide = show.slides[id]
        if (!slide) return
        result.push(slide)
        slide.children?.forEach((childId) => show.slides[childId] && result.push(show.slides[childId]))
    })
    return result
}
