import { describe, expect, it, vi } from "vitest"

// the converter's UI dependencies are not needed for the slide conversion itself
vi.mock("../utils/language", () => ({ translateText: (t: string) => t }))
vi.mock("../components/helpers/history", () => ({ history: () => {} }))
vi.mock("../utils/common", () => ({ newToast: () => {} }))
vi.mock("./../stores", () => ({ activePopup: {}, alertMessage: {}, groups: {}, shows: {} }))
vi.mock("./../classes/Show", () => ({ ShowObj: class {} }))
vi.mock("./importHelpers", () => ({ createCategory: () => "", setTempShows: () => {} }))
vi.mock("../components/helpers/media", () => ({ getExtension: (p: string) => p.split(".").pop(), getFileName: (p: string) => p, getMediaType: (ext: string) => (["jpg", "png"].includes(ext) ? "image" : "video") }))
vi.mock("./xml", () => ({ xml2json: () => ({}) }))
vi.mock("../components/edit/scripts/itemHelpers", () => ({ DEFAULT_ITEM_STYLE: "" }))
vi.mock("../components/helpers/show", () => ({ checkName: (n: string) => n, getGlobalGroup: () => "", initializeMetadata: () => ({}), newSlide: () => ({}) }))

const { convertPlaylistToProjects, convertProToSlides, proURLToPath } = await import("./propresenter")

const uuid = (string: string) => ({ string })
const cue = (id: string) => ({ uuid: uuid(id), actions: [{ slide: { presentation: { baseSlide: { elements: [] } } } }] })
const group = (id: string, name: string, cues: string[], color: any = undefined) => ({ group: { uuid: uuid(id), name, color }, cueIdentifiers: cues.map(uuid) })

