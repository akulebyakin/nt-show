import fs from "fs"
import os from "os"
import path from "path"
import protobufjs from "protobufjs"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import yazl from "yazl"
import { encodeShowToPro } from "./proEncode"
import { getResolveContext, readProBundle, readProPlaylist, readProPresentation, resolveURL } from "./proImport"

const PROTO_DIR = path.join(__dirname, "..", "..", "..", "..", "public", "proto")
function compressToZip(entries: { name: string; content: Buffer }[], out: string) {
    return new Promise<void>((resolve) => {
        const zip = new yazl.ZipFile()
        zip.outputStream.pipe(fs.createWriteStream(out)).on("close", () => resolve())
        entries.forEach((e) => zip.addBuffer(e.content, e.name, { compress: false }))
        zip.end()
    })
}

let tmp = ""
let workspace = ""
let home = ""

const song = (name: string, background?: string) =>
    ({
        name,
        settings: { activeLayout: "l1", template: null },
        timestamps: { created: 1, modified: 1, used: null },
        meta: {},
        media: background ? { bg: { path: background } } : {},
        slides: { s1: { group: "Verse", color: "#3a67d6", settings: {}, notes: "", items: [{ style: "", lines: [{ align: "", text: [{ value: "Line", style: "" }] }] }] } },
        layouts: { l1: { name: "Main", notes: "", slides: [{ id: "s1", ...(background ? { background: "bg" } : {}) }] } }
    }) as any

beforeAll(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nt-pro-import-"))
    home = path.join(tmp, "home")
    workspace = path.join(home, "Library", "Application Support", "RenewedVision", "ProPresenter", "UserWorkspaces", "ProPresenter")
    fs.mkdirSync(path.join(workspace, "Libraries", "Songs"), { recursive: true })
    fs.mkdirSync(path.join(workspace, "Media", "Assets"), { recursive: true })
    fs.writeFileSync(path.join(workspace, "Media", "Assets", "Фон 1.mp4"), "")
})

afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe("ProPresenter import paths", () => {
    it("finds media by its relative path when the absolute path is stale", () => {
        const ctx = getResolveContext(path.join(workspace, "Libraries", "Songs", "a.pro"), home)
        const url = { absoluteString: "file:///Users/someone/Documents/ProPresenter/Media/Assets/%D0%A4%D0%BE%D0%BD%201.mp4", local: { root: "ROOT_SHOW", path: "Media/Assets/Фон 1.mp4" } }
        expect(resolveURL(url, ctx)).toBe(path.join(workspace, "Media", "Assets", "Фон 1.mp4"))
        // only the file name is known
        expect(resolveURL({ absoluteString: "file:///gone/%D0%A4%D0%BE%D0%BD%201.mp4" }, ctx)).toBe(path.join(workspace, "Media", "Assets", "Фон 1.mp4"))
        expect(resolveURL({ absoluteString: "file:///gone/none.mp4" }, ctx)).toBeNull()
    })

    it("rewrites media URLs in a presentation to files that exist", async () => {
        const proPath = path.join(workspace, "Libraries", "Songs", "Song.pro")
        fs.writeFileSync(proPath, await encodeShowToPro(song("Song", "/Users/someone/Movies/Фон 1.mp4"), "song", path.join(PROTO_DIR, "presentation.proto")))
        vi.spyOn(os, "homedir").mockReturnValue(home)
        const doc: any = await readProPresentation(proPath, undefined, PROTO_DIR)
        const url = doc.cues[0].actions.find((a: any) => a.media).media.element.url.absoluteString
        expect(decodeURIComponent(url)).toBe("file://" + path.join(workspace, "Media", "Assets", "Фон 1.mp4"))
    })

    it("copies a picture without a real extension next to the import", async () => {
        const source = path.join(workspace, "Media", "Assets", "Song_image5.fna&_nc_gid=8v0f&oe=6B36")
        fs.writeFileSync(source, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))
        const file = path.join(workspace, "Libraries", "Songs", "Web picture.pro")
        fs.writeFileSync(file, await encodeShowToPro(song("Web picture", source), PROTO_DIR))
        const mediaFolder = path.join(tmp, "imports")

        const doc = await readProPresentation(file, undefined, PROTO_DIR, mediaFolder)
        const copy = path.join(mediaFolder, "Web picture", "Song_image5.jpg")
        expect(JSON.stringify(doc)).toContain("Web%20picture/Song_image5.jpg")
        expect(fs.existsSync(copy)).toBe(true)
        expect(fs.existsSync(source)).toBe(true)
    })

    it("finds a file whose accents are saved in the other way", () => {
        const file = path.join(workspace, "Media", "Assets", "Božić.png".normalize("NFC"))
        fs.writeFileSync(file, "png")
        const found = resolveURL({ absoluteString: "", local: { root: "ROOT_SHOW", path: "Media/Assets/" + "Božić.png".normalize("NFD") } }, getResolveContext(path.join(workspace, "Libraries", "Songs", "a.pro"), home))
        expect(found && fs.existsSync(found)).toBe(true)
    })

    it("unpacks the media of a bundle", async () => {
        const bundle = path.join(tmp, "Christmas.proBundle")
        const content = await encodeShowToPro(song("Song", "/Users/someone/Pictures/Star.jpg"), "song", path.join(PROTO_DIR, "presentation.proto"))
        await compressToZip(
            [
                { name: "Song.pro", content },
                { name: "Users/someone/Pictures/Star.jpg", content: Buffer.from("jpg") }
            ],
            bundle
        )
        const media = path.join(tmp, "bundles")
        const [presentation] = await readProBundle(bundle, media, PROTO_DIR)
        expect(presentation.name).toBe("Song")
        const url = decodeURIComponent(presentation.content.cues[0].actions.find((a: any) => a.media).media.element.url.absoluteString)
        expect(url).toContain("Star.jpg")
        expect(url).toContain("bundles")
        expect(fs.readFileSync(url.replace("file://", ""), "utf8")).toBe("jpg")
    })

    it("reads a playlist: songs from the zip and from the library, headers and arrangement", async () => {
        const root = await protobufjs.load(path.join(PROTO_DIR, "playlistDocument.proto"))
        const PlaylistDocument = root.lookupType("rv.data.PlaylistDocument")
        const item = (uuid: string, name: string, data: any) => ({ uuid: { string: uuid }, name, ...data })
        const doc = PlaylistDocument.fromObject({
            type: 1,
            rootNode: {
                uuid: { string: "root" },
                name: "PLAYLIST",
                type: 4,
                playlists: {
                    playlists: [
                        {
                            uuid: { string: "p1" },
                            name: "Sunday",
                            type: 1,
                            items: {
                                items: [
                                    item("h1", "Worship", { header: { color: { red: 1, green: 0, blue: 0, alpha: 1 } } }),
                                    item("i1", "Zipped", { presentation: { documentPath: { absoluteString: "file:///ProPresenter/Libraries/Songs/Zipped.pro", local: { root: 10, path: "Libraries/Songs/Zipped.pro" } }, arrangement: { string: "arr" } } }),
                                    item("i2", "Song", { presentation: { documentPath: { absoluteString: "file:///ProPresenter/Libraries/Songs/Song.pro", local: { root: 10, path: "Libraries/Songs/Song.pro" } } } }),
                                    item("i3", "Missing", { presentation: { documentPath: { absoluteString: "file:///nowhere/Missing.pro" } } })
                                ]
                            }
                        }
                    ]
                }
            }
        })
        const zipped = await encodeShowToPro(song("Zipped"), "zipped", path.join(PROTO_DIR, "presentation.proto"))
        const playlistPath = path.join(tmp, "Sunday.proPlaylist")
        await compressToZip(
            [
                { name: "data", content: Buffer.from(PlaylistDocument.encode(doc).finish()) },
                { name: "Zipped.pro", content: zipped }
            ],
            playlistPath
        )

        vi.spyOn(os, "homedir").mockReturnValue(home)
        const result = await readProPlaylist(playlistPath, PROTO_DIR)
        expect(result).not.toBeNull()
        expect(Object.keys(result!.presentations).sort()).toEqual(["i1", "i2"])
        expect(result!.presentations.i1.name).toBe("Zipped")
        expect(result!.missing).toEqual(["Missing"])
        const items = result!.playlist.rootNode.playlists.playlists[0].items.items
        expect(items[0].header).toBeDefined()
        expect(items[1].presentation.arrangement.string).toBe("arr")
    })
    it("unpacks media included in a playlist and points songs at it", async () => {
        const root = await protobufjs.load(path.join(PROTO_DIR, "playlistDocument.proto"))
        const PlaylistDocument = root.lookupType("rv.data.PlaylistDocument")
        const doc = PlaylistDocument.fromObject({
            rootNode: { name: "PLAYLIST", type: 4, playlists: { playlists: [{ name: "With media", items: { items: [{ uuid: { string: "i1" }, name: "Away", presentation: { documentPath: { absoluteString: "file:///x/Away.pro" } } }] } }] } }
        })
        const away = await encodeShowToPro(song("Away", "/Users/someone/Pictures/Away bg.jpg"), "away", path.join(PROTO_DIR, "presentation.proto"))
        const playlistPath = path.join(tmp, "With media.proPlaylist")
        await compressToZip(
            [
                { name: "data", content: Buffer.from(PlaylistDocument.encode(doc).finish()) },
                { name: "Away.pro", content: away },
                { name: "Users/someone/Pictures/Away bg.jpg", content: Buffer.from("jpg") }
            ],
            playlistPath
        )
        const mediaFolder = path.join(tmp, "imports")
        const result = await readProPlaylist(playlistPath, PROTO_DIR, mediaFolder)
        const url = result!.presentations.i1.content.cues[0].actions.find((a: any) => a.media).media.element.url.absoluteString
        const expected = path.join(mediaFolder, "With media", "Users", "someone", "Pictures", "Away bg.jpg")
        expect(decodeURIComponent(url)).toBe("file://" + expected)
        expect(fs.existsSync(expected)).toBe(true)
    })
    it("reads media that ProPresenter stores under absolute paths, without the UTF-8 flag", async () => {
        const root = await protobufjs.load(path.join(PROTO_DIR, "playlistDocument.proto"))
        const PlaylistDocument = root.lookupType("rv.data.PlaylistDocument")
        const doc = PlaylistDocument.fromObject({
            rootNode: { name: "PLAYLIST", type: 4, playlists: { playlists: [{ name: "Abs", items: { items: [{ uuid: { string: "i1" }, name: "Фото", presentation: { documentPath: { absoluteString: "file:///x/Фото.pro" } } }] } }] } }
        })
        // a file that is still on this computer (same size) is used in place, the other one is unpacked
        const existing = path.join(tmp, "existing", "Утро.mp4")
        fs.mkdirSync(path.dirname(existing), { recursive: true })
        fs.writeFileSync(existing, "video")
        const gone = "/Users/someone/Library/ProPresenter/Media/Assets/Зима фон.jpg"
        const proText = await encodeShowToPro(song("Фото", gone), "photo", path.join(PROTO_DIR, "presentation.proto"))
        const playlistPath = path.join(tmp, "Abs.proPlaylist")
        // yazl refuses absolute names: write them with a placeholder first byte and patch it to "/"
        await compressToZip(
            [
                { name: "data", content: Buffer.from(PlaylistDocument.encode(doc).finish()) },
                { name: "Фото.pro", content: proText },
                { name: "X" + gone.slice(1), content: Buffer.from("jpg") },
                { name: "X" + existing.slice(1), content: Buffer.from("video") }
            ],
            playlistPath
        )
        let bytes = fs.readFileSync(playlistPath)
        for (const name of [gone, existing]) {
            const placeholder = Buffer.from("X" + name.slice(1), "utf8")
            let at = bytes.indexOf(placeholder)
            while (at !== -1) {
                bytes[at] = "/".charCodeAt(0)
                at = bytes.indexOf(placeholder, at + 1)
            }
        }
        // clear the UTF-8 flag (general purpose bit 11) like ProPresenter writes
        for (const [signature, offset] of [
            [0x04034b50, 6],
            [0x02014b50, 8]
        ]) {
            for (let i = 0; i < bytes.length - 4; i++) if (bytes.readUInt32LE(i) === signature) bytes.writeUInt16LE(bytes.readUInt16LE(i + offset) & ~0x0800, i + offset)
        }
        fs.writeFileSync(playlistPath, bytes)

        const mediaFolder = path.join(tmp, "imports-abs")
        const result = await readProPlaylist(playlistPath, PROTO_DIR, mediaFolder)
        expect(Object.keys(result!.presentations)).toEqual(["i1"])
        const url = result!.presentations.i1.content.cues[0].actions.find((a: any) => a.media).media.element.url.absoluteString
        const expected = path.join(mediaFolder, "Abs", "Зима фон.jpg")
        expect(decodeURIComponent(url).normalize("NFC")).toBe("file://" + expected)
        expect(fs.existsSync(expected)).toBe(true)
        // the file that exists was not copied
        expect(fs.existsSync(path.join(mediaFolder, "Abs", "Утро.mp4"))).toBe(false)
    })
    it("reads ProPresenter's own playlist file (not zipped)", async () => {
        const root = await protobufjs.load(path.join(PROTO_DIR, "playlistDocument.proto"))
        const PlaylistDocument = root.lookupType("rv.data.PlaylistDocument")
        const doc = PlaylistDocument.fromObject({
            rootNode: { name: "PLAYLIST", type: 4, playlists: { playlists: [{ name: "Lib", items: { items: [{ uuid: { string: "i1" }, name: "Song", presentation: { documentPath: { local: { root: 10, path: "Libraries/Songs/Song.pro" } } } }] } }] } }
        })
        fs.mkdirSync(path.join(workspace, "Playlists"), { recursive: true })
        const file = path.join(workspace, "Playlists", "Library")
        fs.writeFileSync(file, PlaylistDocument.encode(doc).finish())
        vi.spyOn(os, "homedir").mockReturnValue(home)
        const result = await readProPlaylist(file, PROTO_DIR)
        expect(Object.keys(result!.presentations)).toEqual(["i1"])
    })
})
