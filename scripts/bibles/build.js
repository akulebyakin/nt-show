/*
 * Builds the Bibles that come with NT Show (public/bibles) from freely licensed sources.
 *
 *   node scripts/bibles/build.js <folder for the downloaded sources> [only these files, e.g. rst kjv]
 *
 * Only needed when a translation is added or corrected: the result is committed.
 * Every text is cleaned here, so the program only has to read it.
 */
const fs = require("fs")
const path = require("path")
const zlib = require("zlib")
const { BOOK_IDS, BOOK_NAMES } = require("./books")

const EBIBLE = "https://ebible.org/Scriptures"
const SCROLLMAPPER = "https://raw.githubusercontent.com/scrollmapper/bible_databases/master/sources"
const OPEN_BIBLES = "https://raw.githubusercontent.com/seven1m/open-bibles/master"

const OUTPUT = path.join(__dirname, "..", "..", "public", "bibles")
const [sources, ...only] = process.argv.slice(2)
if (!sources) {
    console.error("Usage: node scripts/bibles/build.js <folder for the downloaded sources>")
    process.exit(1)
}

async function download(name, url, encoding = "utf8") {
    const file = path.join(sources, name)
    if (!fs.existsSync(file)) {
        const response = await fetch(url)
        if (!response.ok) throw new Error(`${response.status} ${url}`)
        fs.mkdirSync(sources, { recursive: true })
        fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()))
    }
    return fs.readFileSync(file, encoding)
}

// READING

const APOCRYPHA = ["Prayer of Manasses", "I Esdras", "II Esdras", "Tobit", "Judith", "Wisdom", "Sirach", "Epistle of Jeremiah", "Baruch", "I Maccabees", "II Maccabees", "III Maccabees"]
const RUSSIAN_LETTERS_FIRST = ["James", "I Peter", "II Peter", "I John", "II John", "III John", "Jude"]

// -> [book][chapter][verse] = text
async function readScrollmapper(lang, id) {
    let { books } = JSON.parse(await download(`${id}.json`, `${SCROLLMAPPER}/${lang}/${id}/${id}.json`))
    books = books.filter((a) => !APOCRYPHA.includes(a.name))
    // the Russian order has the general letters before Romans, all translations here use one order
    if (books[44].name === "James") {
        const general = books.filter((a) => RUSSIAN_LETTERS_FIRST.includes(a.name))
        books = books.filter((a) => !RUSSIAN_LETTERS_FIRST.includes(a.name))
        books.splice(58, 0, ...general)
    }
    if (books.length !== 66) throw new Error(`${id}: ${books.length} books`)
    return books.map((book) => book.chapters.map((chapter) => chapter.verses.map((verse) => tidy(verse.text))))
}

async function readZefania(name) {
    const xml = await download(name, `${OPEN_BIBLES}/${name}`)
    const inside = (text, tag) => text.split(new RegExp(`<${tag}\\b[^>]*>`)).slice(1)
    return inside(xml, "BIBLEBOOK").map((book) => inside(book, "CHAPTER").map((chapter) => inside(chapter, "VERS").map((verse) => tidy(decode(verse.split("</VERS>")[0].replace(/<NOTE[\s\S]*?<\/NOTE>|<[^>]+>/g, ""))))))
}

async function readUsfx(name) {
    const xml = await download(name, `${OPEN_BIBLES}/${name}`)
    return BOOK_IDS.map((id) => {
        const book = xml.match(new RegExp(`<book id="${id}">([\\s\\S]*?)</book>`))[1]
        const chapters = []
        book.replace(/<f\b[^>]*>[\s\S]*?<\/f>|<x\b[^>]*>[\s\S]*?<\/x>|<d\b[^>]*>[\s\S]*?<\/d>|<qs\b[^>]*>|<\/qs>/g, "")
            .split(/<c id="/)
            .slice(1)
            .forEach((chapter) => {
                const verses = []
                const regex = /<v id="(\d+)[^"]*"[^>]*\/>([\s\S]*?)<ve\s*\/>/g
                let match
                while ((match = regex.exec(chapter))) verses[Number(match[1]) - 1] = tidy(decode(match[2].replace(/<\/(p|q|b)>|<(p|q|b)\b[^>]*>/g, " ").replace(/<[^>]+>/g, "")))
                chapters.push(Array.from(verses, (a) => a || ""))
            })
        return chapters
    })
}

