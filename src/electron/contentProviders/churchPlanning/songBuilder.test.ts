import { describe, expect, it } from "vitest"
import type { Show } from "../../../types/Show"
import { parseChart } from "./chart"
import { buildSong, getLayoutId, getPlan, type ChurchPlanningArrangement, type ChurchPlanningSong } from "./songBuilder"

const CHART = `{title: Demo}
{start_of_verse: Куплет 1}
[G]Первая [D/F#]строка
Вторая строка (x2)
Третья строка
{end_of_verse}

{start_of_chorus: Припев}
  [C]Ово је рефрен
{end_of_chorus}

{start_of_verse: Куплет 2}
Čujem žamor, đak šeta
{end_of_verse}

{start_of_chorus: Припев}
[C]Ово је рефрен
{end_of_chorus}

{start_of_instrumental}
[G] [D]
{end_of_instrumental}`

const song: ChurchPlanningSong = { id: 7, title: "Демо", artist: "Хор", ccliNumber: "123", defaultKey: "G", chordChart: CHART }

function arrangement(id: number, order: [string, number | null][], data: Partial<ChurchPlanningArrangement> = {}): ChurchPlanningArrangement {
    return { id, name: `Arrangement ${id}`, isDefault: false, chordChart: null, sections: order.map(([label, repeatCount], position) => ({ position, label, chordproLabel: null, repeatCount })), ...data }
}

const played = (show: Show, layoutId: string) => show.layouts[layoutId].slides.map((a) => show.slides[a.id].group)

describe("Church Planning chart", () => {
    it("reads words, chords and groups", () => {
        const sections = parseChart(CHART)
        expect(sections.map((a) => [a.label, a.group])).toEqual([
            ["Куплет 1", "verse"],
            ["Припев", "chorus"],
            ["Куплет 2", "verse"],
            ["Припев", "chorus"]
        ])
        expect(sections[0].lines[0]).toEqual({
            text: "Первая строка",
            chords: [
                { pos: 0, key: "G" },
                { pos: 7, key: "D/F#" }
            ]
        })
        expect(sections[0].lines[1].text).toBe("Вторая строка")
        // the chord moves with the words when the indent is removed
        expect(sections[1].lines[0]).toEqual({ text: "Ово је рефрен", chords: [{ pos: 0, key: "C" }] })
        expect(sections[2].lines[0].text).toBe("Čujem žamor, đak šeta")
    })

    it("reads the kind from the label of an old chart, and words without a section", () => {
        expect(parseChart("Слова\n{sov: Предприпев}\nЕщё\n{eov}").map((a) => a.group)).toEqual(["verse", "pre_chorus"])
    })

    it("keeps sections without words when asked", () => {
        expect(parseChart(CHART, true).map((a) => a.label)).toEqual(["Куплет 1", "Припев", "Куплет 2", "Припев", "Instrumental"])
    })

    it("has nothing without a chart", () => {
        expect(parseChart(null)).toEqual([])
    })
})

