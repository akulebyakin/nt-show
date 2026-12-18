import { describe, expect, it } from "vitest"
import { buildCatalog } from "./catalog"

describe("NT Cloud catalog", () => {
    it("keeps named macros, templates and overlays, sorted by name", () => {
        const catalog = buildCatalog({
            actions: { a2: { name: "Свет: зал", triggers: [], tags: ["light"] }, a1: { name: "Clear all", triggers: [] }, empty: { name: " " } },
            templates: { default: { name: "Default", isDefault: true }, t1: { name: "Lyrics" } },
            overlays: { o1: { name: "Logo" } }
        })
        expect(catalog.actions).toEqual([
            { id: "a1", name: "Clear all" },
            { id: "a2", name: "Свет: зал", tags: ["light"] }
        ])
        expect(catalog.templates).toEqual([
            { id: "default", name: "Default" },
            { id: "t1", name: "Lyrics" }
        ])
        expect(catalog.overlays).toEqual([{ id: "o1", name: "Logo" }])
    })
})