describe("ProPresenter 7 import", () => {
    it("keeps the document's group order and groups that no arrangement uses", () => {
        const song = {
            cues: ["a", "b", "c", "d"].map(cue),
            cueGroups: [group("g1", "Verse 1", ["a"], { red: 0.788, green: 0.267, blue: 0.227, alpha: 1 }), group("g2", "Pre-Chorus", ["b"]), group("g3", "Chorus", ["c", "d"])],
            arrangements: [{ name: "Main", groupIdentifiers: [uuid("g1"), uuid("g3"), uuid("g1")] }]
        }
        const { slides, layouts } = convertProToSlides(song)
        const groups = Object.values(slides).filter((s) => s.group !== null)
        expect(groups.map((s) => s.group)).toEqual(["Verse 1", "Pre-Chorus", "Chorus"])
        expect(groups[2].children).toHaveLength(1)
        expect(groups[0].color).toBe("#c9443a")
        expect(layouts[0].slides.map((s: any) => slides[s.id].group)).toEqual(["Verse 1", "Chorus", "Verse 1"])
    })

    it("does not turn base64 padding into characters at the end of the text", () => {
        // three lengths in a row cover "", "=" and "=="
        for (const text of ["Holy", "Holy!", "Holy!!"]) {
            const rtfData = btoa(`{\\rtf1\\ansi ${text}}`)
            const slideCue = { uuid: uuid("a"), actions: [{ slide: { presentation: { baseSlide: { elements: [{ element: { text: { rtfData } } }] } } } }] }
            const { slides } = convertProToSlides({ cues: [slideCue], cueGroups: [group("g1", "Verse 1", ["a"])], arrangements: [] })
            expect(JSON.stringify(slides)).toContain(`"value":"${text}"`)
        }
    })

    it("decodes ProPresenter media URLs to file paths", () => {
        expect(proURLToPath({ absoluteString: "file:///Users/a/Movies/%D0%A4%D0%BE%D0%BD%20%231.mp4" })).toBe("/Users/a/Movies/Фон #1.mp4")
        expect(proURLToPath({ absoluteString: "file:///C:/Media/bg%20one.png" })).toBe("C:\\Media\\bg one.png")
        expect(proURLToPath({ relativePath: "Media/x.jpg" })).toBe("Media/x.jpg")
        expect(proURLToPath(null)).toBe("")
    })

    it("imports background images and videos, and audio as slide sound", () => {
        // like real ProPresenter files: an empty `audio: {}` on every media action, the kind on the element
        const media = (url: string, extra: any = {}) => {
            const { video, image, audio } = extra
            return { isEnabled: true, media: { audio: {}, ...(video ? { video } : {}), element: { url: { absoluteString: url }, ...(image ? { image: {} } : {}), ...(video ? { video: {} } : {}), ...(audio ? { audio: {} } : {}) } } }
        }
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
        expect(childData.audio).toHaveLength(1)
        expect(parentA.audio).toBeUndefined()
    })

    it("keeps media of a group that no arrangement uses in an extra layout", () => {
        const withMedia = (id: string, url: string) => ({ ...cue(id), actions: [...cue(id).actions, { isEnabled: true, media: { audio: {}, element: { url: { absoluteString: url }, video: {} } } }] })
        const song = {
            cues: [cue("a"), withMedia("b", "file:///m/intro.mp4")],
            cueGroups: [group("g1", "Verse", ["a"]), group("g2", "Intro video", ["b"])],
            arrangements: [{ name: "Main", groupIdentifiers: [uuid("g1")] }]
        }
        const { slides, layouts, media } = convertProToSlides(song)
        expect(layouts).toHaveLength(2)
        expect(layouts[0].allGroups).toBeUndefined()
        expect(layouts[1].allGroups).toBe(true)
        expect(layouts[1].slides.map((s: any) => slides[s.id].group)).toEqual(["Verse", "Intro video"])
        expect(media![layouts[1].slides[1].background!].path).toBe("/m/intro.mp4")

        // without media no extra layout is added
        const plain = convertProToSlides({ ...song, cues: [cue("a"), cue("b")] })
        expect(plain.layouts).toHaveLength(1)
    })

    it("turns a playlist into a project with sections, songs in their arrangement and media", () => {
        const item = (uuid: string, name: string, data: any) => ({ uuid: { string: uuid }, name, ...data })
        const data = {
            playlist: {
                rootNode: {
                    name: "PLAYLIST",
                    type: "TYPE_ROOT",
                    playlists: {
                        playlists: [
                            {
                                name: "Zimnica",
                                type: "TYPE_GROUP",
                                playlists: {
                                    playlists: [
                                        {
                                            name: "Friday",
                                            items: {
                                                items: [
                                                    item("h", "Worship", { header: { color: { red: 1, green: 0.5, blue: 0, alpha: 1 } } }),
                                                    item("a", "Song A", { presentation: { arrangement: { string: "arr-short" } } }),
                                                    item("b", "Song A again", { presentation: {} }),
                                                    item("v", "Countdown", { cue: { actions: [{ media: { element: { url: { absoluteString: "file:///m/Count%20down.mp4" } }, video: {} } }] } }),
                                                    item("x", "Hidden", { isHidden: true, header: {} }),
                                                    item("p", "Placeholder", { placeholder: {} })
                                                ]
                                            }
                                        }
                                    ]
                                }
                            }
                        ]
                    }
                }
            },
            presentations: { a: { name: "Song A", content: { uuid: { string: "song-a" } } }, b: { name: "Song A", content: { uuid: { string: "song-a" } } } },
            missing: []
        }
        const getShow = vi.fn(() => ({ id: "show-a", arrangementLayouts: { "arr-short": "layout-short" } }))
        const projects = convertPlaylistToProjects(data, "file", getShow)
        expect(projects).toHaveLength(1)
        expect(projects[0].name).toBe("Zimnica / Friday")
        expect(projects[0].shows).toEqual([{ id: expect.any(String), type: "section", name: "Worship", color: "#ff8000" }, { id: "show-a", layout: "layout-short" }, { id: "show-a" }, { id: "/m/Count down.mp4", name: "Countdown", type: "video" }])
    })

    it("imports images placed on a slide as media items", () => {
        const element = (extra: any) => ({ element: { bounds: { origin: { x: 10, y: 20 }, size: { width: 300, height: 200 } }, ...extra } })
        const song = {
            cues: [
                {
                    uuid: uuid("a"),
                    actions: [
                        {
                            slide: {
                                presentation: {
                                    baseSlide: {
                                        elements: [element({ fill: { enable: true, media: { url: { absoluteString: "file:///m/Logo%201.png" }, image: {} } } }), element({ fill: { enable: false, media: { url: { absoluteString: "file:///m/off.png" } } } })]
                                    }
                                }
                            }
                        }
                    ]
                }
            ],
            cueGroups: [group("g1", "Slide", ["a"])],
            arrangements: []
        }
        const { slides } = convertProToSlides(song)
        const items = Object.values(slides)[0].items
        expect(items[0]).toMatchObject({ type: "media", src: "/m/Logo 1.png", style: "left:10px;top:20px;width:300px;height:200px;" })
        // a disabled fill is not an image, and its empty text box is left out
        expect(items.filter((i: any) => i.type === "media")).toHaveLength(1)
    })
    it("keeps the text in front of the picture", () => {
        const bounds = { origin: { x: 0, y: 0 }, size: { width: 1920, height: 1080 } }
        // ProPresenter lists the front element first
        const text = { element: { bounds, text: { rtfData: Buffer.from("{\\rtf1\\ansi Text}").toString("base64") } } }
        const picture = { element: { bounds, fill: { enable: true, media: { url: { absoluteString: "file:///m/bg.png" }, image: {} } } } }
        const song = { cues: [{ uuid: uuid("a"), actions: [{ slide: { presentation: { baseSlide: { elements: [text, picture] } } } }] }], cueGroups: [group("g1", "Slide", ["a"])], arrangements: [] }

        const items = Object.values(convertProToSlides(song).slides)[0].items
        expect(items.map((item: any) => item.type || "text")).toEqual(["media", "text"])
    })
})
