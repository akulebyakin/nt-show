// NT Show: showing slides on the stage screens only, while the main screen is locked

import { get } from "svelte/store"
import type { LayoutRef, OutSlide, SlideData } from "../../../types/Show"
import { actions, activeEdit, activeFocus, activePage, activeShow, focusMode, media, outLocked, outputs, showsCache, styles } from "../../stores"
import { newToast } from "../../utils/common"
import { runAction } from "../actions/actions"
import { clone } from "../helpers/array"
import { getExtension, getMedia, getMediaStyle, getMediaType, loadThumbnail, mediaSize } from "../helpers/media"
import { getAllNormalOutputs, getFirstActiveOutput } from "../helpers/output"
import { _show } from "../helpers/shows"
import { clearSlide } from "./clear"
import { passLock, stageOnly, stageOutputs } from "./mainLock"

const STAGE_MODE_ACTIONS = ["change_stage_output_layout", "stage_previous_mode"]

/** the slide the stage shows now */
export function getStageSlide(): OutSlide | null {
    return get(stageOutputs)[getFirstActiveOutput()?.id || ""]?.out?.slide || null
}

/** Nothing but the slide and its background: music, timers and macros of the slide would reach the audience */
export function showSlideOnStage(slide: OutSlide) {
    const data = clone(slide)
    const active = get(focusMode) ? get(activeFocus) : get(activeShow)
    if (data.projectIndex === undefined && active?.id === data.id && active?.index !== undefined) data.projectIndex = active.index

    const ids = getAllNormalOutputs().map((a) => a.id)
    stageOnly.update((a) => {
        const updated = { ...a }
        ids.forEach((id) => {
            updated[id] = { ...updated[id], slide: clone(data) }
            // a video or picture that fills the main screen is not part of this slide
            if (updated[id].background === undefined && get(outputs)[id]?.out?.background?.isStandalone) updated[id].background = null
        })
        return updated
    })

    if (data.id === "temp") return

    const ref: LayoutRef[] = _show(data.id).layouts([data.layout]).ref()[0] || []
    const index = data.index ?? -1
    if (get(activePage) !== "edit") activeEdit.set({ slide: index, items: [] })

    showBackgroundOnStage(data, ref, ids)
    runStageModeActions(ref[index]?.data)
}

export function clearStageSlide() {
    const ids = getAllNormalOutputs().map((a) => a.id)
    stageOnly.update((a) => {
        const updated = { ...a }
        ids.forEach((id) => (updated[id] = { ...updated[id], slide: null }))
        return updated
    })
}

/** the main screen is about to lose its text: the stage keeps it */
export function keepSlideOnStage() {
    stageOnly.update((a) => {
        const updated = { ...a }
        getAllNormalOutputs().forEach(({ id }) => {
            if (updated[id]?.slide === undefined) updated[id] = { ...updated[id], slide: clone(get(outputs)[id]?.out?.slide || null) }
        })
        return updated
    })
}

/** the main screen gets the slide, so the stage has nothing of its own to show */
export function followMainScreen() {
    stageOnly.set({})
}

// BACKGROUND

// same order as updateOut(): the slide's own, or the last one before it
function findBackground(slide: OutSlide, ref: LayoutRef[]) {
    const show = get(showsCache)[slide.id]
    const index = slide.index ?? -1
    const own = ref[index]?.data?.background
    if (own && show?.media?.[own]) return show.media[own]

    const slideImage = show?.slides?.[ref[index]?.id]?.settings?.backgroundImage
    if (slideImage) return { path: slideImage }

    let found: any = null
    ref.slice(0, index + 1).forEach(({ data }) => {
        if (data?.disabled) return
        const clears = data?.actions?.slideActions?.some((a) => a?.triggers?.[0] === "clear_background")
        if (clears) found = null
        else if (data?.background) found = show?.media?.[data.background] || null
        if (found && (found.loop === false || found.videoType === "foreground")) found = null
    })
    return found
}

async function showBackgroundOnStage(slide: OutSlide, ref: LayoutRef[], outputIds: string[]) {
    const background = findBackground(slide, ref)
    if (!background?.path) return

    const located = await getMedia(background.path)
    if (!located) return

    // playing another video would touch the one on the main screen, so its picture is enough here
    const type = background.type || getMediaType(getExtension(located.path))
    const path = type === "video" ? await loadThumbnail(located.path, mediaSize.big) : located.path
    if (!path || (type !== "video" && type !== "image")) return

    stageOnly.update((a) => {
        const updated = { ...a }
        outputIds.forEach((id) => {
            const current = updated[id]?.slide
            // another slide was chosen, or the lock was released, while loading
            if (current?.id !== slide.id || current?.index !== slide.index) return

            const style = get(styles)[get(outputs)[id]?.style || ""]
            const data: any = { type: "image", path, id: path, loop: true, muted: true, ...getMediaStyle(located.data || get(media)[located.path], style), isStandalone: false }
            updated[id] = { ...updated[id], background: data }
        })
        return updated
    })
}

// a macro linked to the slide counts too, when all it does is switch the stage
function isStageOnly(action: { triggers?: string[]; actionValues?: any } | undefined): boolean {
    const triggers = (action?.triggers || []).map((a) => a.split(":")[0])
    if (triggers.length === 1 && triggers[0] === "run_action") {
        const macroId = (action!.actionValues?.[action!.triggers![0]] || action!.actionValues?.run_action)?.id
        const macro = get(actions)[macroId]
        return !!macro?.triggers?.length && macro.triggers.every((a) => STAGE_MODE_ACTIONS.includes(a.split(":")[0]))
    }
    return triggers.length > 0 && triggers.every((a) => STAGE_MODE_ACTIONS.includes(a))
}

// the only macros that change nothing but the stage
function runStageModeActions(data: SlideData | undefined) {
    const list = data?.actions?.slideActions || []
    list.forEach((action) => {
        if (isStageOnly(action)) runAction(action, { slideIndex: -1, source: "slide" })
    })
}

// LOCK

let hintShown = false
export function toggleMainLock() {
    const locked = !get(outLocked)
    outLocked.set(locked)
    if (!locked || hintShown) return

    hintShown = true
    newToast("nt.main_locked_hint")
}

/**
 * Media started on purpose while the main screen is locked: the words leave the main screen and stay on the stage.
 * Without the lock nothing is different.
 */
export function startMediaOnMain(start: () => void) {
    if (!get(outLocked)) return start()

    keepSlideOnStage()
    passLock(() => {
        clearSlide(true)
        start()
    })
}
