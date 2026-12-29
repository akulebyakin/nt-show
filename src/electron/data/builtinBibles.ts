// Bibles that come with NT Show (public/bibles, made by scripts/bibles/build.js). They work without internet.

import fs from "fs"
import path from "path"
import zlib from "zlib"
import type { Bible } from "../../types/Bible"

const PREFIX = "nt_"
const LATIN = "-lat"

export const isBuiltinBible = (id: unknown) => typeof id === "string" && /^nt_[a-z-]+$/.test(id)

type CompactBible = { abbreviation: string; books: { name: string; abbreviation: string; chapters: string[][] }[] }

export function loadBuiltinBible(id: string, name: string, folder = path.join(__dirname, "..", "..", "..", "public", "bibles")): Bible | null {
    if (!isBuiltinBible(id)) return null

    const isLatin = id.endsWith(LATIN)
    const fileName = id.slice(PREFIX.length, isLatin ? -LATIN.length : undefined)
    const write = isLatin ? serbianToLatin : (text: string) => text

    try {
        const compact: CompactBible = JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(path.join(folder, `${fileName}.json.br`))).toString("utf8"))
        return {
            name,
            metadata: { title: name, identifier: write(compact.abbreviation) },
            books: compact.books.map((book, bookIndex) => ({
                number: bookIndex + 1,
                name: write(book.name),
                abbreviation: write(book.abbreviation),
                chapters: book.chapters.map((verses, chapterIndex) => ({
                    number: chapterIndex + 1,
                    // some translations leave out verses that are not in the oldest manuscripts, the numbers stay
                    verses: verses.map((text, verseIndex) => ({ number: verseIndex + 1, text: write(text) }))
                }))
            }))
        }
    } catch (err) {
        console.error("Could not load the built-in Bible:", id, err)
        return null
    }
}

// Every Cyrillic letter of Serbian has exactly one Latin equivalent
const LETTERS: { [letter: string]: string } = Object.fromEntries("а a б b в v г g д d ђ đ е e ж ž з z и i ј j к k л l љ lj м m н n њ nj о o п p р r с s т t ћ ć у u ф f х h ц c ч č џ dž ш š".split(" ").reduce((pairs: string[][], value, i, list) => (i % 2 ? pairs : [...pairs, [value, list[i + 1]]]), []))

export function serbianToLatin(text: string) {
    return text.replace(/[Ѐ-ӿ]/g, (letter, index: number) => {
        const lower = letter.toLowerCase()
        const latin = LETTERS[lower]
        if (!latin) return letter
        if (letter === lower) return latin

        // "Љ" is "LJ" inside a word in capitals and "Lj" otherwise
        const isCapitals = /[Ѐ-Я]/.test(text[index + 1] || "")
        return isCapitals ? latin.toUpperCase() : latin[0].toUpperCase() + latin.slice(1)
    })
}
