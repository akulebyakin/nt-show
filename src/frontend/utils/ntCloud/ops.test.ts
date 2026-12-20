import { describe, expect, it } from "vitest"
import { applyOps, diffDoc, docHash, normalizeDoc, stableStringify } from "./ops"

const show = () => ({
    id: "runtime",
    name: "Великий Бог",
    category: "song",
    settings: { activeLayout: "L1", template: null },
    timestamps: { created: 1, modified: 2, used: 99 },
    meta: { author: "A" },
    slides: {
        s1: { id: "s1", group: "Куплет", color: null, settings: {}, notes: "", items: [] },
        s2: { group: "Припев", color: null, settings: {}, notes: "", items: [] }
    },
    layouts: { L1: { name: "Default", notes: "", slides: [{ id: "s1" }, { id: "s2" }] } },
    media: {}
})

describe("NT Cloud ops", () => {
    it("stable stringify ignores key order", () => {
        expect(stableStringify({ b: 1, a: { d: [1, { y: 2, x: 1 }], c: null } })).toBe(stableStringify({ a: { c: null, d: [1, { x: 1, y: 2 }] }, b: 1 }))
    })

    it("does not sync per-device values", () => {
        const normalized = normalizeDoc("show", show())
        expect(normalized.id).toBeUndefined()
        expect((normalized.timestamps as any).used).toBeUndefined()
        expect((normalized.slides as any).s1.id).toBeUndefined()

        const other = show()
        other.timestamps.used = 12345
        other.id = "x"
        expect(docHash("show", other)).toBe(docHash("show", show()))
        expect(diffDoc("show", show(), other)).toEqual([])
    })

    it("stores standard groups in English and without colour", () => {
        const ru = show() as any
        ru.slides.s1 = { ...ru.slides.s1, group: "Куплет", color: "#3a67d6", globalGroup: "verse" }
        ru.slides.s2 = { ...ru.slides.s2, group: "Свой блок", color: "#123456", globalGroup: "custom" }
        const en = show() as any
        en.slides.s1 = { ...en.slides.s1, group: "Verse", color: "#ff0000", globalGroup: "verse" }
        en.slides.s2 = { ...ru.slides.s2 }

        const normalized = normalizeDoc("show", ru) as any
        expect(normalized.slides.s1.group).toBe("Verse")
        expect(normalized.slides.s1.color).toBeUndefined()
        // other groups keep their own name and colour
        expect(normalized.slides.s2.group).toBe("Свой блок")
        expect(normalized.slides.s2.color).toBe("#123456")

        expect(diffDoc("show", ru, en)).toEqual([])
        expect(docHash("show", ru)).toBe(docHash("show", en))
        expect(stableStringify(normalizeDoc("show", normalized))).toBe(stableStringify(normalized))
    })

    it("sends one slide when one slide changes", () => {
        const before = show()
        const after = show()
        after.slides.s2.notes = "новая заметка"
        const ops = diffDoc("show", before, after)
        expect(ops).toEqual([{ p: ["slides", "s2"], v: { ...after.slides.s2 } }])
    })

    it("handles added and removed slides, renamed shows and removed keys", () => {
        const before = show()
        const after: any = show()
        delete after.slides.s1
        after.slides.s3 = { group: "Бридж", color: "#fff", settings: {}, notes: "", items: [] }
        after.layouts.L1.slides = [{ id: "s2" }, { id: "s3" }]
        after.name = "Великий Бог (2)"
        delete after.meta

        const ops = diffDoc("show", before, after)
        const result = applyOps(normalizeDoc("show", before), ops)
        expect(stableStringify(result)).toBe(stableStringify(normalizeDoc("show", after)))
        expect(ops.find((op) => op.p.join("/") === "slides/s1")).toEqual({ p: ["slides", "s1"] })
        expect(ops.find((op) => op.p[0] === "meta")).toEqual({ p: ["meta"] })
    })

    it("projects sync whole fields", () => {
        const a = { name: "Воскресенье", parent: "/", created: 1, used: 5, shows: [{ id: "a" }] }
        const b = { ...a, used: 6, shows: [{ id: "a" }, { id: "b" }] }
        expect(diffDoc("project", a, b)).toEqual([{ p: ["shows"], v: [{ id: "a" }, { id: "b" }] }])
    })

    it("ignores unsafe paths", () => {
        const doc: any = {}
        applyOps(doc, [
            { p: ["__proto__", "polluted"], v: true },
            { p: ["a", "b", "c"], v: 1 }
        ])
        expect(({} as any).polluted).toBeUndefined()
        expect(doc.a).toBeUndefined()
    })

    it("applied ops do not share objects with the message", () => {
        const value = { group: "X" }
        const doc: any = { slides: {} }
        applyOps(doc, [{ p: ["slides", "a"], v: value }])
        value.group = "changed"
        expect(doc.slides.a.group).toBe("X")
    })
})
