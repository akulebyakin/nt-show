// Finds a place chosen in one Bible in another one (see versification.ts)

import { get } from "svelte/store"
import { scriptures } from "../../../stores"
import { getBibleLanguage } from "./bibleLanguages"
import { loadJsonBible, type BibleInstance } from "./scripture"
import { chaptersToCompare, convertPlace, convertReference, detectVersification, type VersificationId } from "./versification"

type Reference = { book: number | string; chapters: (number | string)[]; verses: (number | string)[][] }

const BIBLE_BOOKS = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" ")

const findBook = (bible: BibleInstance, book: number | string) => bible.data.books.find((a) => a.number?.toString() === book.toString() || a.id === book)

const cache: { [key: string]: Promise<VersificationId> } = {}
function getVersification(bibleId: string, bible: BibleInstance, book: number | string, bookNumber: number, chapter: number) {
    const isApi = !!get(scriptures)[bibleId]?.api
    const compare = chaptersToCompare(bookNumber, chapter)
    const key = [bibleId, bookNumber, isApi ? compare : ""].join("_")
    if (!cache[key]) cache[key] = find()
    return cache[key]

    async function find() {
        const counts: { [chapter: number]: number } = {}
        const lastVerse = (verses: { number: number; endNumber?: number }[]) => Number(verses[verses.length - 1]?.endNumber || verses[verses.length - 1]?.number || 0)

        if (isApi) {
            // chapters are loaded one by one
            try {
                const Book = await bible.getBook(book)
                await Promise.all(compare.map(async (number) => (counts[number] = lastVerse((await Book.getChapter(number)).data.verses))))
            } catch (err) {
                // try again next time, use the most likely one until then
                delete cache[key]
                console.warn("Could not compare the verse numbers:", bibleId, err)
            }
        } else {
            findBook(bible, book)?.chapters.forEach((a) => (counts[a.number] = lastVerse(a.verses)))
        }

        return detectVersification(bookNumber, counts, getBibleLanguage(bibleId, get(scriptures)[bibleId]))
    }
}

async function compareBibles(fromId: string, toId: string, book: number | string, chapter: number) {
    if (!fromId || fromId === toId || !get(scriptures)[fromId]) return null

    const [from, to] = await Promise.all([loadJsonBible(fromId), loadJsonBible(toId)])
    if (!from || !to) return null

    // the order of the books is not the same in all Bibles
    const fromBook = findBook(from, book)
    const bookNumber = BIBLE_BOOKS.indexOf(fromBook?.id || "") + 1
    const toBook = to.data.books.find((a) => a.id === fromBook?.id)
    if (!bookNumber || !toBook) return null

    const [fromVersification, toVersification] = await Promise.all([getVersification(fromId, from, book, bookNumber, chapter), getVersification(toId, to, toBook.number, bookNumber, chapter)])
    return { bookNumber, book: toBook.number as number | string, from: fromVersification, to: toVersification }
}

export async function convertToBible<T extends Reference>(reference: T, fromId: string, toId: string): Promise<Reference> {
    try {
        const compared = await compareBibles(fromId, toId, reference.book, Number(reference.chapters[0] || 1))
        if (!compared) return reference
        if (compared.from === compared.to) return { ...reference, book: compared.book }

        return { book: compared.book, ...convertReference(compared.bookNumber, reference, compared.from, compared.to) }
    } catch (err) {
        console.error("Could not find the place in another Bible:", err)
        return reference
    }
}

export type ChapterText = { [verse: number]: string }

/** Text of another Bible for every verse of a chapter, by the verse numbers of the first Bible. */
export async function getMatchingChapter(fromId: string, toId: string, book: number | string, chapter: number, verseNumbers: number[]): Promise<ChapterText> {
    const bible = await loadJsonBible(toId)
    if (!bible) return {}

    const compared = await compareBibles(fromId, toId, book, chapter)
    const places = verseNumbers.map((verse) => (compared ? convertPlace(compared.bookNumber, { chapter, verse }, compared.from, compared.to) : { chapter, verse }))

    const Book = await bible.getBook(compared?.book ?? book)
    const numbers = [...new Set(places.map((a) => a.chapter))]
    const chapters = Object.fromEntries(await Promise.all(numbers.map(async (number) => [number, await Book.getChapter(number)] as const)))

    const text: ChapterText = {}
    verseNumbers.forEach((verse, i) => {
        // two verses can be one here, for example the title of a psalm and its first verse: show it once
        const previous = places[i - 1]
        if (previous?.chapter === places[i].chapter && previous?.verse === places[i].verse) return

        try {
            const Verse = chapters[places[i].chapter].getVerse(places[i].verse)
            text[verse] = Verse.getHTML() || Verse.data?.text || ""
        } catch {
            // not in this Bible
        }
    })
    return text
}
