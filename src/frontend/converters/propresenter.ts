import { get } from "svelte/store"
import { uid } from "uid"
import type { Project, ProjectShowRef } from "../../types/Projects"
import type { Item, Layout, Line, Slide, SlideData, Timeline } from "../../types/Show"
import { DEFAULT_ITEM_STYLE } from "../components/edit/scripts/itemHelpers"
import { getExtension, getFileName, getMediaType } from "../components/helpers/media"
import { checkName, getGlobalGroup, initializeMetadata, newSlide } from "../components/helpers/show"
import { translateText } from "../utils/language"
import { ShowObj } from "./../classes/Show"
import { activePopup, activeProject, alertMessage, groups, projectView, shows } from "./../stores"
import { history } from "../components/helpers/history"
import { newToast } from "../utils/common"
import { createCategory, setTempShows } from "./importHelpers"
import { takeImportTarget } from "./importTarget"
import { convertElement, getSlideFit, isBlankItem, type SlideFit } from "./propresenterElements"
import { buildStyledLines, buildTextStyle, getLocalFontLookup, type LocalFontLookup, type TextStyleResult } from "./propresenterStyle"
import { getProPresenterTransition } from "./slideTransition"
import { xml2json } from "./xml"

type ImportFile = { content: any; name: string; extension: string }
type ConvertedShow = { slides: Record<string, Slide>; layouts: any[]; media?: Record<string, any> }

const DEFAULT_GROUP = "verse"
const PLACEHOLDER_TEXT = "Double-click to edit"

export function convertProPresenter(data: ImportFile[]) {
    alertMessage.set("popup.importing")
    activePopup.set("alert")

    const categoryId = createCategory("ProPresenter")
    const playlists = data.filter((a) => a.extension === "proplaylist")
    const files = expandJsonBundles(data.filter((a) => a.extension !== "proplaylist"))
    const tempShows: any[] = []

    // installed fonts are used to turn PostScript names from the files into CSS font families
    getLocalFontLookup().then((lookup) => {
        fontLookup = lookup
        missingFonts = new Set()

        files?.forEach((file) => {
            const show = importFile(file, categoryId, tempShows)
            if (show) tempShows.push(show)
        })

        const missingFontsText = missingFonts.size ? `${translateText("nt.fonts_missing")} ${[...missingFonts].join(", ")}` : ""
        if (missingFontsText) newToast(missingFontsText)

        if (!playlists.length) {
            setTempShows(tempShows.map(({ id, show }) => ({ id, show })))
            return
        }

        const missing: string[] = []
        const newProjects = playlists.flatMap((file) => importPlaylist(file, categoryId, tempShows, missing))

        if (tempShows.length) history({ id: "SHOWS", newData: { data: tempShows.map(({ id, show }) => ({ id, show })), replace: true }, location: { page: "show" } })
        const projectIds = newProjects.map((project) => {
            const id = uid()
            history({ id: "UPDATE", newData: { data: project }, oldData: { id }, location: { id: "project", page: "show" } })
            return id
        })

        // imported by a person: show the new playlist
        if (takeImportTarget() !== undefined && projectIds[0]) {
            activeProject.set(projectIds[0])
            projectView.set(false)
        }

        if (missing.length) {
            alertMessage.set(`${translateText("popup.pro_playlist_missing")}<br><br>${missing.map((name) => `• ${escapeHTML(name)}`).join("<br>")}`)
            activePopup.set("alert")
        } else {
            activePopup.set(null)
            newToast("main.finished")
        }
    })
}

let fontLookup: LocalFontLookup | null = null
let missingFonts = new Set<string>()

function getTextStyle(options: Parameters<typeof buildTextStyle>[0]): TextStyleResult {
    const result = buildTextStyle({ ...options, lookup: fontLookup })
    if (result.fontName && result.fontFound === false) missingFonts.add(result.fontName)
    return result
}

function styledLines(lines: Line[], { textStyle, lineAlign }: TextStyleResult): Line[] {
    return lines.map((line) => ({
        ...line,
        align: lineAlign,
        text: line.text.map((text) => ({ ...text, style: textStyle }))
    }))
}

const escapeHTML = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)

// ----- Pro7 playlist (.proPlaylist) -----

type PlaylistImportContent = { playlist: any; presentations: Record<string, { name: string; content: any }>; missing: string[] }

function importPlaylist({ content, name }: ImportFile, categoryId: string, tempShows: any[], missing: string[]): Project[] {
    let data: PlaylistImportContent | null = null
    try {
        data = typeof content === "string" ? JSON.parse(content) : content
    } catch (err) {
        console.error("Could not read playlist", err)
    }
    if (!data?.playlist) return []

    missing.push(...(data.missing || []))
    return convertPlaylistToProjects(data, name, (presentation) => {
        // the same song can be in a playlist more than once: import it once
        const sourceId = presentation.content?.uuid?.string
        const existing = sourceId ? tempShows.find((a) => a.sourceId === sourceId) : null
        if (existing) return existing

        const show = importFile({ content: JSON.stringify(presentation.content), name: presentation.name, extension: "pro" }, categoryId, tempShows)
        if (show) tempShows.push(show)
        return show
    })
}

// every playlist that holds items becomes a project; nested playlist folders are flattened into the project name
export function convertPlaylistToProjects(data: PlaylistImportContent, fileName: string, getShow: (presentation: { name: string; content: any }) => { id: string; arrangementLayouts?: Record<string, string> } | null): Project[] {
    const projects: Project[] = []

    const visit = (node: any, path: string[]) => {
        const nodeName = node?.name && node.name !== "PLAYLIST" && node.type !== "TYPE_ROOT" ? node.name : ""
        const names = nodeName ? [...path, nodeName] : path

        const items: any[] = node?.items?.items || []
        if (items.length) {
            const shows: ProjectShowRef[] = []
            items.forEach((item) => {
                const ref = convertPlaylistItem(item, data.presentations, getShow)
                if (ref) shows.push(ref)
            })
            projects.push({ name: names.join(" / ") || fileName, created: Date.now(), parent: "/", shows, origin: "propresenter" } as Project)
        }

        ;(node?.playlists?.playlists || []).forEach((child: any) => visit(child, names))
    }

    visit(data.playlist.rootNode, [])
    return projects
}

