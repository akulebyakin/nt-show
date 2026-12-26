import type { ProjectShowRef } from "../../../types/Projects"

/**
 * NT Show: a section with nothing under it is not a heading but a part of the service by itself
 * (a children's choir, announcements, a sermon), so the playlist shows it as a normal item.
 */
export function isServicePart(items: (ProjectShowRef | null | undefined)[], index: number) {
    if (items[index]?.type !== "section") return false
    const next = items[index + 1]
    return !next || next.type === "section"
}

// parts of words, so that they work with different endings: English, Russian and Serbian
const PART_ICONS: [RegExp, string][] = [
    [/announce|notices|объявлен|obaveštenj|obavešten|обавештењ/, "campaign"],
    [/sermon|preach|message|проповед|слово|propoved|проповед/, "book"],
    [/pray|молитв|molitv/, "hand"],
    [/communion|supper|причасти|вечеря|pričest|причест/, "cup"],
    [/offering|пожертвован|prilog|прилог/, "heart"],
    [/baptis|крещени|kršten|крштењ/, "drop"],
    [/theat|drama|sketch|театр|сценк|спектакл|pozorišt|позоришт/, "party"],
    [/choir|хор(?!о[шв])|\bhor(a|ovi)?\b/, "group"],
    [/child|kids|дет(и|ей|ск)|deca|dečij|деца|дечиј/, "face"],
    [/testimon|interview|свидетельств|интервью|svedočanstv|сведочанств/, "voice"],
    [/worship|song|music|прославлен|песн|музык|гимн|slavljenj|pesm|песм/, "song"],
    [/break|coffee|\btea\b|перерыв|кофе|(^|\s)чай|pauza|пауза/, "food"],
    [/welcome|greeting|приветстви|dobrodošl|добродошл/, "conversation"],
    [/christmas|рождеств|božić|божић/, "star"]
]

/** Icon (from the custom icons) that fits the name of the part */
export function getServicePartIcon(name: string | undefined) {
    const text = (name || "").toLowerCase()
    return PART_ICONS.find(([words]) => words.test(text))?.[1] || "event"
}
