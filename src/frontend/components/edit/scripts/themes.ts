// NT Show: themes (the look of a song) are stored as templates.
// Here: a theme made from a slide, a copy of a theme, and moving between a song and its theme.

import type { MediaSettings } from "../../../../types/Main"
import { get } from "svelte/store"
import { uid } from "uid"
import type { LayoutRef, Media, Slide, Template } from "../../../../types/Show"
import { activeEdit, activePage, activeShow, categories, media, refreshEditSlide, showsCache, templateCategories, templates } from "../../../stores"
import { translateText } from "../../../utils/language"
import { getAccess } from "../../../utils/profile"
import { slideHasAction } from "../../actions/actions"
import { clone } from "../../helpers/array"
import { history } from "../../helpers/history"
import { getMediaLayerType } from "../../helpers/media"
import { getLayoutRef } from "../../helpers/show"
import { slideToTheme, themeSignature } from "./themeData"

/** the background seen on a slide: its own, or one still running from a slide before it */
function getVisibleBackground(ref: LayoutRef[], index: number, showMedia: { [key: string]: Media }) {
    const getBackground = (id: string | undefined) => {
        const data: any = showMedia[id || ""]
        // online videos can't be the background of a theme
        if (!data?.path || data.type === "player") return { path: "" }
        return { path: data.path as string, settings: data.settings as MediaSettings | undefined }
    }

    const own = ref[index]?.data?.background
    if (own) return getBackground(own)

    let background: ReturnType<typeof getBackground> = { path: "" }
    ref.slice(0, index + 1).forEach(({ data }) => {
        if (!data || data.disabled) return
        if (slideHasAction(data.actions, "clear_background")) background = { path: "" }
        else if (data.background) {
            background = getBackground(data.background)
            const path = background.path
            if (showMedia[data.background]?.loop === false || getMediaLayerType(path, get(media)[path]) === "foreground") background = { path: "" }
        }
    })
    return background
}

function uniqueName(name: string) {
    const names = Object.values(get(templates)).map((a) => a?.name)
    let newName = name
    for (let i = 2; names.includes(newName); i++) newName = `${name} ${i}`
    return newName
}

function addTheme(theme: Template) {
    const id = uid()
    history({ id: "UPDATE", newData: { data: theme }, oldData: { id }, location: { page: "edit", id: "template" } })
    return id
}

/** a song name is a good start for the name of its theme */
export function getNewThemeName(showId: string) {
    return uniqueName(get(showsCache)[showId]?.name || translateText("nt.theme"))
}

/** returns the id of the new theme */
export function createThemeFromSlide(showId: string, slideIndex: number, name = "") {
    const show = get(showsCache)[showId]
    const ref = getLayoutRef(showId)
    const slide: Slide | undefined = show?.slides?.[ref[slideIndex]?.id]
    if (!show || !slide) return ""

    // next to the theme that the song has now, so it's easy to find
    const category = get(templates)[show.settings?.template || ""]?.category || null
    const isHidden = !!get(templateCategories)[category || ""]?.isArchive

    const slideBackground = slide.settings?.backgroundImage ? { path: slide.settings.backgroundImage, settings: slide.settings.backgroundSettings } : getVisibleBackground(ref, slideIndex, show.media || {})
    const theme = slideToTheme(slide, {
        name: name.trim() || getNewThemeName(showId),
        category: isHidden ? null : category,
        backgroundPath: slideBackground.path,
        backgroundSettings: slideBackground.settings,
        sampleText: translateText("example.text")
    })
    return addTheme(theme)
}

export function duplicateTheme(id: string) {
    const theme = clone(get(templates)[id])
    if (!theme) return ""

    delete theme.isDefault
    theme.name = uniqueName(theme.name)
    return addTheme(theme)
}

/** the theme that a song has: the one of its category goes first */
export function getShowThemeId(showId: string) {
    const show = get(showsCache)[showId]
    return get(categories)[show?.category || ""]?.template || show?.settings?.template || ""
}

/** the category sets the theme, or the song can't be changed */
export function canSetTheme(showId: string) {
    const show = get(showsCache)[showId]
    if (!show || show.locked || get(categories)[show.category || ""]?.template) return false

    const profile = getAccess("shows")
    return profile.global !== "read" && profile[show.category || ""] !== "read"
}

export function applyTheme(id: string) {
    const showId = get(activeShow)?.id || ""
    if (!get(templates)[id] || !canSetTheme(showId)) return

    history({ id: "TEMPLATE", newData: { id, data: { createItems: true } }, location: { page: "none", override: "show#" + showId } })
}

// EDITOR

// what the theme looked like when it was opened from the song
let opened: { id: string; slide: number; signature: string } | null = null

export function openTheme(id: string) {
    const theme = get(templates)[id]
    if (!theme) return

    const current = get(activeEdit)
    // from one theme to another: the slide to go back to stays
    const slide = current.id ? (opened?.slide ?? 0) : (current.slide ?? 0)
    opened = { id, slide, signature: themeSignature(theme) }

    activeEdit.set({ type: "template", id, items: [] })
    refreshEditSlide.set(true)
    activePage.set("edit")
}

/** back to the song, which gets what was added to or removed from its theme */
export function closeTheme() {
    const showId = get(activeShow)?.id || ""
    const themeId = get(activeEdit).id || ""
    const theme = get(templates)[themeId]

    activeEdit.set({ type: "show", slide: opened?.slide ?? 0, items: [], showId })

    if (theme && getShowThemeId(showId) === themeId) {
        const isSameSet = opened?.id === themeId && opened.signature === themeSignature(theme)
        // the font, colors and positions only: this is what opening a song does too
        if (isSameSet || !canSetTheme(showId)) history({ id: "TEMPLATE", save: false, newData: { id: themeId, data: { createItems: false } }, location: { page: "show" } })
        else applyTheme(themeId)
    }

    opened = null
    refreshEditSlide.set(true)
}