// ProPresenter colors are 0-1 floats
export function proColorToCSS(color: any): string {
    if (!color) return ""
    const channel = (value: any) => Math.round(Math.min(1, Math.max(0, Number(value) || 0)) * 255)
    const hex = [color.red, color.green, color.blue].map((v) => channel(v).toString(16).padStart(2, "0")).join("")
    return `#${hex}`
}

function convertPlaylistItem(item: any, presentations: PlaylistImportContent["presentations"], getShow: Parameters<typeof convertPlaylistToProjects>[2]): ProjectShowRef | null {
    if (item.isHidden) return null

    if (item.header) {
        const color = proColorToCSS(item.header.color)
        return { id: uid(5), type: "section", name: item.name || "", ...(color ? { color } : {}) }
    }

    if (item.presentation) {
        const presentation = presentations[item.uuid?.string]
        if (!presentation) return null
        const show = getShow(presentation)
        if (!show) return null

        const ref: ProjectShowRef = { id: show.id }
        const layout = show.arrangementLayouts?.[item.presentation.arrangement?.string]
        if (layout) ref.layout = layout
        return ref
    }

    // a media cue (video, image or audio placed straight into the playlist)
    const mediaAction = (item.cue?.actions || []).find((a: any) => a.media?.element?.url)
    if (mediaAction) {
        const path = proURLToPath(mediaAction.media.element.url)
        if (!path) return null
        const type = getProMediaKind(mediaAction.media)
        return { id: path, name: item.name || getFileName(path), type } as ProjectShowRef
    }

    return null
}

// A single .json input may hold multiple songs bundled together — expand each one
// into its own file entry so downstream code handles them uniformly.
function expandJsonBundles(data: ImportFile[]): ImportFile[] {
    const expanded: ImportFile[] = []
    data?.forEach(({ content, name, extension }) => {
        if (extension !== "json") return

        const song = safeParseJson(content)
        if (!Array.isArray(song?.data)) return

        song.data.forEach((songData: any) => {
            expanded.push({ content: songData, name, extension: "jsonbundle" })
        })
    })
    return expanded.length ? expanded : data
}

function importFile({ content, name, extension }: ImportFile, categoryId: string, tempShows: any[]) {
    if (!content) {
        console.error("File missing content!")
        return null
    }

    const song = parseSong(content, extension)
    if (!song) return null

    const layoutId = uid()
    const show = new ShowObj(false, categoryId, layoutId, Date.now(), false)
    show.origin = "propresenter"

    const showId = resolveShowId(song, name, tempShows)
    show.name = checkName(resolveShowName(song, name), showId)

    const converted = runConverter(song, extension)
    if (!Object.keys(converted.slides).length) return null

    show.slides = converted.slides
    show.layouts = {}
    show.media = converted.media || {}
    show.meta = buildMetadata(song)

    applyLayouts(show, converted.layouts, layoutId, song["@notes"] || "")

    // ProPresenter arrangement uuid -> NT Show layout id (playlists point to an arrangement)
    const arrangementLayouts: Record<string, string> = {}
    converted.layouts.forEach((layout, i) => {
        if (layout.arrangementId) arrangementLayouts[layout.arrangementId] = i === 0 ? layoutId : layout.id
    })

    return { id: showId, show, arrangementLayouts, sourceId: song.uuid?.string || "" }
}

function parseSong(content: any, extension: string): any | null {
    if (extension === "json" || extension === "pro") return safeParseJson(content)
    if (extension === "jsonbundle") return content
    return xml2json(content)?.RVPresentationDocument
}

function safeParseJson(content: string): any {
    try {
        return JSON.parse(content)
    } catch (err) {
        console.error(err)
        return {}
    }
}

function resolveShowName(song: any, fallback: string): string {
    if (song.name === "Untitled") return fallback
    return song.name || song.title || fallback
}

// ProPresenter often reuses the same id for duplicated songs — generate a fresh id
// when we detect a name collision so the existing show is not overwritten.
function resolveShowId(song: any, name: string, tempShows: any[]): string {
    const originalId = song["@uuid"] || song.uuid?.string || song._id || uid()
    const existingShow = get(shows)[originalId] || tempShows.find((a) => a.id === originalId)?.show
    if (existingShow && existingShow.name !== (song.name || name)) return uid()
    return originalId
}

function runConverter(song: any, extension: string): ConvertedShow {
    if (extension === "pro") return convertProToSlides(song)
    if (extension === "json") return convertJSONToSlides(song)
    if (extension === "jsonbundle") return convertJSONBundleToSlides(song)
    return convertToSlides(song, extension)
}

function buildMetadata(song: any) {
    return initializeMetadata({
        title: song["@CCLISongTitle"] || song.ccli?.songTitle,
        artist: song["@CCLIArtistCredits"],
        author: song["@CCLIAuthor"] || song.ccli?.author || song.author,
        publisher: song["@CCLIPublisher"] || song.ccli?.publisher,
        copyright: song.copyrights_info,
        CCLI: song["@CCLISongNumber"] || song.ccli?.songNumber,
        year: song["@CCLICopyrightYear"] || song.ccli?.copyrightYear
    })
}

function applyLayouts(show: any, layouts: any[], defaultLayoutId: string, notes: string) {
    layouts.forEach((layout, i) => {
        const layoutId = i === 0 ? defaultLayoutId : layout.id
        show.layouts[layoutId] = {
            name: layout.name || translateText("example.default"),
            notes: i === 0 ? notes : "",
            slides: layout.slides
        }
        if (layout.timeline) show.layouts[layoutId].timeline = layout.timeline
        if (layout.allGroups) show.layouts[layoutId].allGroups = true
    })
}

