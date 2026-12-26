import fs from "fs"
import os from "os"
import path from "path"
import { afterAll, describe, expect, it } from "vitest"
import type { Show } from "../../../types/Show"
import { buildProPlaylist, writeProPlaylist } from "./proPlaylistExport"
import { readProPlaylist } from "./proImport"

const PROTO_DIR = path.join(__dirname, "..", "..", "..", "..", "public", "proto")
const PROTO = path.join(PROTO_DIR, "presentation.proto")
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nt-pro-playlist-"))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

function song(name: string, background = ""): Show {
    return {
        name,
        category: null,
        settings: { activeLayout: "full", template: null },
        timestamps: { created: 1, modified: 1, used: null },
        meta: {},
        media: background ? { bg: { path: background, type: "image" } } : {},
        slides: { v: { group: "Verse", color: null, settings: {}, notes: "", items: [{ style: "", lines: [{ align: "", text: [{ value: "Строка", style: "" }] }] }] } },
        layouts: { full: { name: "Full", notes: "", slides: [{ id: "v", ...(background ? { background: "bg" } : {}) }] }, short: { name: "Short", notes: "", slides: [{ id: "v" }] } }
    } as any
}

describe("ProPresenter playlist export", () => {
    const background = path.join(tmp, "original", "Зимний фон.jpg")
    const video = path.join(tmp, "original", "Ролик.mp4")
    fs.mkdirSync(path.dirname(background))
    fs.writeFileSync(background, "picture")
    fs.writeFileSync(video, "video")

    const input = {
        name: "Воскресенье",
        shows: { a: song("Благодать", "/another/computer/Зимний фон.jpg"), b: song("благодать") },
        items: [{ id: "s1", type: "section", name: "Поклонение", color: "#ff0000" }, { id: "a", layout: "short" }, { id: "b" }, { id: "a" }, { id: video, type: "video", name: "Ролик" }, { id: "cam", type: "camera", name: "Камера" }] as any[],
        includeMedia: true,
        resolvedPaths: { "/another/computer/Зимний фон.jpg": background }
    }

    it("comes back with the same order, songs, arrangements and media", async () => {
        const entries = await buildProPlaylist(input, PROTO)
        // one file for a song that is used twice, and names that a Mac can tell apart
        expect(entries.map((a) => a.name).filter((a) => a.endsWith(".pro"))).toEqual(["Благодать.pro", "благодать 2.pro"])

        const file = path.join(tmp, "Воскресенье.proPlaylist")
        await writeProPlaylist(entries, file)

        // as if on another computer
        fs.renameSync(path.dirname(background), path.join(tmp, "moved"))
        const unpacked = path.join(tmp, "imports")
        const result = await readProPlaylist(file, PROTO_DIR, unpacked)

        const playlist = result!.playlist.rootNode.playlists.playlists[0]
        const items = playlist.items.items
        expect(playlist.name).toBe("Воскресенье")
        expect(items.map((a: any) => a.name)).toEqual(["Поклонение", "Благодать", "благодать", "Благодать", "Ролик"])
        expect(items[0].header.color.red).toBe(1)
        expect(result!.missing).toEqual([])

        const first = result!.presentations[items[1].uuid.string].content
        const used = (item: any) => first.arrangements.find((a: any) => a.uuid.string === item.presentation.arrangement.string).name
        expect([used(items[1]), used(items[3])]).toEqual(["Short", "Full"])

        const url = first.cues[0].actions.find((a: any) => a.media).media.element.url.absoluteString
        const unpackedBackground = path.join(unpacked, "Воскресенье", "Зимний фон.jpg")
        expect(decodeURIComponent(url).endsWith(unpackedBackground.replace(/\\/g, "/"))).toBe(true)
        expect(fs.readFileSync(unpackedBackground, "utf8")).toBe("picture")
        expect(fs.readFileSync(path.join(unpacked, "Воскресенье", "Ролик.mp4"), "utf8")).toBe("video")
        expect(items[4].cue.actions[0].media.element.video).toBeDefined()
    })

    it("leaves the media out when asked", async () => {
        const entries = await buildProPlaylist({ ...input, includeMedia: false }, PROTO)
        expect(entries.map((a) => a.name)).toEqual(["data", "Благодать.pro", "благодать 2.pro"])
    })
})
