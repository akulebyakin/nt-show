import { join } from "path"
import { describe, expect, it } from "vitest"
import type { Show } from "../../../types/Show"
import { buildRTF, cssColorToRGBA, getTextStyle, showToPresentation } from "./proExport"
import { decodePro, encodeShowToPro } from "./proEncode"

const PROTO = join(__dirname, "..", "..", "..", "..", "public", "proto", "presentation.proto")

function line(text: string, style = "font-size: 90px;font-family: Montserrat;color: #ffd166;font-weight: 700;") {
    return { align: "text-align: center;", text: [{ value: text, style }] }
}

const show: Show = {
    name: "Благодать Твоя",
    category: "song",
    settings: { activeLayout: "layout1", template: null },
    timestamps: { created: 1, modified: 1_700_000_000_000, used: null },
    meta: { title: "Благодать Твоя", author: "Автор", CCLI: "1234567", year: "2024", key: "G" },
    media: { bg1: { path: "/Users/test/Media/Фон.mp4", type: "video" } },
    slides: {
        v1: { group: "Куплет 1", color: "#3a67d6", globalGroup: "verse", settings: {}, notes: "Тихо", items: [{ style: "left:100px;top:200px;width:1720px;height:680px;", lines: [line("Ты нашёл меня в пути,"), line("когда я был один")] }], children: ["v1b"] },
        v1b: { group: null, color: null, settings: {}, notes: "", items: [{ style: "left:100px;top:200px;width:1720px;height:680px;", lines: [line("Ты зажёг во мне огонь")] }] },
        c: { group: "", color: null, globalGroup: "chorus", settings: {}, notes: "", items: [{ style: "", lines: [line("Благодать Твоя {ведёт} меня домой")] }] }
    },
    layouts: {
        layout1: { name: "Основная", notes: "", slides: [{ id: "v1", background: "bg1" }, { id: "c" }, { id: "v1" }, { id: "c" }] },
        layout2: { name: "Короткая", notes: "", slides: [{ id: "c" }] }
    }
} as any