// ----- JSON bundle -----

function convertJSONBundleToSlides(song: any): ConvertedShow {
    const slides: Record<string, Slide> = {}
    const layoutSlides: any[] = []
    const parentId = uid()
    const children: string[] = []

    song.lyrics.forEach(({ lyrics }: any) => {
        if (!lyrics) return

        const isParent = !Object.keys(slides).length
        const id = isParent ? parentId : uid()

        if (isParent) layoutSlides.push({ id })

        const cleaned = lyrics.replaceAll("<p>", "").replaceAll("</p>", "")
        const items: Item[] = [
            {
                style: DEFAULT_ITEM_STYLE,
                lines: cleaned.split("<br>").map((line: string) => ({ align: "", text: [{ style: "", value: line }] }))
            }
        ]

        slides[id] = newSlide({ items })

        if (isParent) {
            slides[id].group = ""
            if (get(groups).verse) slides[id].globalGroup = DEFAULT_GROUP
        } else {
            children.push(id)
        }
    })

    slides[parentId].children = children

    const layouts = [{ id: uid(), name: "", notes: "", slides: layoutSlides }]
    return { slides, layouts }
}

// ----- JSON (OpenLP/other) -----

const JSON_GROUPS: Record<string, string> = { V: "verse", C: "chorus", B: "bridge", T: "tag", O: "outro" }

function convertJSONToSlides(song: any): ConvertedShow {
    const slides: Record<string, Slide> = {}
    let layoutSlides: any[] = []
    const slidesRef: Record<string, string> = {}
    let slidesList: string[] = []

    song.verses?.forEach(([text, label]: [string, string]) => {
        if (!text) return

        const id = uid()
        slidesList.push(label)
        slidesRef[label] = id

        layoutSlides.push({ id })

        const items: Item[] = [
            {
                style: DEFAULT_ITEM_STYLE,
                lines: text.split("\n").map((line: string) => ({ align: "", text: [{ style: "", value: line }] }))
            }
        ]

        slides[id] = newSlide({ items })

        const globalGroup = label ? JSON_GROUPS[label.replace(/[0-9]/g, "").toUpperCase()] : DEFAULT_GROUP
        if (get(groups)[globalGroup]) slides[id].globalGroup = globalGroup
    })

    const initialSlidesList: string[] = song.verse_order_list || []
    if (initialSlidesList.length) slidesList = initialSlidesList
    if (slidesList.length) {
        layoutSlides = []
        slidesList.forEach((label) => {
            if (slidesRef[label]) layoutSlides.push({ id: slidesRef[label] })
        })
    }

    const layouts = [{ id: uid(), name: "", notes: "", slides: layoutSlides }]
    return { slides, layouts }
}

// ----- Pro4 / Pro5 / Pro6 (XML) -----

function convertToSlides(song: any, extension: string): ConvertedShow {
    const slideGroups = getSlideGroups(song, extension)
    const arrangements = song.arrangements || song.array?.[1]?.RVSongArrangement || []

    const slides: Record<string, Slide> = {}
    const layouts: any[] = [{ id: null, name: "", slides: [] }]
    const media: Record<string, any> = {}
    const sequences: Record<string, string> = {}
    const backgrounds: any[] = []

    slideGroups.forEach((group: any) => {
        const groupSlides = getGroupSlides(group, extension)
        if (!groupSlides.length) return

        let slideIndex = -1
        groupSlides.forEach((slide: any) => {
            const items = getSlideItems(slide)
            if (!items.length) return
            slideIndex++

            const slideId = uid()
            const isDisabled = slide["@enabled"] === "false"
            slides[slideId] = newSlide({ notes: slide["@notes"] || "", items })

            const background = extractSlideBackground(slide)
            if (background) backgrounds[slideIndex] = background

            if (slideIndex === 0) {
                const parent: any = slides[slideId]
                slides[slideId] = makeParentSlide(parent, {
                    label: group["@name"] || parent["@label"] || "",
                    color: group["@color"] || parent["@highlightColor"]
                })

                sequences[group["@uuid"]] = slideId

                const layoutSlide: any = { id: slideId }
                if (isDisabled) layoutSlide.disabled = true
                layouts[0].slides.push(layoutSlide)
            } else {
                addChildSlide(slides, layouts[0], slideId, isDisabled)
            }
        })
    })

    if (arrangements.length) {
        const arranged = arrangeLayouts(arrangements, sequences)
        if (arranged.length) layouts.push(...arranged)
    }

    attachBackgrounds(layouts, backgrounds, media)

    return { slides, layouts, media }
}

function getSlideGroups(song: any, extension: string): any[] {
    let slideGroups: any = []
    if (extension === "pro4") slideGroups = song.slides?.RVDisplaySlide || []
    if (extension === "pro5") slideGroups = song.groups?.RVSlideGrouping || []
    if (extension === "pro6") slideGroups = song.array?.[0]?.RVSlideGrouping || []
    if (!Array.isArray(slideGroups)) slideGroups = slideGroups ? [slideGroups] : []
    return slideGroups
}

function getGroupSlides(group: any, extension: string): any[] {
    let groupSlides = group
    if (extension === "pro4") groupSlides = [groupSlides]
    if (extension === "pro5") groupSlides = groupSlides.slides.RVDisplaySlide
    if (extension === "pro6" && groupSlides.array) groupSlides = groupSlides.array.RVDisplaySlide
    if (!Array.isArray(groupSlides)) groupSlides = groupSlides ? [groupSlides] : []
    return groupSlides
}

function extractSlideBackground(slide: any) {
    const mediaCue = slide.RVMediaCue
    const path: string = mediaCue?.RVVideoElement?.["@source"] || ""
    if (!path) return null
    return { path, name: mediaCue["@displayName"] || "" }
}

