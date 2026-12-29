import fs from "fs"
import path from "path"
import zlib from "zlib"
import { describe, expect, it } from "vitest"
import { convertPlace, convertReference, detectVersification, type VersificationId } from "./versification"

const PSALMS = 19
const folder = path.join(__dirname, "../../../../../public/bibles")
const load = (id: string): string[][][] => JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(path.join(folder, `${id}.json.br`))).toString()).books.map((a: any) => a.chapters)

const place = (book: number, reference: string, from: VersificationId, to: VersificationId) => {
    const [chapter, verse] = reference.split(":").map(Number)
    const result = convertPlace(book, { chapter, verse }, from, to)
    return `${result.chapter}:${result.verse}`
}

describe("convertPlace", () => {
    it("finds psalms that have another number in the Russian Synodal Bible", () => {
        expect(place(PSALMS, "22:1", "rsc", "eng")).toBe("23:1")
        expect(place(PSALMS, "23:4", "eng", "rsc")).toBe("22:4")
        expect(place(PSALMS, "9:22", "rsc", "eng")).toBe("10:1")
        expect(place(PSALMS, "10:18", "eng", "rsc")).toBe("9:39")
        expect(place(PSALMS, "118:105", "rsc", "srp")).toBe("119:105")
        expect(place(PSALMS, "1:1", "rsc", "eng")).toBe("1:1")
        expect(place(PSALMS, "150:6", "rsc", "eng")).toBe("150:6")
    })

    it("counts the title of a psalm as a verse only where the translation does", () => {
        expect(place(PSALMS, "50:3", "rsc", "eng")).toBe("51:1")
        expect(place(PSALMS, "51:10", "eng", "rsc")).toBe("50:12")
        // the title itself
        expect(place(PSALMS, "50:1", "rsc", "eng")).toBe("51:1")
    })

    it("finds verses that are in another chapter", () => {
        expect(place(45, "14:24", "rsc", "eng")).toBe("16:25")
        expect(place(32, "1:17", "eng", "rsc")).toBe("2:1")
        expect(place(18, "40:28", "srp", "eng")).toBe("41:9")
        expect(place(43, "3:16", "rsc", "eng")).toBe("3:16")
        // only the end of this chapter is moved
        expect(place(2, "7:5", "rsc", "eng")).toBe("7:5")
    })
})

describe("convertReference", () => {
    it("keeps a range together and can end up in two chapters", () => {
        expect(convertReference(PSALMS, { chapters: [22], verses: [[1, 2, "3"]] }, "rsc", "eng")).toEqual({ chapters: [23], verses: [[1, 2, 3]] })
        expect(convertReference(PSALMS, { chapters: [9], verses: [[21, 22]] }, "rsc", "eng")).toEqual({ chapters: [9, 10], verses: [[20], [1]] })
        expect(convertReference(PSALMS, { chapters: [50], verses: [[1, 2, 3]] }, "rsc", "eng")).toEqual({ chapters: [51], verses: [[1]] })
    })

    it("keeps the slides around a chapter outside of it", () => {
        expect(convertReference(PSALMS, { chapters: [22], verses: [[7]] }, "rsc", "eng")).toEqual({ chapters: [23], verses: [[7]] })
        expect(convertReference(PSALMS, { chapters: [22], verses: [[0]] }, "rsc", "eng")).toEqual({ chapters: [23], verses: [[0]] })
        expect(convertReference(PSALMS, { chapters: [22], verses: [[-1]] }, "rsc", "eng")).toEqual({ chapters: [23], verses: [[-1]] })
    })

    it("keeps joined verses", () => {
        expect(convertReference(PSALMS, { chapters: [22], verses: [["2-3"]] }, "rsc", "eng").verses).toEqual([[2, 3]])
    })

    it("keeps the parts of long verses", () => {
        expect(convertReference(PSALMS, { chapters: [22], verses: [["4_1", "4_2"]] }, "rsc", "eng").verses).toEqual([["4_1", "4_2"]])
    })
})

describe("the Bibles that come with NT Show", () => {
    const bibles: { [id: string]: { versification: VersificationId; language: string } } = {
        rst: { versification: "rsc", language: "ru" },
        rusfb: { versification: "eng", language: "ru" },
        nsp: { versification: "srp", language: "sr" },
        "nsp-latin": { versification: "srp", language: "sr" },
        "sr-ek": { versification: "srp", language: "sr" },
        "sr-ijek": { versification: "srp", language: "sr" },
        kjv: { versification: "eng", language: "en" },
        bsb: { versification: "eng", language: "en" },
        web: { versification: "eng", language: "en" },
        asv: { versification: "eng", language: "en" },
        ylt: { versification: "eng", language: "en" },
        darby: { versification: "eng", language: "en" }
    }
    const texts = Object.fromEntries(Object.keys(bibles).map((id) => [id, load(id)]))

    it("have all books and no gaps", () => {
        Object.entries(texts).forEach(([id, books]) => {
            expect(books.length, id).toBe(66)
            expect(books.flat(2).filter((a) => !a).length, id).toBeLessThan(20)
            expect(
                // this one has words of the translators in brackets, and its licence does not allow changes
                books.flat(2).filter((a) => (id.startsWith("nsp") ? /[<>{}]/ : /[<>[\]{}]/).test(a)),
                id
            ).toEqual([])
        })
    })

    it("are recognized by the number of their verses", () => {
        Object.entries(bibles).forEach(([id, { versification, language }]) => {
            const counts = Object.fromEntries([9, 51].map((chapter) => [chapter, texts[id][PSALMS - 1][chapter - 1].length]))
            expect(detectVersification(PSALMS, counts, language), id).toBe(versification)
        })
    })

    it("lead to an existing verse from every verse", () => {
        const missing: string[] = []
        const numberings = Object.fromEntries(Object.keys(bibles).map((id) => [id, texts[id].map((chapters, b) => detectVersification(b + 1, Object.fromEntries(chapters.map((verses, c) => [c + 1, verses.length])), bibles[id].language))]))
        Object.keys(bibles).forEach((from) => {
            ;["rst", "sr-ek", "kjv"].forEach((to) => {
                texts[from].forEach((chapters, b) =>
                    chapters.forEach((verses, c) =>
                        verses.forEach((_, v) => {
                            const result = convertPlace(b + 1, { chapter: c + 1, verse: v + 1 }, numberings[from][b], numberings[to][b])
                            if (texts[to][b][result.chapter - 1]?.[result.verse - 1] === undefined) missing.push(`${from} ${b + 1} ${c + 1}:${v + 1} -> ${to} ${result.chapter}:${result.verse}`)
                        })
                    )
                )
            })
        })
        // some English Bibles join the last two verses of 3 John
        expect(missing.filter((a) => !a.includes(" 64 1:15"))).toEqual([])
    })
})
