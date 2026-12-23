import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import path from "path"
import { afterAll, describe, expect, it, vi } from "vitest"

const root = mkdtempSync(path.join(tmpdir(), "phone-files-"))
const library = path.join(root, "library")
const downloads = path.join(root, "downloads")
vi.mock("electron", () => ({ app: { getPath: () => downloads } }))

function file(folder: string, name: string, time: number) {
    mkdirSync(folder, { recursive: true })
    writeFileSync(path.join(folder, name), "x")
    utimesSync(path.join(folder, name), time, time)
}

describe("files for the phone", async () => {
    const { listPhoneFiles } = await import("./phoneFiles")
    afterAll(() => rmSync(root, { recursive: true, force: true }))

    it("lists the library with subfolders, newest first, and only presentations from Downloads", async () => {
        file(library, "Sunrise.JPG", 100)
        file(path.join(library, "Loops"), "waves.mp4", 300)
        file(library, "notes.txt", 400)
        file(library, ".hidden.jpg", 400)
        file(library, "~$sermon.pptx", 400)
        file(downloads, "sermon.pptx", 200)
        file(downloads, "private.jpg", 500)
        file(path.join(downloads, "other"), "deep.pdf", 500)

        const files = await listPhoneFiles({ folders: [library, path.join(root, "missing")] })
        expect(files.map((a) => [a.name, a.type, a.folder])).toEqual([
            ["waves.mp4", "video", "Loops"],
            ["sermon.pptx", "presentation", "downloads"],
            ["Sunrise.JPG", "image", "library"]
        ])
    })
})
