/*
 * Writes the table that tells which verse is the same in translations that number chapters and verses differently.
 *
 *   node scripts/bibles/versification.js <folder for the downloaded sources>
 *
 * Source: Copenhagen Alliance versification mappings (Apache 2.0). "org" is the numbering all others point to.
 * The numbering of the Serbian Daničić-Karadžić Bible is not in it and is described below.
 */
const fs = require("fs")
const path = require("path")
const { BOOK_IDS } = require("./books")

const SOURCE = "https://raw.githubusercontent.com/Copenhagen-Alliance/versification-specification/master/versification-mappings/standard-mappings"
const OUTPUT = path.join(__dirname, "..", "..", "src", "frontend", "components", "drawer", "bible", "versificationData.ts")
const sources = process.argv[2]

async function read(id) {
    const file = path.join(sources, `vv_${id}.json`)
    if (!fs.existsSync(file)) fs.writeFileSync(file, await (await fetch(`${SOURCE}/${id}.json`)).text())
    const { maxVerses, mappedVerses } = JSON.parse(fs.readFileSync(file, "utf8"))

    const books = {}
    Object.entries(mappedVerses).forEach(([from, to]) => {
        const [, book, chapter, start, end] = from.match(/^(\w+) (\d+):(\d+)(?:-(\d+))?$/)
        const target = to.match(/^(\w+) (\d+):(\d+)/)
        const number = BOOK_IDS.indexOf(book) + 1
        if (!number || target?.[1] !== book) return

        const range = [Number(chapter), Number(start), Number(end || start), Number(target[2]), Number(target[3])]
        // verse 0 is the title of a psalm
        if (range[2] === 0 || (range[4] === 0 && range[1] > 0)) return
        if (!books[number]) books[number] = []
        books[number].push(range)
    })
    return { counts: BOOK_IDS.map((book) => maxVerses[book].map(Number)), books }
}

function serbian(eng, rsc, org) {
    const number = (id) => BOOK_IDS.indexOf(id) + 1
    const books = { ...eng.books }
    const counts = eng.counts.map((a) => [...a])
    const use = (id, other) => {
        delete books[number(id)]
        if (other.books[number(id)]) books[number(id)] = other.books[number(id)]
        counts[number(id) - 1] = [...other.counts[number(id) - 1]]
    }
    const setCount = (id, chapter, verses) => (counts[number(id) - 1][chapter - 1] = verses)

    ;["NUM", "1SA", "ACT", "2CO"].forEach((id) => use(id, rsc))
    ;["EZK", "JON"].forEach((id) => use(id, org))

    books[number("1KI")] = eng.books[number("1KI")].filter(([chapter]) => chapter !== 22)
    setCount("1KI", 22, 54)
    books[number("JOB")] = [
        [39, 1, 3, 38, 39],
        [39, 4, 33, 39, 1],
        [39, 34, 38, 40, 1],
        [40, 1, 27, 40, 6],
        [40, 28, 28, 41, 1],
        [41, 1, 25, 41, 2]
    ]
    setCount("JOB", 38, 38)
    setCount("JOB", 39, 38)
    setCount("JOB", 40, 28)
    setCount("JOB", 41, 25)
    books[number("SNG")] = [
        [6, 1, 11, 6, 2],
        [6, 12, 12, 7, 1],
        [7, 1, 13, 7, 2]
    ]
    setCount("SNG", 6, 12)
    books[number("HOS")] = eng.books[number("HOS")].filter(([chapter]) => chapter !== 11 && chapter !== 12)
    setCount("HOS", 11, 11)
    setCount("HOS", 12, 15)
    books[number("PHM")] = [[1, 24, 24, 1, 25]]
    setCount("PHM", 1, 24)
    setCount("MAT", 12, 49)
    return { counts, books }
}

async function build() {
    const [eng, org, rsc] = await Promise.all(["eng", "org", "rsc"].map(read))
    const schemes = { eng, org, rsc, srp: serbian(eng, rsc, org) }

    const line = (value) => JSON.stringify(value)
    let text = `// Written by scripts/bibles/versification.js, don't edit by hand.
// Based on the versification mappings of the Copenhagen Alliance (Apache License 2.0).

export type VerseRange = number[] // [chapter, first verse, last verse, chapter in "org", first verse in "org"]
export type VersificationId = "eng" | "org" | "rsc" | "srp"

// eng: English Bibles, org: Hebrew and Greek, rsc: Russian Synodal, srp: Serbian (Daničić-Karadžić)
export const versifications: { [id in VersificationId]: { counts: number[][]; books: { [bookNumber: string]: VerseRange[] } } } = {
`
    Object.entries(schemes).forEach(([id, { counts, books }], i, list) => {
        text += `    ${id}: {\n        // verses in every chapter of the 66 books\n        // prettier-ignore\n        counts: ${line(counts)},\n        // prettier-ignore\n        books: ${line(books)}\n    }${i < list.length - 1 ? "," : ""}\n`
    })
    fs.writeFileSync(OUTPUT, `${text}}\n`)
    console.log(`${OUTPUT}: ${Math.round(text.length / 1024)} KB`)
}

build().catch((err) => {
    console.error(err)
    process.exit(1)
})
