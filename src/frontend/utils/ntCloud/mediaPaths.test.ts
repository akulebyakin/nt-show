import { describe, expect, it } from "vitest"
import { isLocalMediaPath, parseCloudPath, parseDownloadedPath, replaceTexts, safeName, toCloudPath } from "./mediaPaths"

const sha = "a".repeat(64)

describe("NT Cloud file paths", () => {
    it("writes and reads a cloud path", () => {
        const file = { sha, name: "Фон 1 (50%).mp4" }
        expect(parseCloudPath(toCloudPath(file))).toEqual(file)
    })

    it("does not let a name lead to another folder", () => {
        expect(parseCloudPath(`ntcloud://${sha}/${encodeURIComponent("../../evil.mp4")}`)?.name).toBe("__.._evil.mp4")
        expect(parseCloudPath(`ntcloud://${sha}/${encodeURIComponent("..\\evil.mp4")}`)?.name).not.toMatch(/[\\/]/)
        expect(parseCloudPath(`ntcloud://${sha}/..`)?.name).toBe("_")
        expect(parseCloudPath(`ntcloud://${sha}/%`)).toBe(null)
        expect(parseCloudPath("ntcloud://123/a.mp4")).toBe(null)
    })

    it("gives the same name again", () => {
        const name = safeName("..long:" + "я".repeat(300) + ".jpeg")
        expect(name.length).toBe(100)
        expect(name.endsWith(".jpeg")).toBe(true)
        expect(safeName(name)).toBe(name)
    })

    it("knows downloaded files on every system", () => {
        expect(parseDownloadedPath(`/Users/a/nt-cloud-files/${sha}/b.jpg`)).toEqual({ sha, name: "b.jpg" })
        expect(parseDownloadedPath(`C:\\Users\\a\\nt-cloud-files\\${sha}\\b.jpg`)).toEqual({ sha, name: "b.jpg" })
        expect(parseDownloadedPath("/Users/a/b.jpg")).toBe(null)
    })

    it("only takes local media files", () => {
        expect(isLocalMediaPath("/Users/a/b.JPG")).toBe(true)
        expect(isLocalMediaPath("C:\\a\\b.mp4")).toBe(true)
        expect(isLocalMediaPath("https://a.com/b.jpg")).toBe(false)
        expect(isLocalMediaPath("/Users/a/notes.txt")).toBe(false)
        expect(isLocalMediaPath("b.jpg")).toBe(false)
    })

    it("replaces texts without changing the original", () => {
        const doc = { media: { a: { path: "/a.jpg", n: 1 } }, list: ["x", "/a.jpg"], same: { b: null } }
        const copy = replaceTexts(doc, (text) => (text === "/a.jpg" ? "new" : text))
        expect(copy).toEqual({ media: { a: { path: "new", n: 1 } }, list: ["x", "new"], same: { b: null } })
        expect(doc.media.a.path).toBe("/a.jpg")
        expect(copy.same).toBe(doc.same)
        expect(replaceTexts(doc, (text) => text)).toBe(doc)
    })
})
