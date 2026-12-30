import { createHash } from "crypto"
import fs from "fs"
import os from "os"
import path from "path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({ userData: "" }))
vi.mock("electron", () => ({ app: { getPath: () => state.userData } }))
vi.mock("../IPC/main", () => ({ sendToMain: vi.fn() }))

const sha = (text: string) => createHash("sha256").update(text).digest("hex")

describe("NT Cloud library folder", async () => {
    const { getNtLibraryFolder, ntLibraryAdd } = await import("./ntCloudLibrary")

    beforeEach(() => (state.userData = fs.mkdtempSync(path.join(os.tmpdir(), "nt-library-"))))
    afterEach(() => fs.rmSync(state.userData, { recursive: true, force: true }))

    /** a file that is loaded already, so no server is needed */
    function cache(content: string, name: string) {
        const folder = path.join(state.userData, "nt-cloud-files", sha(content))
        fs.mkdirSync(folder, { recursive: true })
        fs.writeFileSync(path.join(folder, name), content)
    }
    const add = (content: string, name: string, extra = {}) => ntLibraryAdd({ url: "http://127.0.0.1:1", token: "", sha: sha(content), name, churchId: "church", type: "media", subfolder: "", ...extra })
    const folder = () => getNtLibraryFolder("church", "media")

    it("keeps names, also when two files have the same one", async () => {
        cache("one", "a.jpg")
        cache("two", "a.jpg")
        const results = await Promise.all([add("one", "a.jpg"), add("two", "a.jpg")])
        expect(results.map((a) => a.file?.path)).toEqual([path.join(folder(), "a.jpg"), path.join(folder(), "a (2).jpg")])
        expect(fs.readFileSync(path.join(folder(), "a (2).jpg"), "utf8")).toBe("two")
    })

    it("finds a file that is there already", async () => {
        cache("one", "a.jpg")
        const first = await add("one", "a.jpg", { subfolder: "Slides" })
        const second = await add("one", "b.jpg")
        expect(first.file?.path).toBe(path.join(folder(), "Slides", "a.jpg"))
        expect(second.file?.path).toBe(first.file?.path)
    })

    it("copies the user's own file only if it is still the same", async () => {
        const source = path.join(state.userData, "own.mp4")
        fs.writeFileSync(source, "video")
        expect((await add("video", "own.mp4", { source })).ok).toBe(true)
        // the copy is not tied to the original
        fs.writeFileSync(source, "other")
        expect(fs.readFileSync(path.join(folder(), "own.mp4"), "utf8")).toBe("video")

        const changed = await add("vide0", "new.mp4", { source })
        expect(changed.ok).toBe(false)
        expect(fs.readdirSync(folder())).toEqual(["own.mp4"])
    })

    it("does not write outside its folder", async () => {
        for (const extra of [{ name: "../a.jpg" }, { churchId: ".." }, { subfolder: "../../x" }]) {
            expect(await ntLibraryAdd({ url: "", token: "", sha: sha("one"), name: "a.jpg", churchId: "church", type: "media", subfolder: "", ...extra })).toEqual({ ok: false, error: "Invalid file" })
        }
    })
})
