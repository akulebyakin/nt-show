import { describe, expect, it, vi } from "vitest"

// the converter's UI dependencies are not needed for the slide conversion itself
vi.mock("../utils/language", () => ({ translateText: (t: string) => t }))
vi.mock("./../stores", () => ({ activePopup: {}, alertMessage: {}, groups: {}, shows: {} }))
vi.mock("./../classes/Show", () => ({ ShowObj: class {} }))
vi.mock("./importHelpers", () => ({ createCategory: () => "", setTempShows: () => {} }))
vi.mock("../components/helpers/media", () => ({ getExtension: (p: string) => p.split(".").pop(), getFileName: (p: string) => p, getMediaType: () => "video" }))
vi.mock("./xml", () => ({ xml2json: () => ({}) }))
vi.mock("../components/edit/scripts/itemHelpers", () => ({ DEFAULT_ITEM_STYLE: "" }))
vi.mock("../components/helpers/show", () => ({ checkName: (n: string) => n, getGlobalGroup: () => "", initializeMetadata: () => ({}), newSlide: () => ({}) }))

const { convertProToSlides, proURLToPath } = await import("./propresenter")

const uuid = (string: string) => ({ string })
const cue = (id: string) => ({ uuid: uuid(id), actions: [{ slide: { presentation: { baseSlide: { elements: [] } } } }] })
const group = (id: string, name: string, cues: string[]) => ({ group: { uuid: uuid(id), name }, cueIdentifiers: cues.map(uuid) })

describe("ProPresenter 7 import", () => {
    it("keeps the document's group order and groups that no arrangement uses", () => {
        const song = {
            cues: ["a", "b", "c", "d"].map(cue),
            cueGroups: [group("g1", "Verse 1", ["a"]), group("g2", "Pre-Chorus", ["b"]), group("g3", "Chorus", ["c", "d"])],
            arrangements: [{ name: "Main", groupIdentifiers: [uuid("g1"), uuid("g3"), uuid("g1")] }]
        }
        const { slides, layouts } = convertProToSlides(song)
        const groups = Object.values(slides).filter((s) => s.group !== null)
        expect(groups.map((s) => s.group)).toEqual(["Verse 1", "Pre-Chorus", "Chorus"])
        expect(groups[2].children).toHaveLength(1)
        expect(layouts[0].slides.map((s: any) => slides[s.id].group)).toEqual(["Verse 1", "Chorus", "Verse 1"])
    })

    it("decodes ProPresenter media URLs to file paths", () => {
        expect(proURLToPath({ absoluteString: "file:///Users/a/Movies/%D0%A4%D0%BE%D0%BD%20%231.mp4" })).toBe("/Users/a/Movies/Фон #1.mp4")
        expect(proURLToPath({ absoluteString: "file:///C:/Media/bg%20one.png" })).toBe("C:\\Media\\bg one.png")
        expect(proURLToPath({ relativePath: "Media/x.jpg" })).toBe("Media/x.jpg")
        expect(proURLToPath(null)).toBe("")
    })

    it("imports background images and videos, and audio as slide sound", () => {
        const media = (url: string, extra: any = {}) => ({ isEnabled: true, media: { element: { url: { absoluteString: url } }, ...extra } })
        const withMedia = (id: string, actions: any[]) => ({ ...cue(id), actions: [...cue(id).actions, ...actions] })
        const song = {
            cues: [withMedia("a", [media("file:///m/bg.jpg", { image: {} })]), withMedia("b", [media("file:///m/loop.mp4", { video: { playbackBehavior: "PLAYBACK_BEHAVIOR_LOOP" } }), media("file:///m/click.mp3", { audio: {} })]), withMedia("c", [media("file:///m/bg.jpg", { image: {} })])],
            cueGroups: [group("g1", "Verse", ["a", "b"]), group("g2", "Chorus", ["c"])],
            arrangements: []
        }
        const { slides, layouts, media: showMedia } = convertProToSlides(song)
        const layoutSlides = layouts[0].slides
        const parentA = layoutSlides[0]
        expect(showMedia![parentA.background!].path).toBe("/m/bg.jpg")
        // the same file is one media entry
        expect(showMedia![layoutSlides[1].background!]).toBe(showMedia![parentA.background!])
        const all = Object.values(showMedia!) as any[]
        expect(all.find((m) => m.path === "/m/loop.mp4")).toMatchObject({ loop: true })
        expect(all.find((m) => m.path === "/m/click.mp3")).toMatchObject({ type: "audio" })
        expect(Object.keys(slides)).toHaveLength(3)
        // the second slide of the group keeps its own video and sound
        const childId = slides[parentA.id].children![0]
        const childData = parentA.children![childId]
        expect(showMedia![childData.background].path).toBe("/m/loop.mp4")
        expect(showMedia![childData.audio[0]].path).toBe("/m/click.mp3")
    })
})