// one line for each verse: "JOH 3:16 For God so loved the world"
const EBIBLE_IDS = { SNG: "SOL", EZK: "EZE", JOL: "JOE", NAM: "NAH", MRK: "MAR", JHN: "JOH", PHP: "PHI", JAS: "JAM", "1JN": "1JO", "2JN": "2JO", "3JN": "3JO" }
async function readEbible(id) {
    const text = unzip(await download(`${id}_vpl.zip`, `${EBIBLE}/${id}_vpl.zip`, null), `${id}_vpl.txt`)
    const books = {}
    text.split(/\r?\n/).forEach((line) => {
        const match = line.match(/^\uFEFF?(\w{3}) (\d+):(\d+)(.*)$/)
        if (!match) return
        const chapters = (books[match[1]] ||= [])
        // the text itself stays as it is
        ;(chapters[match[2] - 1] ||= [])[match[3] - 1] = match[4].trim()
    })
    return BOOK_IDS.map((bookId) => Array.from(books[EBIBLE_IDS[bookId] || bookId], (verses) => dropEmptyEnd(Array.from(verses, (a) => a || ""))))
}

function unzip(zip, name) {
    let position = zip.readUInt32LE(zip.lastIndexOf("PK\u0005\u0006", undefined, "latin1") + 16)
    while (zip.readUInt32LE(position) === 0x02014b50) {
        const [nameLength, extraLength, commentLength] = [28, 30, 32].map((a) => zip.readUInt16LE(position + a))
        if (zip.toString("utf8", position + 46, position + 46 + nameLength) === name) {
            const header = zip.readUInt32LE(position + 42)
            const start = header + 30 + zip.readUInt16LE(header + 26) + zip.readUInt16LE(header + 28)
            return zlib.inflateRawSync(zip.subarray(start, start + zip.readUInt32LE(position + 20))).toString("utf8")
        }
        position += 46 + nameLength + extraLength + commentLength
    }
    throw new Error(`${name} is not in the archive`)
}

const decode = (text) =>
    text
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, "&")

function tidy(text) {
    return (
        text
            .replace(/\s+/g, " ")
            .replace(/\s+([,.;:?!)])/g, "$1")
            .replace(/,,/g, ",")
            // missing spaces
            .replace(/--;/g, "--")
            .replace(/([,;:!?]|(?<=\p{Ll})\.)(?=\p{L})/gu, "$1 ")
            .replace(/(\p{Ll})(Толина)/gu, "$1 $2")
            .replace("своЈ", "свој")
            .replace(/\(\s+/g, "(")
            .trim()
    )
}

const dropEmptyEnd = (verses) => {
    const result = [...verses]
    while (result.length && !result[result.length - 1]) result.pop()
    return result
}

// RUSSIAN SYNODAL
// The source marks what comes only from the Septuagint with [ ]. The editions used in evangelical churches leave it out.
// A second edition decides about each bracket, because some of them are in both.

// without Psalm 151 and the two last chapters of Daniel
const CHAPTERS = { 18: 150, 26: 12 }