describe("ProPresenter 7 export", () => {
    it("parses CSS colors", () => {
        expect(cssColorToRGBA("#ff0000")).toEqual({ red: 1, green: 0, blue: 0, alpha: 1 })
        expect(cssColorToRGBA("rgb(0 255 0 / 0.5)")).toMatchObject({ green: 1, alpha: 0.5 })
        expect(cssColorToRGBA("rgba(0, 0, 255, 1)")).toMatchObject({ blue: 1 })
    })

    it("reads text style from FreeShow items", () => {
        const style = getTextStyle(show.slides.v1.items[0])
        expect(style).toMatchObject({ family: "Montserrat", fontName: "Montserrat-Bold", size: 90, bold: true, align: "center" })
    })

    it("writes unicode-escaped RTF", () => {
        const rtf = buildRTF(["Привет {мир}"], getTextStyle(show.slides.v1.items[0]))
        expect(rtf.startsWith("{\\rtf1")).toBe(true)
        expect(rtf).toContain("\\u1055 ")
        // no fallback character after \\uN, else readers drop the space or comma after a Cyrillic letter
        expect(rtf).toContain("\\uc0")
        expect(rtf).toContain("\\{")
        expect(rtf).toContain("\\fs180")
    })

    it("keeps media of groups from the 'all groups' layout without making it an arrangement", () => {
        const withPool = {
            ...show,
            slides: { ...show.slides, x: { group: "Intro", color: null, settings: {}, notes: "", items: [] } },
            layouts: { ...show.layouts, pool: { name: "All groups", notes: "", allGroups: true, slides: [{ id: "v1" }, { id: "c" }, { id: "x", background: "bg1" }] } }
        } as any
        const p = showToPresentation(withPool, "show1")
        expect(p.arrangements.map((a: any) => a.name)).toEqual(["Основная", "Короткая"])
        const intro = p.cueGroups.find((g: any) => g.group.name === "Intro")!
        const introCue = p.cues.find((c: any) => c.uuid.string === intro.cueIdentifiers[0].string)
        expect(introCue.actions.some((a: any) => a.media)).toBe(true)
        // the first verse keeps its background from the main layout
        const verseCue = p.cues.find((c: any) => c.uuid.string === p.cueGroups[0].cueIdentifiers[0].string)
        expect(verseCue.actions.some((a: any) => a.media)).toBe(true)
    })

    it("maps groups, slides and arrangements", () => {
        const p = showToPresentation(show, "show1")
        expect(p.cueGroups.map((g) => g.group.name)).toEqual(["Куплет 1", "Chorus"])
        expect(p.cueGroups[0].cueIdentifiers).toHaveLength(2) // parent + child
        expect(p.cues).toHaveLength(3)
        expect(p.arrangements.map((a) => a.name)).toEqual(["Основная", "Короткая"])
        expect(p.arrangements[0].groupIdentifiers).toHaveLength(4)
        expect(p.selectedArrangement).toEqual(p.arrangements[0].uuid)
        // stable ids
        expect(showToPresentation(show, "show1").uuid).toEqual(p.uuid)
    })

    it("keeps the show's own group order, not the arrangement order", () => {
        const reordered = { ...show, layouts: { layout1: { name: "", notes: "", slides: [{ id: "c" }, { id: "v1" }] } } } as any
        expect(showToPresentation(reordered, "show1").cueGroups.map((g) => g.group.name)).toEqual(["Куплет 1", "Chorus"])
    })

    it("exports images, videos and audio, child slides keep their own media", () => {
        const withMedia = {
            ...show,
            media: { ...show.media, img: { path: "/m/Фон #1.jpg" }, snd: { path: "/m/click.mp3", type: "audio" } },
            layouts: { layout1: { name: "", notes: "", slides: [{ id: "v1", background: "img", children: { v1b: { background: "bg1", audio: ["snd"] } } }, { id: "c" }] } }
        } as any
        const p = showToPresentation(withMedia, "show1")
        const mediaOf = (cue: any) => cue.actions.filter((a: any) => a.media).map((a: any) => a.media)
        const [parent, child, chorus] = p.cues.map(mediaOf)
        expect(parent).toHaveLength(1)
        expect(parent[0].image).toEqual({})
        // ProPresenter reads the kind from the media element
        expect(parent[0].element.image).toEqual({})
        expect(child[1].element.audio).toEqual({})
        expect(parent[0].element.url.absoluteString).toBe("file:///m/%D0%A4%D0%BE%D0%BD%20%231.jpg")
        expect(child.map((m: any) => Object.keys(m).find((k) => ["image", "video", "audio"].includes(k)))).toEqual(["video", "audio"])
        expect(chorus).toHaveLength(0)
    })

    it("keeps media kinds through the binary format", async () => {
        const withAudio = { ...show, media: { ...show.media, snd: { path: "/m/click.mp3", type: "audio" } }, layouts: { layout1: { name: "", notes: "", slides: [{ id: "v1", background: "bg1", audio: ["snd"] }] } } } as any
        const decoded: any = await decodePro(await encodeShowToPro(withAudio, "show1", PROTO), PROTO)
        const media = decoded.cues[0].actions.filter((a: any) => a.media).map((a: any) => a.media)
        expect(media[0].video).toBeDefined()
        expect(media[1].audio).toBeDefined()
        expect(media[1].element.url.absoluteString).toBe("file:///m/click.mp3")
    })

    it("round-trips through the binary .pro format", async () => {
        const buffer = await encodeShowToPro(show, "show1", PROTO)
        expect(buffer.length).toBeGreaterThan(500)

        const decoded = await decodePro(buffer, PROTO)
        expect(decoded.name).toBe("Благодать Твоя")
        expect(decoded.applicationInfo.application).toBe(1)
        expect(decoded.cueGroups).toHaveLength(2)
        expect(decoded.cueGroups[0].group.color.blue).toBeCloseTo(0xd6 / 255, 2)
        expect(decoded.ccli).toMatchObject({ songNumber: 1234567, copyrightYear: 2024, author: "Автор" })
        expect(decoded.musicKey).toBe("G")

        const firstCue = decoded.cues[0]
        const slideAction = firstCue.actions.find((a: any) => a.slide)
        const element = slideAction.slide.presentation.baseSlide.elements[0].element
        expect(element.bounds).toMatchObject({ origin: { x: 100, y: 200 }, size: { width: 1720, height: 680 } })
        expect(element.text.attributes.font).toMatchObject({ name: "Montserrat-Bold", size: 90 })

        const rtf = Buffer.from(element.text.rtfData, "base64").toString("utf8")
        const unescaped = rtf.replace(/\\u(-?\d+) /g, (_m, n) => String.fromCharCode(Number(n) < 0 ? Number(n) + 0x10000 : Number(n)))
        expect(unescaped).toContain("Ты нашёл меня в пути,")
        expect(unescaped).toContain("когда я был один")

        const media = firstCue.actions.find((a: any) => a.media)
        expect(media.media.element.url.absoluteString).toBe("file:///Users/test/Media/%D0%A4%D0%BE%D0%BD.mp4")

        const notes = Buffer.from(slideAction.slide.presentation.notes.rtfData, "base64").toString("utf8")
        expect(notes).toContain("\\u1058 ")
    })

    it("exports an image placed on a slide as an element filled with it", () => {
        const withImage = { ...show, slides: { ...show.slides, c: { ...show.slides.c, items: [{ type: "media", src: "/m/logo.png", style: "left:10px;top:20px;width:300px;height:200px;" }, ...show.slides.c.items] } } } as any
        const chorus = showToPresentation(withImage, "show1").cues[2]
        const elements = chorus.actions[0].slide.presentation.baseSlide.elements
        expect(elements).toHaveLength(2)
        expect(elements[1].element.fill).toMatchObject({ enable: true, media: { url: { absoluteString: "file:///m/logo.png" }, image: {} } })
    })

    it("exports videos on a slide, and how pictures and boxes look", async () => {
        const place = "left:10px;top:20px;width:300px;height:200px;"
        const items = [
            { type: "media", src: "/m/intro.mp4", loop: false, fit: "cover", style: place },
            { type: "media", src: "/m/logo.png", flipped: true, style: `${place}transform:rotate(-15deg);opacity:0.5;` },
            { ...show.slides.c.items[0], style: `${place}background-color:#ff0000;` }
        ]
        const buffer = await encodeShowToPro({ ...show, slides: { ...show.slides, c: { ...show.slides.c, items } } } as any, "show1", PROTO)
        // the front element comes first
        const [box, image, video] = (await decodePro(buffer, PROTO)).cues[2].actions[0].slide.presentation.baseSlide.elements.map((e: any) => e.element)
        expect(video.fill.media.video).toMatchObject({ drawing: { scaleBehavior: 1 }, transport: {} })
        expect(image).toMatchObject({ rotation: -15, opacity: 0.5, fill: { media: { image: { drawing: { flippedHorizontally: true } } } } })
        expect(box.fill).toMatchObject({ enable: true, color: { red: 1, alpha: 1 } })
    })
})
