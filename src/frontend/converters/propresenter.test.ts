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

const { convertProToSlides } = await import("./propresenter")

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
})