function addChildSlide(slides: Record<string, Slide>, layout: any, childId: string, isDisabled: boolean) {
    const parentLayout = layout.slides[layout.slides.length - 1]
    const parentSlide = slides[parentLayout.id]
    if (!parentSlide.children) parentSlide.children = []
    parentSlide.children.push(childId)

    if (isDisabled) {
        if (!parentLayout.children) parentLayout.children = {}
        parentLayout.children[childId] = { disabled: true }
    }
}

function attachBackgrounds(layouts: any[], backgrounds: any[], media: Record<string, any>) {
    backgrounds.forEach((background, i) => {
        if (!background || !layouts[i]) return
        if (!layouts[0].slides[i]) return

        const id = uid()
        layouts[0].slides[i].background = id
        media[id] = background
    })
}

function getSlideItems(slide: any): Item[] {
    if (!slide) return []

    const elements = getDisplayElements(slide)
    if (!elements?.RVTextElement) return []

    const items: Item[] = []
    const textElements = Array.isArray(elements.RVTextElement) ? elements.RVTextElement : [elements.RVTextElement]

    textElements.forEach((textElement: any) => {
        if (!textElement) return

        const style = getTextStyle({ rtf: getRTFSource(textElement), pro6Element: textElement })
        collectItemTexts(textElement).forEach((text) => {
            const item: Item = { style: DEFAULT_ITEM_STYLE, lines: styledLines(splitTextToLines(text), style) }
            if (style.itemAlign) item.align = style.itemAlign
            items.push(item)
        })
    })

    return items
}

function getDisplayElements(slide: any) {
    if (slide.displayElements) return slide.displayElements
    if (Array.isArray(slide.array)) return slide.array.find((a: any) => a["@rvXMLIvarName"] === "displayElements")
    return null
}

// The raw RTF of a Pro4-6 text element (used for its formatting).
function getRTFSource(textElement: any): string {
    let strings = textElement.NSString
    if (strings && !Array.isArray(strings)) strings = [strings]
    const rtf = strings?.find((a: any) => a?.["@rvXMLIvarName"] === "RTFData")
    const encoded = rtf?.["#text"] || textElement["@RTFData"]
    if (typeof encoded !== "string") return ""
    return decodeBase64(encoded)
}

function collectItemTexts(textElement: any): string[] {
    let itemStrings = textElement.NSString
    if (!itemStrings) itemStrings = [textElement["@RTFData"]]
    else if (itemStrings["#text"]) itemStrings = [itemStrings]

    itemStrings = itemStrings.filter(Boolean)

    // Prefer RTF (which preserves line breaks); fall back to PlainText.
    const rtf = itemStrings.find((a: any) => a["@rvXMLIvarName"] === "RTFData")
    const plain = itemStrings.find((a: any) => a["@rvXMLIvarName"] === "PlainText")
    if (rtf) itemStrings = [rtf]
    else if (plain) itemStrings = [plain]

    const texts: string[] = []
    itemStrings.forEach((content: any) => {
        if (!content) return
        if (Array.isArray(content)) content = content[0]

        const type = content["@rvXMLIvarName"]
        if (type && type !== "RTFData" && type !== "PlainText") return

        let text = decodeBase64(content["#text"] || content)
        text = decodeHex(text)
        if (text === PLACEHOLDER_TEXT) text = ""
        texts.push(text)
    })

    return texts
}

function makeParentSlide(slide: Slide, { label, color = "" }: { label: string; color?: string }): Slide {
    slide.group = label
    if (color) slide.color = rgbStringToHex(color)
    // Black on black is invisible in the group label — fall back to white.
    if (color === "#000000") slide.color = "#ffffff"

    if (label.toLowerCase() === "group") label = DEFAULT_GROUP
    slide.globalGroup = getGlobalGroup(label) || DEFAULT_GROUP

    return slide
}

function arrangeLayouts(arrangements: any[], sequences: Record<string, string>): Layout[] {
    const layouts: Layout[] = []
    arrangements.forEach((arrangement) => {
        let groupIds = arrangement.array?.NSString || []
        if (!Array.isArray(groupIds)) groupIds = [groupIds]
        if (!groupIds.length) return

        const slides = groupIds.map((groupID: string) => ({ id: sequences[groupID] }))
        layouts.push({ id: arrangement["@uuid"], name: arrangement["@name"], notes: "", slides })
    })

    return layouts
}

// ----- Text / RTF decoding -----

function splitTextToLines(text: string): Line[] {
    if (typeof text !== "string") return []
    return text
        .replaceAll("\n\n", "<br>")
        .split("<br>")
        .map((lineText) => ({
            align: "",
            text: [{ style: "", value: lineText.trim() }]
        }))
}

const CHARSET_TO_ENCODING: Record<number, string> = {
    128: "shift_jis",
    129: "windows-949",
    134: "gbk",
    136: "big5",
    161: "windows-1253",
    162: "windows-1254",
    177: "windows-1255",
    178: "windows-1256",
    186: "windows-1257",
    204: "windows-1251",
    238: "windows-1250"
}
const LANG_TO_ENCODING: Record<number, string> = {
    1028: "big5", // Traditional Chinese (Taiwan)
    1041: "shift_jis", // Japanese
    1042: "windows-949", // Korean
    1049: "windows-1251", // Russian
    2052: "gbk", // Simplified Chinese (PRC)
    3076: "big5", // Traditional Chinese (Hong Kong)
    4100: "gbk", // Simplified Chinese (Singapore)
    5124: "big5" // Traditional Chinese (Macau)
}