describe("Church Planning song", () => {
    it("shows two lines on a slide and keeps a repeated section once", () => {
        const show = buildSong(song, [])
        // verse 1 has three lines, the chorus is written twice, the instrumental is one empty slide
        expect(Object.keys(show.slides)).toHaveLength(5)
        expect(played(show, show.settings.activeLayout)).toEqual(["Куплет 1", "Припев", "Куплет 2", "Припев", "Instrumental"])
        expect(show.meta).toEqual({ title: "Демо", artist: "Хор", CCLI: "123", key: "G" })
    })

    it("follows the arrangement: order, repeats, and verses left out", () => {
        const show = buildSong(song, [
            arrangement(1, [
                ["Припев", 2],
                ["Куплет 2", null],
                ["Instrumental", 1]
            ])
        ])
        expect(played(show, getLayoutId(1))).toEqual(["Припев", "Припев", "Куплет 2", "Instrumental"])
        expect(show.slides[show.layouts[getLayoutId(1)].slides[3].id].items).toEqual([])
    })

    it("finds the words when the arrangement and the chart name the parts differently", () => {
        const chart = ["Интро", "Куплет I", "Припев I", "Куплет II", "Припев II", "Аутро"].map((a, i) => `{sov: ${a}}\n${i % 5 ? `Слова ${a}` : "[G]"}\n{eov}`).join("\n")
        const types = ["INTRO", "VERSE", "CHORUS", "VERSE", "CHORUS", "TAG", "OUTRO"]
        const labels = ["Интро", "1 куплет", "Припев", "2 куплет", "Припев", "Тэг", "Аутро"]
        const sections = labels.map((label, i) => ({ position: i + 1, label, type: types[i], chordproLabel: null, repeatCount: i === 4 ? 2 : 1 }))
        const item = arrangement(1, [], { sections })
        const show = buildSong({ ...song, chordChart: chart }, [item])

        expect(played(show, getLayoutId(1))).toEqual([...labels.slice(0, 5), "Припев", "Тэг", "Аутро"])
        const words = show.layouts[getLayoutId(1)].slides.map((a) => show.slides[a.id].items[0]?.lines?.[0].text[0].value)
        expect(words).toEqual([undefined, "Слова Куплет I", "Слова Припев I", "Слова Куплет II", "Слова Припев II", "Слова Припев II", undefined, undefined])
        // the song as it is written takes the same slides, "Припев III" would only be a copy
        expect(show.layouts[getLayoutId(null)].slides.slice(1, 5)).toEqual(show.layouts[getLayoutId(1)].slides.slice(1, 5))
        expect(getPlan(item, show)[4]).toEqual({ position: 5, label: "Припев", group: "chorus", repeats: 2, slides: 1 })
    })

    it("takes the slides as Church Planning has cut them", () => {
        // the sample of Church Planning
        const verse = ["[G]О, благодать, спа[C]сён то[G]бой", "Я из пучины [D]бед"]
        const chorus = ["[C]Пою хва[G]лу Тебе", "[D]Пою всю [G]жизнь"]
        const parts = [
            { part: 1, label: "Интро", type: "INTRO" },
            { part: 2, label: "1 куплет", type: "VERSE" },
            { part: 3, label: "Припев", type: "CHORUS" },
            { part: 4, label: "Припев", type: "CHORUS" }
        ]
        const slides = [[], verse, ["Был слеп и [D]вижу [G]свет"], chorus, chorus].map((lines, i) => ({ number: i + 1, part: [1, 2, 2, 3, 4][i], lines }))
        const item = arrangement(1, [
            ["Интро", 1],
            ["1 куплет", 1],
            ["Припев", 2]
        ])
        const show = buildSong(song, [item], { 1: { parts, slides } })

        expect(played(show, getLayoutId(1))).toEqual(["Интро", "1 куплет", "Припев", "Припев"])
        const layout = show.layouts[getLayoutId(1)].slides
        expect(show.slides[layout[1].id].children).toHaveLength(1)
        expect(show.slides[layout[1].id].items[0].lines![0].chords!.map((a) => [a.pos, a.key])).toEqual([
            [0, "G"],
            [17, "C"],
            [23, "G"]
        ])
        expect(layout[2].id).toBe(layout[3].id)
        expect(getPlan(item, show).map((a) => a.slides)).toEqual([1, 2, 1])
    })

    it("uses the chart of the arrangement when it has one", () => {
        const show = buildSong(song, [arrangement(1, [], { chordChart: "{soc}\nДругие слова\n{eoc}" })])
        expect(played(show, getLayoutId(1))).toEqual(["Chorus"])
    })

    it("opens the default arrangement", () => {
        expect(buildSong(song, [arrangement(1, []), arrangement(2, [], { isDefault: true })]).settings.activeLayout).toBe(getLayoutId(2))
    })

    it("is the same show every time, in any order of arrangements", () => {
        const a = arrangement(1, [["Припев", 1]])
        const b = arrangement(2, [["Куплет 1", 1]])
        const content = ({ timestamps: _, ...show }: Show) => JSON.stringify(show)
        expect(content(buildSong(song, [a, b]))).toBe(content(buildSong(song, [b, a])))
    })

    it("works without a chart", () => {
        const show = buildSong({ ...song, chordChart: null }, [arrangement(1, [["Verse 1", 1]])])
        expect(show.slides).toEqual({})
        expect(show.layouts[getLayoutId(1)].slides).toEqual([])
    })
})
