import { describe, expect, it } from "vitest"
import type { Show } from "../../../types/Show"
import { parseChart } from "./chart"
import { buildSong, getLayoutId, type ChurchPlanningArrangement, type ChurchPlanningSong } from "./songBuilder"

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

    it("has nothing without a chart", () => {
        expect(parseChart(null)).toEqual([])
    })
})

describe("Church Planning song", () => {
    it("shows two lines on a slide and keeps a repeated section once", () => {
        const show = buildSong(song, [])
        // verse 1 has three lines, the chorus is written twice
        expect(Object.keys(show.slides)).toHaveLength(4)
        expect(played(show, show.settings.activeLayout)).toEqual(["Куплет 1", "Припев", "Куплет 2", "Припев"])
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
        expect(played(show, getLayoutId(1))).toEqual(["Припев", "Припев", "Куплет 2"])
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