function getRTFEncoding(input: string): string {
    // Check for explicit non-default codepages first
    const cpgMatch = input.match(/\\ansicpg(\d+)/)
    if (cpgMatch) {
        const cpg = parseInt(cpgMatch[1], 10)
        if (cpg === 65001) return "utf-8"
        if (cpg === 949) return "windows-949"
        if (cpg === 936 || cpg === 54936 || cpg === 20936) return "gbk"
        if (cpg === 932) return "shift_jis"
        if (cpg === 950) return "big5"
        if (cpg >= 1250 && cpg <= 1258 && cpg !== 1252) return `windows-${cpg}`
    }

    // Check font charsets in the font table (e.g., \fcharset134 for GBK, \fcharset136 for Big5)
    const charsetMatches = input.matchAll(/\\fcharset(\d+)/g)
    for (const match of charsetMatches) {
        const charset = parseInt(match[1], 10)
        if (CHARSET_TO_ENCODING[charset]) return CHARSET_TO_ENCODING[charset]
    }

    // Check language tags (\deflang / \lang)
    const langMatch = input.match(/\\(?:def)?lang(\d+)/)
    if (langMatch) {
        const lang = parseInt(langMatch[1], 10)
        if (LANG_TO_ENCODING[lang]) return LANG_TO_ENCODING[lang]
    }

    if (input.includes("\\mac")) return "macintosh"

    return "windows-1252"
}

function isDBCSLeadByte(byte: number, encoding: string): boolean {
    const enc = encoding.toLowerCase()
    if (enc === "gbk" || enc === "windows-936" || enc === "gb2312" || enc === "gb18030") return byte >= 0x81 && byte <= 0xfe
    if (enc === "big5" || enc === "windows-950") return byte >= 0x81 && byte <= 0xfe
    if (enc === "shift_jis" || enc === "windows-31j" || enc === "cp932") return (byte >= 0x81 && byte <= 0x9f) || (byte >= 0xe0 && byte <= 0xfc)
    if (enc === "windows-949" || enc === "euc-kr") return byte >= 0x81 && byte <= 0xfe
    return false
}

// Replace RTF hex codes (e.g., \'e5 or multi-byte sequences like \'b0\'c5 or \'d3H) using the document encoding.
function decodeHexRTF(input: string, encoding = "windows-1252"): string {
    let decoder: TextDecoder
    try {
        decoder = new TextDecoder(encoding)
    } catch {
        decoder = new TextDecoder("windows-1252")
    }

    const isDBCS = ["gbk", "windows-936", "gb2312", "gb18030", "big5", "windows-950", "shift_jis", "windows-31j", "cp932", "windows-949", "euc-kr"].includes(encoding.toLowerCase())
    if (isDBCS) {
        // First handle lead bytes followed by ASCII trail characters (e.g. \'d3H in GBK/Big5)
        input = input.replace(/\\\'([0-9a-fA-F]{2})([A-Za-z0-9_@#$%^&*()\-+=[\]|;:,.<>?/~`])/g, (match, hex, trailChar) => {
            const byte1 = parseInt(hex, 16)
            if (isDBCSLeadByte(byte1, encoding)) {
                const byte2 = trailChar.charCodeAt(0)
                if (byte2 >= 0x40 && byte2 <= 0x7e && byte2 !== 0x5c) {
                    try {
                        return decoder.decode(new Uint8Array([byte1, byte2]))
                    } catch {
                        return match
                    }
                }
            }
            return match
        })
    }

    return input.replace(/(?:\\'([0-9a-fA-F]{2}))+/g, (match) => {
        const hexes = match.match(/[0-9a-fA-F]{2}/g) || []
        const bytes = new Uint8Array(hexes.map((hex) => parseInt(hex, 16)))
        try {
            return decoder.decode(bytes)
        } catch {
            return match
        }
    })
}

function decodeBase64(text: string): string {
    if (typeof text !== "string") return ""

    let r = decodeBase64Chars(text)

    // https://www.oreilly.com/library/view/rtf-pocket-guide/9781449302047/ch04.html
    // https://github.com/ChurchApps/FreeShow/issues/1200
    r = r.replaceAll("\\u8217 ?", "'")

    // Normalize curly quotes to a straight apostrophe.
    r = r.replaceAll("‘", "'").replaceAll("’", "'")

    const encoding = getRTFEncoding(r)
    r = decodeHexRTF(r, encoding)
    r = decodeUnicodeEscapes(r)
    return r
}

function decodeBase64Chars(text: string): string {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
    let bits = 0
    let bitLength = 0
    let result = ""

    text.split("").forEach((char) => {
        const value = alphabet.indexOf(char)
        if (value < 0) return // "=" padding and line breaks are not data
        bits = (bits << 6) + value
        bitLength += 6
        if (bitLength >= 8) result += String.fromCharCode((bits >>> (bitLength -= 8)) & 0xff)
    })

    return result
}

// https://unicodelookup.com/ — decode \uNNNN ? sequences into their character.
function decodeUnicodeEscapes(input: string): string {
    return input.replace(/\\u(-?\d+)(?:[ ](?:\\[\''][0-9a-fA-F]{2}|\?)|\?|(?:\\[\''][0-9a-fA-F]{2})|[ ])?/g, (_match, num) => {
        const code = parseInt(num, 10)
        const charCode = code < 0 ? code + 65536 : code
        if (charCode === 8232) return "\n"
        return String.fromCharCode(charCode)
    })
}

