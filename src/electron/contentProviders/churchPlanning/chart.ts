// Church Planning charts are ChordPro. This reads the sung words of each section, with the place of every chord.
// (converters/chordpro.ts does the same for files, but it runs in the interface and needs its stores.)

export type ChartLine = { text: string; chords: { pos: number; key: string }[] }
export type ChartSection = { label: string; group: string; lines: ChartLine[] }

// environment name -> name shown when the section has no label, and the group of NT Show
const SECTION_KINDS: { [key: string]: { label: string; group: string } } = {
    verse: { label: "Verse", group: "verse" },
    chorus: { label: "Chorus", group: "chorus" },
    bridge: { label: "Bridge", group: "bridge" },
    intro: { label: "Intro", group: "intro" },
    prechorus: { label: "Pre-Chorus", group: "pre_chorus" },
    pre_chorus: { label: "Pre-Chorus", group: "pre_chorus" },
    interlude: { label: "Interlude", group: "break" },
    instrumental: { label: "Instrumental", group: "break" },
    tag: { label: "Tag", group: "tag" },
    outro: { label: "Outro", group: "outro" }
}
const SHORT_FORMS: { [key: string]: string } = { sov: "verse", soc: "chorus", sob: "bridge", sot: "tab", sog: "grid" }
// notation, not words to sing
const NOTATION = ["tab", "grid", "abc", "ly", "svg", "textblock"]

// older charts mark every section as a verse, and only the label says what it is; most specific first
const LABEL_GROUPS: [RegExp, string][] = [
    [/пред[- ]?припев|pre[- ]?chorus|predrefren|предрефрен/i, "pre_chorus"],
    [/припев|приспів|chorus|refrain|refren|рефрен/i, "chorus"],
    [/бридж|мост|bridge/i, "bridge"],
    [/интро|вступление|intro|uvod|увод/i, "intro"],
    [/проигрыш|вставка|instrumental|interlude/i, "break"],
    [/аутро|окончание|концовка|outro|ending/i, "outro"],
    [/^tag\b|^т[эе]г(?![а-яё])/i, "tag"]
]

const DIRECTIVE = /^\{\s*([a-z_0-9]+)\s*(?::\s*(.*?))?\s*\}$/i
// "(x2)", "2x": how many times something is played, not words
const TIMES = "(?:[x×х]\\s*\\d+|\\d+\\s*[x×х])"
const REPEAT_ALONE = new RegExp(`^\\(?\\s*${TIMES}\\s*\\)?$`, "i")
const REPEAT_AT_END = new RegExp(`\\s+\\(\\s*${TIMES}\\s*\\)$`, "i")

/** The sections in the order of the chart. `includeEmpty`: also the ones without words, such as an intro. */
export function parseChart(chart: string | null | undefined, includeEmpty = false): ChartSection[] {
    const sections: ChartSection[] = []
    let current: ChartSection | null = null
    let isNotation = false

    for (const rawLine of (chart || "").split(/\r\n|\r|\n/)) {
        const trimmed = rawLine.trim()
        if (!trimmed || trimmed.startsWith("#")) continue

        const directive = trimmed.match(DIRECTIVE)
        if (directive) {
            const name = directive[1].toLowerCase()
            const kind = SHORT_FORMS[name] || name.match(/^start_of_(.+)$/)?.[1]
            if (kind) {
                isNotation = NOTATION.includes(kind)
                current = isNotation ? null : createSection(kind, directive[2] || "")
                if (current) sections.push(current)
            } else if (/^(end_of_.+|eo[a-z])$/.test(name)) isNotation = false
            continue
        }
        if (isNotation) continue

        const line = parseLine(rawLine)
        if (!line) continue

        if (!current) {
            current = { label: "", group: "verse", lines: [] }
            sections.push(current)
        }
        current.lines.push(line)
    }

    return includeEmpty ? sections : sections.filter((a) => a.lines.length)
}

function createSection(kind: string, value: string): ChartSection {
    const known = SECTION_KINDS[kind]
    const label = value.trim() || known?.label || capitalize(kind.replace(/_/g, " "))

    let group = known?.group || ""
    if (!group || group === "verse") group = LABEL_GROUPS.find(([words]) => words.test(value))?.[1] || group

    return { label, group, lines: [] }
}

export function parseLine(rawLine: string): ChartLine | null {
    let words = ""
    const chords: ChartLine["chords"] = []
    rawLine.split(/(\[[^\]]*\])/).forEach((part) => {
        if (!part.startsWith("[") || !part.endsWith("]")) words += part
        else if (part.slice(1, -1).trim()) chords.push({ pos: words.length, key: part.slice(1, -1).trim() })
    })

    const text = words.trim().replace(REPEAT_AT_END, "")
    if (!text || REPEAT_ALONE.test(text)) return null

    const indent = words.length - words.trimStart().length
    return { text, chords: chords.map((a) => ({ ...a, pos: Math.min(text.length, Math.max(0, a.pos - indent)) })) }
}

/** What a label says the section is, or "" */
export const getLabelGroup = (label: string) => LABEL_GROUPS.find(([words]) => words.test(label))?.[1] || (/куплет|verse|strofa|строфа/i.test(label) ? "verse" : "")

const ROMAN: { [key: string]: number } = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9 }
/** "2 куплет", "Verse 2" and "Куплет II" are number 2, null without a number */
export function getLabelNumber(label: string): number | null {
    const digits = label.match(/\d{1,2}/)
    if (digits) return Number(digits[0])
    const roman = label.trim().match(/(?:^|\s)([IVX]+)[.:]?$/)
    return (roman && ROMAN[roman[1]]) || null
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
