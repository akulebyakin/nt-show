// The language of the Bible is chosen on its own, it does not follow the language of the program

import { get } from "svelte/store"
import type { BibleCategories } from "../../../../types/Tabs"
import { drawerTabsData, language, scriptures, scriptureSettings } from "../../../stores"
import { setDrawerTabData } from "../../helpers/historyHelpers"

// always offered, in this order
export const MAIN_LANGUAGES = ["ru", "en", "sr"]
export const OTHER_LANGUAGE = "other"

type BuiltinBible = { id: string; language: string; name: string; copyright: string }

const PUBLIC_DOMAIN = "Public Domain"
// the licence asks for this notice and for the full name, and the text may not be changed
const BIBLICA = "© 2005, 2017 Biblica, Inc. Biblica® Open New Serbian Translation™, CC BY-SA 4.0. “Biblica” is a trademark registered in the United States Patent and Trademark Office by Biblica, Inc. Used with permission."

// Bibles that come with NT Show and work without internet. The first one of a language is the main one.
export const builtinBibles: BuiltinBible[] = [
    { id: "nt_rst", language: "ru", name: "Синодальный перевод", copyright: PUBLIC_DOMAIN },
    { id: "nt_rusfb", language: "ru", name: "Библия свободы (черновой перевод)", copyright: PUBLIC_DOMAIN },
    { id: "nt_kjv", language: "en", name: "King James Version", copyright: PUBLIC_DOMAIN },
    { id: "nt_bsb", language: "en", name: "Berean Standard Bible", copyright: PUBLIC_DOMAIN },
    { id: "nt_web", language: "en", name: "World English Bible", copyright: PUBLIC_DOMAIN },
    { id: "nt_asv", language: "en", name: "American Standard Version", copyright: PUBLIC_DOMAIN },
    { id: "nt_ylt", language: "en", name: "Young's Literal Translation", copyright: PUBLIC_DOMAIN },
    { id: "nt_darby", language: "en", name: "Darby Bible", copyright: PUBLIC_DOMAIN },
    { id: "nt_sr-ek", language: "sr", name: "Даничић-Караџић (екавица)", copyright: PUBLIC_DOMAIN },
    { id: "nt_sr-ek-lat", language: "sr", name: "Daničić-Karadžić (ekavica)", copyright: PUBLIC_DOMAIN },
    { id: "nt_nsp", language: "sr", name: "Biblica® Нови српски превод, слободна права", copyright: BIBLICA },
    { id: "nt_nsp-latin", language: "sr", name: "Biblica® Novi srpski prevod, slobodna prava", copyright: BIBLICA },
    { id: "nt_sr-ijek", language: "sr", name: "Даничић-Караџић (ијекавица)", copyright: PUBLIC_DOMAIN },
    { id: "nt_sr-ijek-lat", language: "sr", name: "Daničić-Karadžić (ijekavica)", copyright: PUBLIC_DOMAIN }
]

// LANGUAGE

// API lists use three letters, everything else two
const SHORT_CODES: { [code: string]: string } = {
    rus: "ru",
    eng: "en",
    srp: "sr",
    ukr: "uk",
    hrv: "hr",
    bos: "bs",
    bul: "bg",
    bel: "be",
    mkd: "mk",
    slv: "sl",
    deu: "de",
    ger: "de",
    fra: "fr",
    fre: "fr",
    spa: "es",
    por: "pt",
    ita: "it",
    pol: "pl",
    ces: "cs",
    cze: "cs",
    slk: "sk",
    hun: "hu",
    ron: "ro",
    rum: "ro",
    ell: "el",
    nld: "nl",
    dut: "nl",
    nor: "no",
    nob: "no",
    nno: "no",
    nb: "no",
    nn: "no",
    swe: "sv",
    dan: "da",
    fin: "fi",
    est: "et",
    lav: "lv",
    lit: "lt",
    tur: "tr",
    heb: "he",
    arb: "ar",
    ara: "ar",
    zho: "zh",
    cmn: "zh",
    kor: "ko",
    jpn: "ja"
}

