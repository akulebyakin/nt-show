// What stands before and after the slide on screen: the same song first, then the items of the service around it.
import { derived } from "svelte/store"
import { layoutRefs, nextIndex } from "./groups"
import { haptic } from "./native"
import { activeProject, clearScreen, cleared, lastSlide, openShow, outBackground, outShowId, outSlide, send, showCache, showSlideOf, shows, startedItem, startItem } from "./remote"
import type { ProjectItem, Show, SlideRef } from "./types"

export interface Neighbour {
    kind: "slide" | "media"
    /** song name or media name */
    name: string
    show: Show | null
    showId: string
    layout: string
    ref: SlideRef | null
    /** media file */
    path: string
    /** set when it is another item of the service */
    item: number | null
}
export interface Around {
    previous: Neighbour | null
    current: Neighbour | null
    next: Neighbour | null
    /** the songs or pictures around the current one in the service */
    previousItem: Neighbour | null
    nextItem: Neighbour | null
    /** false: the current one was on screen last, but is cleared now */
    live: boolean
    /** words that are not from a song (Scripture) are on screen */
    other: boolean
}

const isSong = (item: ProjectItem | undefined) => !!item && (!item.type || item.type === "show")
const isPicture = (item: ProjectItem | undefined) => !!item && ["image", "video", "player"].includes(item.type || "")

/** The place of a song or a file in the service; `hint` wins when the same one is there twice. */
function findItem(items: ProjectItem[], id: string, hint: number) {
    return items[hint]?.id === id ? hint : items.findIndex((item) => item.id === id)
}

export const around = derived([showCache, shows, activeProject, lastSlide, startedItem, outShowId, outSlide, cleared, outBackground, openShow], ([$cache, $shows, $project, $last, $started, $outId, $outSlide, $cleared, $bg, $open]): Around => {
    const items = $project?.shows || []

    const slide = (showId: string, layoutId: string, ref: SlideRef | null, item: number | null = null): Neighbour => {
        const show = $cache[showId] || null
        return { kind: "slide", name: $shows[showId]?.name || show?.name || "", show, showId, layout: layoutId, ref, path: "", item }
    }
    const media = (index: number, item: number | null = index): Neighbour => {
        const { id, name } = items[index]
        return {
            kind: "media",
            name:
                name ||
                id
                    .split(/[\\/]/)
                    .pop()
                    ?.replace(/\.[^.]+$/, "") ||
                "",
            show: null,
            showId: "",
            layout: "",
            ref: null,
            path: id,
            item
        }
    }
    const fromService = (at: number, step: 1 | -1) => {
        if (at < 0) return null
        for (let i = at + step; i >= 0 && i < items.length; i += step) {
            if (isPicture(items[i])) return media(i)
            if (!isSong(items[i])) continue
            const refs = layoutRefs($cache[items[i].id]).filter((r) => !r.disabled)
            // a song that is not loaded yet can still be started; an empty one is skipped
            if (!refs.length && $cache[items[i].id]) continue
            return slide(items[i].id, "", refs[step === 1 ? 0 : refs.length - 1] || null, i)
        }
        return null
    }

    const slideLive = !$cleared.slide && $outSlide !== null
    const other = slideLive && !$outId

    // a picture or a video of the service is on screen without words
    // (not just what is left behind a song after its words were cleared)
    const mediaAt = !slideLive && $bg && (!$last || $last.behind !== $bg || items[$started]?.id === $bg) ? findItem(items, $bg, $started) : -1
    if (mediaAt >= 0 && isPicture(items[mediaAt])) {
        const [previousItem, nextItem] = [fromService(mediaAt, -1), fromService(mediaAt, 1)]
        return { previous: previousItem, current: media(mediaAt, null), next: nextItem, previousItem, nextItem, live: true, other: false }
    }

    const show = $last ? $cache[$last.id] : null
    const layoutId = $last && show?.layouts?.[$last.layout] ? $last.layout : show?.settings?.activeLayout || ""
    const refs = layoutRefs(show, layoutId)
    // another song was opened here and is not on screen yet: it starts from its beginning
    const opened = !slideLive && $open?.id && $open.id !== $last?.id
    if (!$last || !refs[$last.index] || opened) {
        const first = layoutRefs($open).find((r) => !r.disabled)
        const at = findItem(items, $open?.id || "", $started)
        const [previousItem, nextItem] = [fromService(at, -1), fromService(at, 1)]
        return { previous: previousItem, current: null, next: $open?.id && first ? slide($open.id, "", first) : null, previousItem, nextItem, live: false, other }
    }

    const at = findItem(items, $last.id, $started)
    const [previousItem, nextItem] = [fromService(at, -1), fromService(at, 1)]
    const step = (previous: boolean) => {
        const index = nextIndex(refs, $last.index, previous)
        return index === null ? (previous ? previousItem : nextItem) : slide($last.id, layoutId, refs[index])
    }
    return { previous: step(true), current: slide($last.id, layoutId, refs[$last.index]), next: step(false), previousItem, nextItem, live: slideLive && !other, other }
})

/** Puts a neighbour on the screen: exactly the slide that is in the picture. */
export function goTo(target: Neighbour | null, state: Around, direction: "previous" | "next") {
    if (!target) return
    haptic()
    if (target.item !== null) {
        // words of the song would stay over the picture
        if (target.kind === "media") clearScreen()
        return startItem(target.item, direction === "previous")
    }
    if (!target.ref) return
    // slides that open line by line: the Mac knows which line is next
    const from = state.live ? state.current : null
    const items = from?.ref ? from.show?.slides?.[from.ref.id]?.items || [] : []
    if (items.some((item) => item.lineReveal || item.clickReveal)) return send(`API:${direction}_slide`)
    showSlideOf(target.showId, target.ref.index, target.layout)
}

/** Starts another item of the service from its beginning. */
export function goToItem(target: Neighbour | null) {
    if (!target || target.item === null) return
    haptic()
    if (target.kind === "media") clearScreen()
    startItem(target.item)
}
