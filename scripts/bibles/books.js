// Names and short names of the books. The short names are used by the search too ("Ин 3:16").

const BOOK_IDS = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" ")

const parse = (text) =>
    text
        .trim()
        .split(/\s*,\s*/)
        .map((a) => a.split("|"))

const BOOK_NAMES = {
    ru: parse(`Бытие|Быт, Исход|Исх, Левит|Лев, Числа|Чис, Второзаконие|Втор, Иисус Навин|Нав, Судьи|Суд, Руфь|Руф, 1 Царств|1Цар, 2 Царств|2Цар, 3 Царств|3Цар, 4 Царств|4Цар,
        1 Паралипоменон|1Пар, 2 Паралипоменон|2Пар, Ездра|Езд, Неемия|Неем, Есфирь|Есф, Иов|Иов, Псалтирь|Пс, Притчи|Прит, Екклесиаст|Еккл, Песнь Песней|Песн, Исаия|Ис, Иеремия|Иер, Плач Иеремии|Плач, Иезекииль|Иез, Даниил|Дан,
        Осия|Ос, Иоиль|Иоил, Амос|Ам, Авдий|Авд, Иона|Ион, Михей|Мих, Наум|Наум, Аввакум|Авв, Софония|Соф, Аггей|Агг, Захария|Зах, Малахия|Мал,
        Матфея|Мф, Марка|Мк, Луки|Лк, Иоанна|Ин, Деяния|Деян, Римлянам|Рим, 1 Коринфянам|1Кор, 2 Коринфянам|2Кор, Галатам|Гал, Ефесянам|Еф, Филиппийцам|Флп, Колоссянам|Кол, 1 Фессалоникийцам|1Фес, 2 Фессалоникийцам|2Фес,
        1 Тимофею|1Тим, 2 Тимофею|2Тим, Титу|Тит, Филимону|Флм, Евреям|Евр, Иакова|Иак, 1 Петра|1Пет, 2 Петра|2Пет, 1 Иоанна|1Ин, 2 Иоанна|2Ин, 3 Иоанна|3Ин, Иуды|Иуд, Откровение|Откр`),
    sr: parse(`Постање|Пост, Излазак|Изл, Левитска|Лев, Бројеви|Бр, Поновљени закони|Понз, Исус Навин|ИНав, Судије|Суд, Рута|Рут, 1 Самуилова|1Сам, 2 Самуилова|2Сам, 1 Царевима|1Цар, 2 Царевима|2Цар,
        1 Дневника|1Дн, 2 Дневника|2Дн, Јездра|Језд, Немија|Нем, Јестира|Јест, Јов|Јов, Псалми|Пс, Приче Соломонове|Пр, Проповедник|Проп, Песма над песмама|Пнп, Исаија|Ис, Јеремија|Јер, Плач Јеремијин|Плач, Језекиљ|Јез, Данило|Дан,
        Осија|Ос, Јоило|Јоил, Амос|Ам, Авдија|Авд, Јона|Јон, Михеј|Мих, Наум|Наум, Авакум|Ав, Софонија|Соф, Агеј|Аг, Захарија|Зах, Малахија|Мал,
        Матеј|Мт, Марко|Мк, Лука|Лк, Јован|Јн, Дела апостолска|Дап, Римљанима|Рим, 1 Коринћанима|1Кор, 2 Коринћанима|2Кор, Галатима|Гал, Ефесцима|Еф, Филипљанима|Флп, Колошанима|Кол, 1 Солуњанима|1Сол, 2 Солуњанима|2Сол,
        1 Тимотеју|1Тим, 2 Тимотеју|2Тим, Титу|Тит, Филимону|Флм, Јеврејима|Јевр, Јаковљева|Јак, 1 Петрова|1Пет, 2 Петрова|2Пет, 1 Јованова|1Јн, 2 Јованова|2Јн, 3 Јованова|3Јн, Јудина|Јуд, Откривење|Отк`),
    en: parse(`Genesis|Gen, Exodus|Ex, Leviticus|Lev, Numbers|Num, Deuteronomy|Deut, Joshua|Josh, Judges|Judg, Ruth|Ruth, 1 Samuel|1Sam, 2 Samuel|2Sam, 1 Kings|1Kgs, 2 Kings|2Kgs, 1 Chronicles|1Chr, 2 Chronicles|2Chr, Ezra|Ezra, Nehemiah|Neh, Esther|Esth, Job|Job,
        Psalms|Ps, Proverbs|Prov, Ecclesiastes|Eccl, Song of Solomon|Song, Isaiah|Isa, Jeremiah|Jer, Lamentations|Lam, Ezekiel|Ezek, Daniel|Dan, Hosea|Hos, Joel|Joel, Amos|Amos, Obadiah|Obad, Jonah|Jonah, Micah|Mic, Nahum|Nah, Habakkuk|Hab, Zephaniah|Zeph, Haggai|Hag, Zechariah|Zech, Malachi|Mal,
        Matthew|Matt, Mark|Mark, Luke|Luke, John|John, Acts|Acts, Romans|Rom, 1 Corinthians|1Cor, 2 Corinthians|2Cor, Galatians|Gal, Ephesians|Eph, Philippians|Phil, Colossians|Col, 1 Thessalonians|1Thess, 2 Thessalonians|2Thess, 1 Timothy|1Tim, 2 Timothy|2Tim, Titus|Titus, Philemon|Phlm,
        Hebrews|Heb, James|Jas, 1 Peter|1Pet, 2 Peter|2Pet, 1 John|1John, 2 John|2John, 3 John|3John, Jude|Jude, Revelation|Rev`)
}
BOOK_NAMES["sr-ijek"] = BOOK_NAMES.sr.map(([name, short]) => [name === "Проповедник" ? "Проповједник" : name === "Песма над песмама" ? "Пјесма над пјесмама" : name === "Дела апостолска" ? "Дјела апостолска" : name, name === "Песма над песмама" ? "Пнп" : short])

const LATIN = Object.fromEntries("а:a б:b в:v г:g д:d ђ:đ е:e ж:ž з:z и:i ј:j к:k л:l љ:lj м:m н:n њ:nj о:o п:p р:r с:s т:t ћ:ć у:u ф:f х:h ц:c ч:č џ:dž ш:š".split(" ").map((a) => a.split(":")))
const toLatin = (text) => text.replace(/[а-џ]/gi, (letter) => (LATIN[letter] ? LATIN[letter] : LATIN[letter.toLowerCase()][0].toUpperCase() + LATIN[letter.toLowerCase()].slice(1)))
BOOK_NAMES["sr-latin"] = BOOK_NAMES.sr.map((names) => names.map(toLatin))

Object.entries(BOOK_NAMES).forEach(([language, names]) => {
    if (names.length !== 66) throw new Error(`${language}: ${names.length} book names`)
})

module.exports = { BOOK_IDS, BOOK_NAMES }
