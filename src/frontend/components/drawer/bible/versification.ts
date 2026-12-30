// Translations number some chapters and verses differently: "The Lord is my shepherd" is Psalm 23 in English and Serbian
// Bibles and Psalm 22 in Russian ones. This finds the same place in another translation.

import { versifications, type VersificationId, type VerseRange } from "./versificationData"

export type { VersificationId } from "./versificationData"

const PSALMS = 19
// these two chapters tell all numberings of the Psalms apart
export const PSALMS_TO_COMPARE = [9, 51]

type Place = { chapter: number; verse: number }

/** Find the numbering of a book by the number of verses in (some of) its chapters. */
export function detectVersification(bookNumber: number, verseCounts: { [chapter: number]: number }, language = ""): VersificationId {
    // the first one wins when several are the same
    let order: VersificationId[] = ["eng", "org", "rsc", "srp"]
    if (["ru", "uk", "be", "bg"].includes(language)) order = ["rsc", "eng", "org"]
    else if (language === "sr") order = ["srp", "eng", "org", "rsc"]

    let best = order[0]
    let fewest = Infinity
    order.forEach((id) => {
        const counts = versifications[id].counts[bookNumber - 1] || []
        const different = Object.entries(verseCounts).filter(([chapter, count]) => counts[Number(chapter) - 1] !== count).length
        if (different >= fewest) return
        best = id
        fewest = different
    })
    return best
}

/** Is a chapter of this book enough to find the numbering, or are other chapters needed? */
export function chaptersToCompare(bookNumber: number, chapter: number) {
    return bookNumber === PSALMS ? PSALMS_TO_COMPARE : [chapter]
}

export function convertPlace(bookNumber: number, place: Place, from: VersificationId, to: VersificationId): Place {
    if (from === to) return place

    // the slides before and after the chapter have no text, keep them outside of it
    const versesInChapter = versifications[from].counts[bookNumber - 1]?.[place.chapter - 1]
    if (place.verse < 1) return { ...convertPlace(bookNumber, { ...place, verse: 1 }, from, to), verse: place.verse }
    if (versesInChapter && place.verse > versesInChapter) {
        const last = convertPlace(bookNumber, { ...place, verse: versesInChapter }, from, to)
        return { ...last, verse: last.verse + place.verse - versesInChapter }
    }

    const original = toOriginal(versifications[from].books[bookNumber], place)
    const target = fromOriginal(versifications[to].books[bookNumber], original, bookNumber === PSALMS)

    // titles of psalms are the first verse in some translations, and have no number in others
    const lastVerse = versifications[to].counts[bookNumber - 1]?.[target.chapter - 1]
    return { chapter: target.chapter, verse: Math.max(1, lastVerse ? Math.min(target.verse, lastVerse) : target.verse) }
}

function toOriginal(ranges: VerseRange[] = [], { chapter, verse }: Place): Place {
    const range = ranges.find((a) => a[0] === chapter && verse >= a[1] && verse <= a[2])
    return range ? { chapter: range[3], verse: range[4] + verse - range[1] } : { chapter, verse }
}

function fromOriginal(ranges: VerseRange[] = [], { chapter, verse }: Place, isPsalm: boolean): Place {
    const inChapter = ranges.filter((a) => a[3] === chapter)
    const range = inChapter.find((a) => verse >= a[4] && verse <= a[4] + a[2] - a[1])
    if (range) return { chapter: range[0], verse: range[1] + verse - range[4] }

    // the title of a psalm takes one or two verses in the original
    const isTitle = isPsalm && inChapter.length && inChapter.every((a) => a[4] > verse)
    return isTitle ? { chapter: inChapter[0][0], verse: 1 } : { chapter, verse }
}

type Verses = (number | string)[]

// some translations have verses that belong together ("5-6")
function splitRange(value: number | string): Verses {
    const [, start, end] = String(value).match(/^(\d+)-(\d+)$/) || []
    return end ? Array.from({ length: Math.max(1, Number(end) - Number(start) + 1) }, (_, i) => Number(start) + i) : [value]
}

type Reference = { chapters: (number | string)[]; verses: Verses[] }

/** Convert a selection. It can end up in more or fewer chapters than before. Parts of a long verse ("5_2") stay parts. */
export function convertReference(bookNumber: number, reference: Reference, from: VersificationId, to: VersificationId): { chapters: number[]; verses: Verses[] } {
    const chapters: number[] = []
    const verses: Verses[] = []

    reference.chapters.forEach((chapter, i) => {
        const selected = reference.verses[i] || []
        if (!selected.length) {
            add(convertPlace(bookNumber, { chapter: Number(chapter), verse: 1 }, from, to).chapter)
            return
        }

        selected.flatMap(splitRange).forEach((value) => {
            const [, number, rest] = String(value).match(/^(-?\d+)(.*)$/) || []
            if (!number) return

            const place = convertPlace(bookNumber, { chapter: Number(chapter), verse: Number(number) }, from, to)
            const list = add(place.chapter)
            const converted = rest ? `${place.verse}${rest}` : place.verse
            if (!list.some((a) => String(a) === String(converted))) list.push(converted)
        })
    })

    return { chapters, verses }

    function add(chapter: number) {
        let index = chapters.indexOf(chapter)
        if (index < 0) {
            index = chapters.push(chapter) - 1
            verses.push([])
        }
        return verses[index]
    }
}
