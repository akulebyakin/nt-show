// NT Show: turns a slide into a theme. No stores here, so it can be tested on its own.

import type { MediaSettings } from "../../../../types/Main"
import type { Item, Line, Slide, Template } from "../../../../types/Show"

type ThemeOptions = { name: string; category?: string | null; backgroundPath?: string; backgroundSettings?: MediaSettings; sampleText?: string }

const BULLET = /^\s*[-•]\s*/

export function slideToTheme(slide: Slide, { name, category = null, backgroundPath = "", backgroundSettings, sampleText = "" }: ThemeOptions): Template {
    const theme: Template = { name, color: null, category, items: (slide.items || []).filter(Boolean).map((item) => toThemeItem(item, sampleText)) }

    const settings: Template["settings"] = {}
    if (slide.settings?.color) settings.backgroundColor = slide.settings.color
    if (backgroundPath) settings.backgroundPath = backgroundPath
    if (backgroundPath && backgroundSettings) settings.backgroundSettings = JSON.parse(JSON.stringify(backgroundSettings))
    if (Object.keys(settings).length) theme.settings = settings

    return theme
}

function toThemeItem(slideItem: Item, sampleText: string): Item {
    const item: Item = JSON.parse(JSON.stringify(slideItem))

    // calculated for the text of this slide
    delete item.autoFontSize
    delete item.fromTemplate

    if (!item.lines) return item

    const isText = (item.type || "text") === "text"
    // a theme with a bullet adds it to every line of a song: one line starting with a dash is not a list
    const filledLines = item.lines.filter((line) => getText(line).trim())
    const isList = filledLines.length > 1 && filledLines.every((line) => BULLET.test(getText(line)))

    item.lines = item.lines.map((line) => toThemeLine(line, isList))
    if (isText && !filledLines.length && item.lines[0]?.text?.[0]) item.lines[0].text[0].value = sampleText

    return item
}

function toThemeLine(line: Line, isList: boolean): Line {
    const text = line.text || []
    // dynamic values ({show_name}) are the content of the theme
    if (getText(line).includes("{")) return { align: line.align || "", text }

    // one highlighted word should not change the look of every line: take the style most of the line has
    const main = text.reduce((longest, part) => ((part.value || "").length > (longest?.value || "").length ? part : longest), text[0])
    const value = getText(line)

    return { align: line.align || "", text: [{ value: isList ? value : value.replace(BULLET, ""), style: main?.style || "" }] }
}

function getText(line: Line) {
    return (line.text || []).reduce((value, part) => value + (part.value || ""), "")
}

/** changes when a song needs more than new styles: objects were added or removed, or the background is another one */
export function themeSignature(theme: Template) {
    const items = (theme.items || []).map((item) => [item.type || "text", item.src || ""])
    return JSON.stringify([items, theme.settings?.backgroundPath || "", theme.settings?.backgroundSettings || "", theme.settings?.overlayId || ""])
}