export function normalizeLanguage(code: string | undefined) {
    const main = (code || "").toLowerCase().split(/[-_]/)[0]
    return SHORT_CODES[main] || main
}

// FreeShow adds these to every new installation
const ENGLISH_DEFAULTS = ["kjv", "asv", "web", "wmb", "bsb"]

export function getBibleLanguage(id: string, bible: BibleCategories | undefined): string {
    if (!bible) return OTHER_LANGUAGE
    const known = normalizeLanguage(bible.language || bible.metadata?.language)
    if (known) return known
    if (ENGLISH_DEFAULTS.includes(id)) return "en"

    // imported before languages were saved
    const name = `${bible.customName || ""} ${bible.name || ""}`
    if (/[ђјљњћџ]/i.test(name) || /\b(srpski|karad[žz]i[ćc]|dani[čc]i[ćc])/i.test(name)) return "sr"
    if (/[іїєґ]/i.test(name)) return "uk"
    if (/[а-я]/i.test(name) || /\b(synodal|russian)\b/i.test(name)) return "ru"
    if (/\b(english|king james|version|standard)\b/i.test(name)) return "en"
    return OTHER_LANGUAGE
}

// "Русский", "English", "Српски"
export function getLanguageName(code: string, inLanguage = code) {
    try {
        const name = new Intl.DisplayNames([inLanguage.replace("_", "-")], { type: "language" }).of(code) || code
        return name[0].toUpperCase() + name.slice(1)
    } catch {
        return code.toUpperCase()
    }
}

export function sortLanguages(codes: string[]) {
    const order = [normalizeLanguage(get(language)), ...MAIN_LANGUAGES]
    const position = (code: string) => (code === OTHER_LANGUAGE ? 1000 : order.includes(code) ? order.indexOf(code) : 100)
    return [...new Set(codes)].sort((a, b) => position(a) - position(b) || a.localeCompare(b))
}

// ADD

function toCategory({ id, language, name, copyright }: BuiltinBible) {
    return { id, name, language, builtin: true, metadata: { copyright } } as unknown as BibleCategories
}

export function addBuiltinBible(id: string) {
    const bible = builtinBibles.find((a) => a.id === id)
    if (!bible || get(scriptures)[id]) return

    scriptures.update((a) => {
        a[id] = toCategory(bible)
        return a
    })
}

/** Once: add a Bible in each main language, and open the one in the language of the program instead of the English default. */
export function addMainBibles() {
    if (get(scriptureSettings).mainBiblesAdded) return

    MAIN_LANGUAGES.forEach((code) => addBuiltinBible(builtinBibles.find((a) => a.language === code)!.id))
    scriptureSettings.update((a) => ({ ...a, mainBiblesAdded: true }))

    const current = get(drawerTabsData).scripture?.activeSubTab || ""
    const isUntouched = !get(scriptures)[current] || ENGLISH_DEFAULTS.includes(current)
    const own = builtinBibles.find((a) => a.language === normalizeLanguage(get(language)))
    if (isUntouched && own) setDrawerTabData("scripture", own.id)
}

// CHOOSE

/** Open the Bible that was used last in this language. The place in the text stays the same. */
export function openBibleLanguage(code: string) {
    const list = Object.entries(get(scriptures)).filter(([id, a]) => a && !a.collection && getBibleLanguage(id, a) === code)
    const last = get(scriptureSettings).lastBibles?.[code]

    let id = list.find(([id]) => id === last)?.[0] || list.find(([_id, a]) => a.favorite)?.[0] || list.find(([_id, a]) => !a.api)?.[0] || list[0]?.[0]
    if (!id) {
        id = builtinBibles.find((a) => a.language === code)?.id
        if (!id) return
        addBuiltinBible(id)
    }

    setDrawerTabData("scripture", id)
}

export function rememberBible(id: string) {
    const bible = get(scriptures)[id]
    if (!bible || bible.collection) return

    const code = getBibleLanguage(id, bible)
    if (get(scriptureSettings).lastBibles?.[code] === id) return
    scriptureSettings.update((a) => ({ ...a, lastBibles: { ...(a.lastBibles || {}), [code]: id } }))
}