function RTFToText(input: string): string {
    // Handle the binary ending characters that sometimes appear
    const binaryEndPos = input.search(/[\x00-\x08\x0B\x0C\x0E-\x1F]+$/)
    if (binaryEndPos > -1) input = input.slice(0, binaryEndPos)

    // Remove the last } if it exists
    input = input.slice(0, input.lastIndexOf("}") > 0 ? input.lastIndexOf("}") : input.length)

    // Convert common RTF commands to line breaks.
    input = input.replaceAll("\\pard", "\\remove")
    input = input.replaceAll("\\part", "\\remove")
    input = input.replaceAll("\\par", "__BREAK__")
    input = input.replaceAll("\\\n", "__BREAK__")
    input = input.replaceAll("\n", "__BREAK__")
    input = input.replaceAll("\\u8232", "__BREAK__")

    // https://stackoverflow.com/a/188877
    const regex = /\{\*?\\[^{}]+}|[{}]|\\\n?[A-Za-z]+\n?(?:-?\d+)?[ ]?/gm
    let cleaned = input.replace(regex, "").replaceAll("\\*", "")

    // Some files wrap the text in {} — strip and try again if nothing survived.
    if (!cleaned.replaceAll("__BREAK__", "").trim().length) {
        input = input.replaceAll("}", "").replaceAll("{", "")
        cleaned = input.replace(regex, "").replaceAll("\\*", "")

        const formatting = cleaned.lastIndexOf(";;;;")
        if (formatting >= 0) cleaned = cleaned.slice(formatting + 4)

        cleaned = cleaned.replaceAll(";;", "")
    }

    cleaned = cleaned.replace(/\s+/g, " ").trim()

    return cleaned
        .split("__BREAK__")
        .filter((a) => a.trim())
        .join("\n")
        .trim()
}

function decodeHex(input: string): string {
    // If input looks like RTF, use RTF parser.
    if (input.includes("\\rtf")) return RTFToText(input)

    input = stripRTFHeader(input)
    input = input.replaceAll("\\\n", "<br>")

    let str = decodeHexBody(input)
    return cleanDecodedText(str)
}

function stripRTFHeader(input: string): string {
    const textStart = input.indexOf("\\ltrch")
    if (textStart > -1) return input.slice(input.indexOf(" ", textStart), input.length)

    // Remove main RTF styles at the top of the document.
    let paragraphs = input.split("\n\n")
    if (paragraphs[0].includes("rtf")) {
        paragraphs = paragraphs.slice(1)
        input = paragraphs.join("\n\n")
        input = input.slice(0, input.length - 1)
    }
    return input
}

function decodeHexBody(input: string): string {
    const hex = input.split("\\'")
    let str = ""
    hex.forEach((txt, i) => {
        txt = txt.replaceAll("\r\n", "")

        // Fix skipping first word: if a line break precedes the paragraph formatting,
        // discard everything before the break.
        const breakPos = txt.indexOf("\n")
        const lineFormattingPos = txt.indexOf("\\f0")
        if (breakPos >= 0 && lineFormattingPos >= 0 && lineFormattingPos < breakPos) txt = txt.slice(breakPos)

        txt = stripInlineStyles(txt)

        if (i === 0) str = txt
        else {
            str += String.fromCharCode(parseInt(txt.slice(0, 2), 16))
            str += txt.slice(2)
        }
    })
    return str
}

function stripInlineStyles(txt: string): string {
    let styleIndex = txt.indexOf("\\")
    while (styleIndex >= 0) {
        let nextSpace = txt.indexOf(" ", styleIndex)
        if (nextSpace < 1) nextSpace = txt.length
        txt = txt.slice(0, styleIndex) + txt.slice(nextSpace)
        styleIndex = txt.indexOf("\\")
    }
    return txt
}

function cleanDecodedText(str: string): string {
    str = str.replaceAll("}{", "<br>").replaceAll("} {", "<br>").replaceAll("}  {", "<br>").replaceAll("{ }", "")

    // Remove any leading {{ within the first three characters.
    if (str.indexOf("{{") > -1 && str.indexOf("{{") < 3) str = str.slice(str.indexOf("{{") + 2)

    str = str.trim()

    // Remove trailing } and special chars.
    if (str.length - str.lastIndexOf("}") < 3) str = str.slice(0, str.lastIndexOf("}"))
    str = str.trim()

    while (str.indexOf("<br>") === 0) str = str.slice(4)
    return str
}

function rgbStringToHex(rgbaString: string): string {
    if (typeof rgbaString !== "string") return ""
    // TODO: honor alpha
    const [r, g, b]: string[] = rgbaString.split(" ")
    if (isNaN(+r) || isNaN(+g) || isNaN(+b)) return ""

    return `#${toHex(+r * 255)}${toHex(+g * 255)}${toHex(+b * 255)}`
}

const toHex = (c: number) => ("0" + Number(c.toFixed()).toString(16)).slice(-2)

// ----- Pro7 (JSON) -----

