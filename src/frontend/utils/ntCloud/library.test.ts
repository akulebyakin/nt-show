import { get } from "svelte/store"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const ipc = vi.hoisted(() => ({ requestMain: vi.fn(), sendMain: vi.fn(), receiveToMain: vi.fn(() => "id"), destroyMain: vi.fn() }))
vi.mock("../../IPC/main", () => ipc)
vi.mock("../language", () => ({ translateText: () => "Slides" }))
vi.mock("../watchedFolders", async () => ({ changedFolder: (await import("svelte/store")).writable(null) }))
vi.mock("../../components/helpers/media", async () => ({ clearMediaCaches: vi.fn(), getFileName: (a: string) => a.slice(a.lastIndexOf("/") + 1), mediaRefresh: (await import("svelte/store")).writable(0) }))

const storage = new Map<string, string>()
vi.stubGlobal("localStorage", { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) })

const sha = (char: string) => char.repeat(64)
const file = (char: string, name: string, extra = {}) => ({ sha: sha(char), name, size: 10, age: 1e9, usedIn: null, ...extra })

describe("NT Cloud library", async () => {
    const { Main } = await import("../../../types/IPC/Main")
    const { audioFolders, mediaFolders } = await import("../../stores")
    const { ntCloudMedia, fromCloud, setMediaSkip, startMedia, stopMedia, toCloudDoc } = await import("./media")
    const { LIBRARY_FOLDER_ID, sortLibraryFile, startLibrary, stopLibrary, updateLibrary } = await import("./library")

    const connection = { url: "https://cloud", token: "t", churchId: "church" }
    let files: any[] = []
    let added: ("media" | "audio")[] = []
    let onDisk: Set<string>
    const requests = () => ipc.requestMain.mock.calls.filter((a) => a[0] === Main.NT_LIBRARY_ADD).map((a) => a[1])

    async function update() {
        updateLibrary(0)
        await vi.advanceTimersByTimeAsync(3000)
    }

    beforeEach(async () => {
        vi.useFakeTimers()
        vi.clearAllMocks()
        storage.clear()
        mediaFolders.set({})
        audioFolders.set({})
        added = []
        onDisk = new Set()
        ipc.requestMain.mockImplementation(async (id: string, value: any) => {
            if (id === Main.NT_MEDIA_STATUS) return { folder: "/data/nt-cloud-files", size: 0, count: 0 }
            if (id === Main.NT_MEDIA_INFO) return value.paths.filter((a: string) => onDisk.has(a)).map((path: string) => ({ path, size: 10, modified: 1 }))
            if (id === Main.NT_LIBRARY_ADD) {
                const folder = `/data/NT Cloud/church/${value.type}`
                const path = [folder, value.subfolder, value.name].filter(Boolean).join("/")
                onDisk.add(path)
                return { ok: true, folder, file: { path, size: 10, modified: 1 } }
            }
        })
        await startMedia({ ...connection, canSend: true }, true, () => null)
        startLibrary((async () => ({ files: [...files] })) as any, { connection, isEnabled: () => true, addedFolders: () => added, setAddedFolders: (a) => (added = a) })
    })
    afterEach(() => {
        stopLibrary()
        stopMedia()
        setMediaSkip([])
        vi.useRealTimers()
    })

    it("sorts files by what they are and where they are used", () => {
        expect(sortLibraryFile(file("a", "Snow.MP4"))).toEqual({ type: "media", isSlidePicture: false })
        expect(sortLibraryFile(file("a", "Snow.mp4", { usedIn: "show" }))).toEqual({ type: "media", isSlidePicture: false })
        expect(sortLibraryFile(file("a", "image1.jpg", { usedIn: "show" }))).toEqual({ type: "media", isSlidePicture: true })
        expect(sortLibraryFile(file("a", "Sky.jpg", { usedIn: "project" }))).toEqual({ type: "media", isSlidePicture: false })
        expect(sortLibraryFile(file("a", "Song.mp3"))).toEqual({ type: "audio", isSlidePicture: false })
        expect(sortLibraryFile(file("a", "Talk.pptx"))).toBe(null)
        // just sent: the song that uses it may come in a moment
        expect(sortLibraryFile(file("a", "image1.jpg", { age: 1000 }))).toBe("wait")
    })

    it("loads the files, adds the folders and does not load them again", async () => {
        files = [file("a", "Snow.mp4"), file("b", "Song.mp3"), file("c", "Talk.pptx")]
        await update()
        expect(requests().map((a) => [a.type, a.name])).toEqual([
            ["media", "Snow.mp4"],
            ["audio", "Song.mp3"]
        ])
        expect(get(mediaFolders)[LIBRARY_FOLDER_ID]).toMatchObject({ name: "NT Cloud", icon: "cloud", path: "/data/NT Cloud/church/media", cloud: true })
        expect(get(audioFolders)[LIBRARY_FOLDER_ID].path).toBe("/data/NT Cloud/church/audio")
        expect(added).toEqual(["media", "audio"])

        await update()
        expect(requests().length).toBe(2)

        // deleted on the disk: it comes back
        onDisk.delete("/data/NT Cloud/church/media/Snow.mp4")
        await update()
        expect(requests().length).toBe(3)
    })

    it("writes a file of the folder as a cloud file in a song", async () => {
        files = [file("a", "Snow.mp4")]
        await update()
        expect(toCloudDoc({ path: "/data/NT Cloud/church/media/Snow.mp4" }, "show:1")).toEqual({ path: `ntcloud://${sha("a")}/Snow.mp4` })
    })

    it("leaves out the types that are turned off, and loads them when they are turned on again", async () => {
        files = [file("a", "Snow.mp4"), file("b", "Song.mp3")]
        setMediaSkip(["video"])
        await update()
        expect(requests().map((a) => a.name)).toEqual(["Song.mp3"])

        const downloads = () => ipc.requestMain.mock.calls.filter((a) => a[0] === Main.NT_MEDIA_DOWNLOAD).length
        const uploads = () => ipc.requestMain.mock.calls.filter((a) => a[0] === Main.NT_MEDIA_HASH).length
        const cloudDoc = { path: `ntcloud://${sha("c")}/Rain.mp4` }
        const local = fromCloud(cloudDoc)
        toCloudDoc({ path: "/home/me/Own.mp4" }, "show:1")
        onDisk.add("/home/me/Own.mp4")
        await vi.advanceTimersByTimeAsync(5000)
        expect([downloads(), uploads()]).toEqual([0, 0])
        expect(get(ntCloudMedia)).toMatchObject({ toSend: 0, toLoad: 0 })
        // the song itself does not change
        expect(toCloudDoc(local, "show:2")).toEqual(cloudDoc)

        setMediaSkip([])
        await update()
        expect(requests().map((a) => a.name)).toEqual(["Song.mp3", "Snow.mp4"])
        expect(downloads()).toBeGreaterThan(0)
        expect(uploads()).toBeGreaterThan(0)
    })

    it("does not add a folder again that the user removed", async () => {
        files = [file("a", "Snow.mp4")]
        await update()
        mediaFolders.set({})
        files = [...files, file("b", "Rain.mp4")]
        await update()
        expect(requests().length).toBe(2)
        expect(get(mediaFolders)).toEqual({})
    })
})
