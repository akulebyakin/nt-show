import { describe, expect, it, vi } from "vitest"

vi.mock("../../../../IPC/main", () => ({ requestMain: vi.fn(), sendMain: vi.fn() }))
vi.mock("../../../../stores", () => ({ activePopup: {}, alertMessage: {} }))
vi.mock("../../../../utils/language", () => ({ translateText: (a: string) => a }))
vi.mock("../../../helpers/media", () => ({ getExtension: (a: string) => a.slice(a.lastIndexOf(".") + 1) }))

import { setImportTarget, takeImportTarget } from "../../../../converters/importTarget"
import { countShowImports, groupByImporter, knownExtensions } from "./importFormats"

describe("import formats", () => {
    it("recognizes files by their extension", () => {
        const groups = groupByImporter(["/a/Song.pro", "/a/Sunday.proPlaylist", "/a/One.PDF", "/a/Two.pdf", "/a/Talk.pptx", "/a/Service.project", "/a/what.xml"])
        expect(groups).toEqual([
            { id: "propresenter", paths: ["/a/Song.pro", "/a/Sunday.proPlaylist"] },
            { id: "pdf", paths: ["/a/One.PDF", "/a/Two.pdf"] },
            { id: "powerpoint", paths: ["/a/Talk.pptx"] },
            { id: "freeshow_project", paths: ["/a/Service.project"] }
        ])
        // ProPresenter, two PDF files and PowerPoint; a playlist brings its own songs
        expect(countShowImports(groups)).toBe(4)
    })

    it("does not offer extensions that several programs use", () => {
        expect(knownExtensions).toEqual(expect.arrayContaining(["pro", "proPlaylist", "pptx", "pdf", "docx", "txt", "show", "project"]))
        expect(knownExtensions).not.toContain("json")
        expect(knownExtensions).not.toContain("xml")
    })

    it("remembers the playlist for as many imports as were started", () => {
        setImportTarget("sunday", 2)
        expect([takeImportTarget(), takeImportTarget(), takeImportTarget()]).toEqual(["sunday", "sunday", undefined])
        setImportTarget(null, 1)
        expect(takeImportTarget()).toBe(null)
    })
})
