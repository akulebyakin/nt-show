import { describe, expect, it, vi } from "vitest"

vi.mock("../../IPC/main", () => ({ requestMain: vi.fn(), sendMain: vi.fn() }))
vi.mock("./media", () => ({ fromCloud: (a: any) => a, toCloudDoc: (a: any) => a }))
vi.mock("./library", () => ({ updateLibrary: vi.fn() }))
vi.mock("../save", () => ({ save: vi.fn() }))
vi.mock("../common", () => ({ newToast: vi.fn() }))
vi.mock("../../components/helpers/setShow", () => ({ loadShows: vi.fn(), setShow: vi.fn() }))
vi.mock("../../converters/importHelpers", () => ({ fixShowIssues: (s: any) => s }))

describe("NT Cloud service mode", async () => {
    const { outputs, showsCache } = await import("../../stores")
    const { _internal } = await import("./client")

    showsCache.set({
        song: {
            name: "Song",
            settings: { activeLayout: "L", template: null },
            slides: { a: { group: "V", children: ["a2"] }, a2: {}, b: { group: "C" } },
            layouts: { L: { name: "", slides: [{ id: "a" }, { id: "b" }] } }
        }
    } as any)

    it("flattens child slides like the output index", () => {
        const show: any = { layouts: { L: { slides: [{ id: "a" }, { id: "b" }] } }, slides: { a: { children: ["a2"] } } }
        expect(_internal.flatLayout(show, "L")).toEqual(["a", "a2", "b"])
    })

    it("holds changes to the live slide and its layout, passes the rest", () => {
        outputs.set({ out1: { enabled: true, out: { slide: { id: "song", layout: "L", index: 1 } } } } as any)
        const ops = [
            { p: ["slides", "a2"], v: { text: "new" } },
            { p: ["slides", "b"], v: { group: "C2" } },
            { p: ["layouts", "L"], v: { slides: [] } },
            { p: ["name"], v: "Song 2" }
        ]
        const held = _internal.holdLiveOps("song", ops)
        expect(held.map((op) => op.p.join("/"))).toEqual(["slides/a2", "layouts/L"])
        expect(_internal.heldOps.get("song")?.length).toBe(2)

        expect(_internal.holdLiveOps("other", ops)).toEqual([])
    })

    it("does nothing when no output shows the song", () => {
        outputs.set({ out1: { enabled: true, out: { slide: null } } } as any)
        expect(_internal.holdLiveOps("song", [{ p: ["slides", "a"], v: {} }])).toEqual([])
    })
})