async function readSynodal() {
    const books = await readScrollmapper("ru", "RusSynodal")
    const xml = await download("rus-synodal.zefania.xml", `${OPEN_BIBLES}/rus-synodal.zefania.xml`)
    const words = (text) =>
        text
            .toLowerCase()
            .replace(/ё/g, "е")
            .replace(/[^а-я]+/g, " ")
            .trim()
    const secondBooks = xml
        .split("<BIBLEBOOK ")
        .slice(1)
        .map((book) =>
            decode(
                book
                    .replace(/<CAPTION[\s\S]*?<\/CAPTION>/g, " ")
                    .replace(/<\/VERS>/g, "\u0001")
                    .replace(/<[^>]+>|^[^>]*>/g, " ")
            )
        )
    // short brackets there are words of the translators, the long ones are from the Septuagint too
    const second = secondBooks.map((book) => ` ${words(book.replace(/\[([^\]]*)\]/g, (_match, inside) => (words(inside).split(" ").length > 4 ? " " : inside)))} `)
    const inParentheses = secondBooks.map((book) => new Set((book.replace(/\(\d+:\d+\)/g, "").match(/\([^)]*\)/g) || []).map(words)))

    // the punctuation is better there, it never had to close the gaps of the left out words
    const secondVerses = secondBooks.map((book) => {
        const verses = new Map()
        book.split("\u0001").forEach((verse) => {
            const clean = tidy(verse.replace(/\(\d+:\d+\)/g, "").replace(/\[([^\]]*)\]/g, (_match, inside) => (words(inside).split(" ").length > 4 ? "" : inside)))
            if (words(clean) && !/[[\]]/.test(clean)) verses.set(words(clean), clean)
        })
        return verses
    })

    let kept = 0
    let removed = 0
    const result = books.map((chapters, bookIndex) =>
        chapters.slice(0, CHAPTERS[bookIndex]).map((verses, chapterIndex) => {
            // brackets can start in one verse and end in another
            const joined = verses.map((a) => a.replace(/<note>[\s\S]*?<\/note>|<title[\s\S]*?<\/title>/g, "")).join("\n")
            const isNewTestament = bookIndex > 38
            // a typo in the source
            const text = bookIndex === 19 && chapterIndex === 28 ? joined.replace("[него", "него") : joined.replace(/ В Славянской Библии[^\n]*/, "")

            const cleaned = text.replace(/\[([^\]]*)\]/g, (_match, inside, index) => {
                if (!words(inside)) return ""
                if (isNewTestament) return words(inside).split(" ").length > 3 ? `(${inside})` : inside

                const before = words(text.slice(0, index).replace(/\[[^\]]*\]/g, " "))
                    .split(" ")
                    .slice(-2)
                    .join(" ")
                const after = words(text.slice(index).replace(/\[[^\]]*\]/g, " "))
                    .split(" ")
                    .slice(0, 2)
                    .join(" ")
                const isInBoth = second[bookIndex].includes(` ${[before, words(inside), after].filter(Boolean).join(" ")} `)
                if (isInBoth) kept++
                else removed++
                if (isInBoth && inParentheses[bookIndex].has(words(inside))) return `(${inside})`
                return isInBoth ? inside : inside.replace(/[^\n]/g, "")
            })

            const list = cleaned.split("\n").map((verse) => tidy(verse.replace(/ - /g, " – ").replace(/ — /g, " – ")).replace(/^[,;:.]\s*/, ""))
            if (bookIndex === 18 && chapterIndex === 113) {
                // the last two verses are joined in the source
                const [first, last] = list[7].split(" Буду ходить")
                list.splice(7, 2, first, `Буду ходить${last}`)
            }

            return list
                .map((verse, i) => (verse && (i === 0 || /[.!?"»]$/.test(list[i - 1])) ? verse[0].toUpperCase() + verse.slice(1) : verse))
                .filter(Boolean)
                .map((verse) => (secondVerses[bookIndex].get(words(verse)) || verse).replace(/([а-яё])–([а-яё])/gi, "$1-$2"))
        })
    )
    console.log(`Synodal: ${removed} additions left out, ${kept} are in both editions`)
    return result
}

// SERBIAN (Đura Daničić, Vuk Karadžić)
// Each of the two sources has verses joined at the end of some chapters, the other one shows where they are divided.

async function readSerbian() {
    const ekavian = await readScrollmapper("sr", "SrKDEkavski")
    const ijekavian = await readScrollmapper("sr", "SrKDIjekav")
    let divided = 0

    ekavian.forEach((chapters, b) => {
        chapters.forEach((_, c) => {
            const one = (ekavian[b][c] = dropEmptyEnd(ekavian[b][c]))
            const two = (ijekavian[b][c] = dropEmptyEnd(ijekavian[b][c]))
            if (one.length === two.length) return

            const [short, long] = one.length < two.length ? [one, two] : [two, one]
            const last = short.length - 1
            short.splice(last, 1, ...divide(short[last], long.slice(last)))
            divided++
            if (short.some((a) => !a) || short.length !== long.length) throw new Error(`Serbian ${b + 1} ${c + 1}`)
        })
    })
    console.log(`Serbian: ${divided} chapters with joined verses divided`)
    return { ekavian, ijekavian }
}

