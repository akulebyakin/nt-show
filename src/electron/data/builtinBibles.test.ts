import path from "path"
import { describe, expect, it } from "vitest"
import { isBuiltinBible, loadBuiltinBible, serbianToLatin } from "./builtinBibles"

const folder = path.join(__dirname, "../../../public/bibles")
const verse = (id: string, book: number, chapter: number, number: number) => loadBuiltinBible(id, "Name", folder)?.books[book - 1].chapters[chapter - 1].verses[number - 1]

describe("built-in Bibles", () => {
    it("opens every translation", () => {
        expect(verse("nt_rst", 43, 3, 16)?.text).toMatch(/^Ибо так возлюбил Бог мир/)
        expect(verse("nt_sr-ek", 43, 3, 16)?.text).toMatch(/^Јер Богу тако омиле свет/)
        expect(verse("nt_sr-ijek", 43, 3, 16)?.text).toMatch(/свијет/)
        expect(verse("nt_rusfb", 43, 3, 16)?.text).toMatch(/^Ведь Бог так полюбил мир/)
        expect(verse("nt_nsp", 43, 3, 16)?.text).toMatch(/^Јер Бог је тако заволео свет/)
        expect(verse("nt_nsp-latin", 43, 3, 16)?.text).toMatch(/^Jer Bog je tako zavoleo svet/)
        expect(loadBuiltinBible("nt_nsp-latin", "Name", folder)?.books[42].name).toBe("Jovan")
        ;["nt_kjv", "nt_bsb", "nt_web", "nt_asv", "nt_ylt", "nt_darby"].forEach((id) => expect(verse(id, 43, 3, 16)?.text, id).toMatch(/^[“"]?For God (so|did so)/i))
    })

    it("writes Serbian in Latin letters", () => {
        const latin = loadBuiltinBible("nt_sr-ek-lat", "Name", folder)
        expect(latin?.books[42].name).toBe("Jovan")
        expect(latin?.books[42].chapters[2].verses[15].text).toMatch(/^Jer Bogu tako omile svet/)
        expect(JSON.stringify(latin)).not.toMatch(/[Ѐ-ӿ]/)
        expect(serbianToLatin("Љубав, ЉУБАВ, Њему, џеп")).toBe("Ljubav, LJUBAV, Njemu, džep")
    })

    it("does not read other files", () => {
        expect(isBuiltinBible("nt_../../secret")).toBe(false)
        expect(loadBuiltinBible("nt_unknown", "Name", folder)).toBeNull()
        expect(loadBuiltinBible("kjv", "Name", folder)).toBeNull()
    })
})