export function convertProToSlides(song: any): ConvertedShow {
    const slides: Record<string, Slide> = {}
    const media: Record<string, any> = {}
    const layouts: any[] = []
    const tempLayouts: Record<string, SlideData> = {}
    const idMap = new Map<string, string>()
    // one media entry per file, shared by every slide that uses it
    const mediaIds = new Map<string, string>()
    const getMediaId = (path: string) => {
        if (!mediaIds.has(path)) mediaIds.set(path, uid())
        return mediaIds.get(path)!
    }

    const presentationTransition = getProPresenterTransition(song.transition)
    const tempSlides = getSlides(song.cues || [])
    const tempGroups = getGroups(song.cueGroups || [])
    const tempArrangements = getArrangements(song.arrangements || [])

    if (!tempArrangements.length) {
        tempArrangements.push({ groups: Object.keys(tempGroups), name: "" })
    }

    // create every group in the document's own order first, so the group list keeps the
    // ProPresenter order and groups that no arrangement uses are not lost
    Object.keys(tempGroups).forEach((groupId) => createGroupSlides(groupId))

    // Slides not referenced by any group still need to exist in `tempLayouts`
    // so id lookups (e.g., from the timeline) resolve.
    const slidesWithoutGroup = Object.keys(tempSlides).filter((id) => !Object.values(tempGroups).find((g: any) => g.slides.includes(id)))
    slidesWithoutGroup.forEach((id) => createSlide(id))

    tempArrangements.forEach(({ id: arrangementId, name = "", groups: arrGroups }: any) => {
        layouts.push({ id: uid(), arrangementId, name, notes: "", slides: createLayoutSlides(arrGroups) })
    })

    // a group that no arrangement uses can still carry media (ProPresenter shows it in the
    // "no arrangement" view): keep it in an extra layout with every group, so the media is not lost
    const usedGroups = new Set(tempArrangements.flatMap(({ groups }: any) => groups || []))
    const hasMedia = (ls: SlideData | null) => !!(ls?.background || ls?.audio?.length)
    const hasData = (ls: SlideData | null) => hasMedia(ls) || Object.values(ls?.children || {}).some(hasMedia)
    const unusedWithData = Object.keys(tempGroups).filter((groupId) => !usedGroups.has(groupId) && hasData(createGroupSlides(groupId)))
    if (unusedWithData.length) {
        layouts.push({ id: uid(), name: translateText("example.all_groups") || "All groups", notes: "", allGroups: true, slides: createLayoutSlides(Object.keys(tempGroups)) })
    }

    function createLayoutSlides(arrGroups: string[]): SlideData[] {
        const layoutSlides: SlideData[] = []

        arrGroups.forEach((groupId) => {
            const parent = createGroupSlides(groupId)
            if (parent) layoutSlides.push(parent)
        })

        return layoutSlides
    }

    function createGroupSlides(groupId: string): SlideData | null {
        const group = tempGroups[groupId]
        if (!group?.slides?.length) return null

        const allSlides = group.slides.map((id: string, i: number) => createSlide(id, i === 0, { color: group.color, name: group.name }))
        if (allSlides.length > 1 && slides[allSlides[0].id]) {
            slides[allSlides[0].id].children = allSlides.slice(1).map(({ id }: SlideData) => id)

            // media on the other slides of a group is stored on the parent's layout entry
            const childData: Record<string, any> = {}
            allSlides.slice(1).forEach(({ id, ...data }: SlideData) => {
                if (Object.keys(data).length) childData[id] = data
            })
            if (Object.keys(childData).length) allSlides[0].children = childData
        }

        return allSlides[0]
    }

    function createSlide(id: string, isParent = true, { color, name }: { color?: string; name?: string } = {}): SlideData {
        if (tempLayouts[id]) return tempLayouts[id]

        const slideId = uid()
        const layoutSlide: SlideData = { id: slideId }
        idMap.set(id, slideId)

        const tempSlide = tempSlides[id]
        if (!tempSlide) return layoutSlide

        if (tempSlide.disabled) layoutSlide.disabled = true

        // a slide without its own transition uses the one of the presentation
        const transition = tempSlide.transition || presentationTransition
        if (transition) layoutSlide.transition = transition
        if (tempSlide.mediaTransition) layoutSlide.mediaTransition = tempSlide.mediaTransition

        if (tempSlide.media) {
            const path = tempSlide.media
            const mediaId = getMediaId(path)
            media[mediaId] = { name: getFileName(path), path, type: getMediaType(getExtension(path)) }
            if (tempSlide.mediaLoop !== undefined) media[mediaId].loop = tempSlide.mediaLoop
            layoutSlide.background = mediaId
        }

        if (tempSlide.audio?.length) {
            layoutSlide.audio = tempSlide.audio.map((path: string) => {
                const audioId = getMediaId(path)
                media[audioId] = { name: getFileName(path), path, type: "audio" }
                return audioId
            })
        }

        const slide: Slide = {
            group: null,
            color: null,
            settings: tempSlide.backgroundColor ? { color: tempSlide.backgroundColor } : {},
            notes: "",
            items: convertAllItems(tempSlide.items, tempSlide.fit)
        }

        if (isParent) {
            const group = name || tempSlide.name || ""
            const globalGroup = getGlobalGroup(group)
            slide.color = color || ""
            slide.group = group
            if (globalGroup) slide.globalGroup = globalGroup
        }

        slides[slideId] = slide
        tempLayouts[id] = layoutSlide
        return layoutSlide
    }

    const timeline = buildTimeline(song.timeline?.cues || [], layouts, slides, idMap)
    if (timeline) layouts[0].timeline = timeline

    return { slides, layouts, media }
}

function buildTimeline(cues: any[], layouts: any[], slides: Record<string, Slide>, idMap: Map<string, string>): Timeline | null {
    if (!cues.length || !layouts[0]) return null

    const slideIndexMap: string[] = []
    layouts[0].slides.forEach((slide: SlideData) => {
        slideIndexMap.push(slide.id)
        if (slides[slide.id].children) slideIndexMap.push(...(slides[slide.id].children || []))
    })

    let currentIndex = -1
    const actions = cues
        .map((cue) => {
            const id = idMap.get(cue.cueId?.string) || cue.cueId?.string
            if (!id) return null

            // Prefer the next occurrence at or after the current playhead so that
            // repeated slides on the timeline stay in order.
            let slideIndex = slideIndexMap.findIndex((slideId, i) => slideId === id && i >= currentIndex)
            if (slideIndex === -1) slideIndex = slideIndexMap.findIndex((slideId) => slideId === id)
            currentIndex = slideIndex

            return {
                id: uid(6),
                time: (cue.triggerTime || 0) * 1000,
                name: cue.name || "",
                type: "slide",
                data: {
                    id,
                    index: slideIndex > -1 ? slideIndex : undefined
                }
            }
        })
        .filter(Boolean)

    return { actions } as Timeline
}

function convertAllItems(elements: ReturnType<typeof getItem>[], fit: SlideFit): Item[] {
    // ProPresenter lists the front element first, here the last item is in front
    const items = [...elements].reverse().flatMap((element) => convertItems(element, fit))
    // placeholders of PowerPoint that were never filled in
    const filled = items.filter((item) => !isBlankItem(item))
    return filled.length ? filled : items
}

