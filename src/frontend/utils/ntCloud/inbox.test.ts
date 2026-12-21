import { get } from "svelte/store"
import { describe, expect, it, vi } from "vitest"

const ipc = vi.hoisted(() => ({ requestMain: vi.fn(), sendMain: vi.fn() }))
vi.mock("../../IPC/main", () => ipc)

describe("NT Cloud inbox", async () => {
    const { Main } = await import("../../../types/IPC/Main")
    const { activePopup, activeShow, projects, shows, showsCache } = await import("../../stores")
    const { checkInbox } = await import("./inbox")

    const item = { id: "11111111-2222-3333-4444-555555555555", sha: "a".repeat(64), name: "Великий Бог.pro", format: "pro", size: 10, playlistId: "sunday", playlistName: "Воскресенье" }

    function setup(importer: (paths: string[]) => void) {
        vi.clearAllMocks()
        shows.set({ old: { name: "Old" } } as any)
        showsCache.set({})
        projects.set({ sunday: { name: "Воскресенье", shows: [{ id: "old" }] }, open: { name: "Open", shows: [] } } as any)
        activeShow.set({ id: "old" } as any)
        activePopup.set(null)
        ipc.requestMain.mockImplementation(async (id: string, value: any) => {
            if (id === Main.NT_MEDIA_STATUS) return { folder: "/data/nt-cloud-files" }
            if (id === Main.NT_MEDIA_DOWNLOAD) return value.path === `/data/nt-cloud-files/${item.sha}/Великий Бог.pro` ? { ok: true } : { ok: false }
        })
        ipc.sendMain.mockImplementation((id: string, value: any) => {
            if (id === Main.IMPORT_FILES) importer(value.paths)
        })

        const calls: { path: string; body?: any }[] = []
        const api = vi.fn(async (path: string, init: RequestInit = {}) => {
            calls.push({ path, body: init.body ? JSON.parse(String(init.body)) : undefined })
            if (path === "/api/inbox") return calls.filter((c) => c.path === "/api/inbox").length === 1 ? { items: [item] } : { items: [] }
            return { ok: true }
        }) as any
        return { api, calls }
    }

    it("imports a file, adds the song to the chosen playlist only and reports back", async () => {
        const { api, calls } = setup((paths) => {
            expect(paths).toEqual([`/data/nt-cloud-files/${item.sha}/Великий Бог.pro`])
            // like an import with the "open" playlist selected: added there and opened
            setTimeout(() => {
                shows.update((a) => ({ ...a, song: { name: "Великий Бог" } }) as any)
                showsCache.update((a) => ({ ...a, song: { name: "Великий Бог", slides: { a: {}, b: {}, c: {} } } }) as any)
                projects.update((a) => {
                    a.open.shows.push({ id: "song" } as any)
                    return a
                })
                activeShow.set({ id: "song" } as any)
                activePopup.set("alert")
            }, 100)
        })

        await checkInbox(api, { url: "https://cloud", token: "t", mediaSync: true })

        expect(calls.map((c) => c.path)).toEqual(["/api/inbox", `/api/inbox/${item.id}/claim`, `/api/inbox/${item.id}/done`, "/api/inbox"])
        expect(calls[2].body).toEqual({ ok: true, shows: [{ name: "Великий Бог", slides: 3 }], playlist: "Воскресенье", playlists: [] })
        expect(get(projects).sunday.shows.map((s) => s.id)).toEqual(["old", "song"])
        expect(get(projects).open.shows).toEqual([])
        expect(get(activeShow)?.id).toBe("old")
        expect(get(activePopup)).toBe(null)
    }, 20000)

    it("reports when the importer made nothing", async () => {
        vi.useFakeTimers()
        const { api, calls } = setup(() => null)
        const done = checkInbox(api, { url: "https://cloud", token: "t", mediaSync: true })
        await vi.advanceTimersByTimeAsync(6 * 60 * 1000)
        await done
        vi.useRealTimers()
        expect(calls[2].body).toEqual({ ok: false, error: "nothing" })
    })

    it("doesn't import pictures of a PDF when media sync is off", async () => {
        const { api, calls } = setup(() => null)
        const pdf = { ...item, format: "pdf", name: "Слайды.pdf" }
        api.mockImplementation(async (path: string, init: RequestInit = {}) => {
            calls.push({ path, body: init.body ? JSON.parse(String(init.body)) : undefined })
            if (path === "/api/inbox") return calls.length === 1 ? { items: [pdf] } : { items: [] }
            return { ok: true }
        })
        await checkInbox(api, { url: "https://cloud", token: "t", mediaSync: false })
        expect(calls[2].body).toEqual({ ok: false, error: "media_off" })
        expect(ipc.sendMain).not.toHaveBeenCalledWith(Main.IMPORT_FILES, expect.anything())
    })

    it("leaves a file that another computer took", async () => {
        const { api, calls } = setup(() => null)
        api.mockImplementation(async (path: string) => {
            calls.push({ path })
            if (path === "/api/inbox") return calls.length === 1 ? { items: [item] } : { items: [] }
            throw new Error("Another computer is importing this file")
        })
        await checkInbox(api, { url: "https://cloud", token: "t", mediaSync: true })
        expect(calls.map((c) => c.path)).toEqual(["/api/inbox", `/api/inbox/${item.id}/claim`])
    })
})