function divide(text, pieces) {
    const result = []
    let rest = text
    pieces.slice(0, -1).forEach((piece, i) => {
        const nextStart = pieces[i + 1]
        let best = { score: Infinity, index: -1 }
        for (let index = 1; index < rest.length; index++) {
            if (rest[index] !== " ") continue
            const start = rest.slice(index + 1, index + 31)
            const score = distance(start.toLowerCase(), nextStart.slice(0, 30).toLowerCase()) + Math.abs(index - piece.length) / 10
            if (score < best.score) best = { score, index }
        }
        result.push(rest.slice(0, best.index))
        rest = rest.slice(best.index + 1)
    })
    return [...result, rest]
}

function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i)
    for (let i = 1; i <= a.length; i++) {
        const next = [i]
        for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
        row = next
    }
    return row[b.length]
}

// ENGLISH

const cleanEnglish = (books, change = (a) => a) => books.map((chapters) => chapters.map((verses) => dropEmptyEnd(verses.map((verse) => tidy(change(verse))))))
const noHebrewLetters = (text) => text.replace(/[\u0590-\u05ff]+\.?/g, "")

// WRITING

function write(id, language, abbreviation, books) {
    if (only.length && !only.includes(id)) return

    const names = BOOK_NAMES[language]
    const bible = { abbreviation, books: books.map((chapters, i) => ({ name: names[i][0], abbreviation: names[i][1], chapters })) }

    const json = Buffer.from(JSON.stringify(bible))
    const compressed = zlib.brotliCompressSync(json, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: Number(process.env.QUALITY || 11), [zlib.constants.BROTLI_PARAM_LGWIN]: 24, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: json.length } })
    fs.mkdirSync(OUTPUT, { recursive: true })
    fs.writeFileSync(path.join(OUTPUT, `${id}.json.br`), compressed)

    const verses = books.flat(2)
    const odd = verses.filter((a) => /[<>[\]{}¶\u0590-\u05ff]|\d/.test(a))
    console.log(`${id}: ${verses.length} verses, ${verses.filter((a) => !a).length} empty, ${odd.length} with odd characters, ${Math.round(compressed.length / 1024)} KB`)
    if (odd.length) console.log("   ", odd.slice(0, 3))
}

async function build() {
    write("rst", "ru", "RST", await readSynodal())

    write("rusfb", "ru", "БС", await readEbible("rusfb"))
    write("nsp", "sr", "НСП", await readEbible("srponspc"))
    write("nsp-latin", "sr-latin", "NSP", await readEbible("srponstl"))

    const serbian = await readSerbian()
    write("sr-ek", "sr", "ДК", serbian.ekavian)
    write("sr-ijek", "sr-ijek", "ДК", serbian.ijekavian)

    write(
        "kjv",
        "en",
        "KJV",
        cleanEnglish(await readScrollmapper("en", "KJV"), (a) => noHebrewLetters(a).replace(/–/g, "-").replace(/[[\]]/g, ""))
    )
    write("bsb", "en", "BSB", cleanEnglish(await readScrollmapper("en", "BSB")))
    write("web", "en", "WEB", cleanEnglish(await readUsfx("eng-web.usfx.xml")))
    write(
        "asv",
        "en",
        "ASV",
        cleanEnglish(await readScrollmapper("en", "ASV"), (a) => noHebrewLetters(a).replace(/[[\]]/g, ""))
    )
    write(
        "ylt",
        "en",
        "YLT",
        cleanEnglish(await readScrollmapper("en", "YLT"), (a) => a.replace(/`/g, "'"))
    )
    write(
        "darby",
        "en",
        "DBY",
        cleanEnglish(await readZefania("eng-darby.zefania.xml"), (a) => a.replace(/[[\]{}*]/g, ""))
    )
}

build().catch((err) => {
    console.error(err)
    process.exit(1)
})