function convertItems(item: ReturnType<typeof getItem>, fit: SlideFit): Item[] {
    return convertElement(item, fit, DEFAULT_ITEM_STYLE, () => {
        const { lines, style } = buildStyledLines({ rtf: item.rtf, pro7Text: item.element.text, lookup: fontLookup, scale: fit.scale })
        if (item.rtf && style.fontName && style.fontFound === false) missingFonts.add(style.fontName)

        const text: Partial<Item> & { lines: Line[] } = { lines }
        if (style.itemAlign) text.align = style.itemAlign
        if (style.textFit) text.textFit = style.textFit
        return text
    })
}

function getArrangements(arrangements: any): any[] {
    if (!Array.isArray(arrangements)) return []

    return arrangements
        .map((arr) => ({
            id: arr.uuid?.string || "",
            name: arr.name,
            groups: arr.groupIdentifiers?.map((a: any) => a.string) || []
        }))
        .filter((a) => a.groups.length)
}

function getGroups(cueGroups: any): Record<string, any> {
    if (!Array.isArray(cueGroups)) return {}

    const newGroups: Record<string, any> = {}
    cueGroups.forEach(({ group, cueIdentifiers }: any) => {
        newGroups[group.uuid.string] = {
            name: group.name,
            color: getColorValue(group.color),
            slides: cueIdentifiers?.map((a: any) => a.string) || []
        }
    })

    return newGroups
}

function getSlides(cues: any): Record<string, any> {
    const slides: Record<string, any> = {}
    if (!Array.isArray(cues)) return slides

    cues.forEach((slide: any) => {
        const presentation = slide.actions?.find((a: any) => a.slide?.presentation)?.slide?.presentation || {}
        const baseSlide = presentation.baseSlide || {}

        const mediaActions = (slide.actions || []).filter((a: any) => a.media?.element?.url && a.isEnabled !== false)
        const visual = mediaActions.find((a: any) => !isProAudioAction(a))
        const audio = mediaActions
            .filter(isProAudioAction)
            .map((a: any) => proURLToPath(a.media.element.url))
            .filter(Boolean)

        slides[slide.uuid.string] = {
            name: slide.name,
            disabled: !slide.isEnabled,
            media: visual ? proURLToPath(visual.media.element.url) : "",
            mediaLoop: visual ? getVideoLoop(visual.media) : undefined,
            audio,
            backgroundColor: baseSlide.drawsBackgroundColor ? getColorValue(baseSlide.backgroundColor || {}) : "",
            transition: getProPresenterTransition(presentation.transition),
            mediaTransition: visual ? getProPresenterTransition(visual.media.transition) : null,
            fit: getSlideFit(baseSlide.size),
            items: baseSlide.elements?.map(getItem) || []
        }
    })

    return slides
}

const AUDIO_EXTENSIONS = ["mp3", "wav", "m4a", "aac", "flac", "ogg", "aif", "aiff", "wma"]

// ProPresenter writes an empty `audio: {}` on the action for every media kind,
// so the kind comes from the media element itself (then the file extension)
export function getProMediaKind(media: any): "audio" | "image" | "video" {
    const element = media?.element || media || {}
    if (element.audio) return "audio"
    if (element.image) return "image"
    if (element.video || element.liveVideo) return "video"
    const path = proURLToPath(element.url) || ""
    const ext = getExtension(path).toLowerCase()
    if (AUDIO_EXTENSIONS.includes(ext)) return "audio"
    return getMediaType(ext) === "image" ? "image" : "video"
}

function isProAudioAction(action: any): boolean {
    return getProMediaKind(action.media) === "audio"
}

function getVideoLoop(media: any): boolean | undefined {
    const behavior = media.video?.playbackBehavior
    if (behavior === undefined) return undefined
    return behavior !== 0 && behavior !== "PLAYBACK_BEHAVIOR_STOP"
}

const PRO_ROOT_FOLDERS: Record<string, string> = {
    ROOT_USER_HOME: "",
    ROOT_USER_DOCUMENTS: "Documents",
    ROOT_USER_DOWNLOADS: "Downloads",
    ROOT_USER_MUSIC: "Music",
    ROOT_USER_PICTURES: "Pictures",
    ROOT_USER_VIDEOS: "Movies",
    ROOT_USER_DESKTOP: "Desktop"
}

// ProPresenter stores media as a file:// URL (percent-encoded), sometimes with a path relative to a known folder
export function proURLToPath(url: any): string {
    if (!url) return ""
    const absolute: string = url.absoluteString || ""
    if (absolute.startsWith("file://")) {
        let path = absolute.slice("file://".length)
        if (path.startsWith("localhost/")) path = path.slice("localhost".length)
        try {
            path = decodeURIComponent(path)
        } catch {
            // keep the raw path if it is not valid percent-encoding
        }
        // Windows: file:///C:/...
        if (/^\/[a-z]:\//i.test(path)) path = path.slice(1).replace(/\//g, "\\")
        return path
    }
    if (absolute) return absolute

    const local = url.local
    const relative: string = local?.path || url.relativePath || ""
    if (!relative) return ""
    const root = typeof local?.root === "string" ? local.root : ""
    const home: string = (globalThis as any).process?.env?.HOME || ""
    if (root in PRO_ROOT_FOLDERS && home) return [home, PRO_ROOT_FOLDERS[root], relative].filter(Boolean).join("/")
    return relative
}

function getItem(item: any) {
    // an image or video placed on the slide is an element filled with media
    const fill = item.element.fill
    const media = fill?.media?.url && fill.enable !== false ? proURLToPath(fill.media.url) : ""

    return {
        element: item.element,
        media,
        isVideo: !!media && getProMediaKind(fill.media) === "video",
        rtf: item.element.text?.rtfData ? decodeBase64Chars(item.element.text.rtfData) : ""
    }
}

// ProPresenter colors are 0-1 floats (a missing channel is 0)
function getColorValue(color: { red: number; green: number; blue: number; alpha: number }): string {
    return proColorToCSS(color)
}
