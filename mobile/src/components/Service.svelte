<script lang="ts">
    import { createEventDispatcher, onDestroy } from "svelte"
    import { haptic } from "../lib/native"
    import { activeProject, activeProjectId, cleared, mediaCache, moveServiceItem, outBackground, outShowId, projects, requestShow, requestThumbnail, showCache, shows, startItem } from "../lib/remote"
    import type { ProjectItem } from "../lib/types"
    import GroupStrip from "./GroupStrip.svelte"
    import SlideRender from "./SlideRender.svelte"
    import VideoBar from "./VideoBar.svelte"
    import { layoutRefs } from "../lib/groups"

    const dispatch = createEventDispatcher<{ started: void }>()

    $: items = $activeProject?.shows || []
    $: items.forEach((item) => {
        if (isSong(item)) requestShow(item.id)
        else if (item.type === "video" || item.type === "image") requestThumbnail(item.id)
    })

    const isSong = (item: ProjectItem) => !item.type || item.type === "show"
    const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"]
    function dateLine(time: number | undefined) {
        if (!time) return ""
        const d = new Date(time)
        return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
    }
    function title(item: ProjectItem) {
        if (isSong(item)) return $shows[item.id]?.name || $showCache[item.id]?.name || item.name || "Песня"
        return (
            item.name ||
            (item.id || "")
                .split(/[\\/]/)
                .pop()
                ?.replace(/\.[^.]+$/, "") ||
            ""
        )
    }
    const KIND: { [key: string]: string } = { video: "Видео", image: "Фото", audio: "Аудио", player: "Видео", pdf: "PDF", ppt: "Презентация", overlay: "Оверлей", scripture: "Писание" }
    function isLive(item: ProjectItem) {
        if (isSong(item)) return item.id === $outShowId && !$cleared.slide
        return item.id === $outBackground
    }
    function firstSlide(id: string) {
        return layoutRefs($showCache[id]).find((r) => !r.disabled) || null
    }

    // --- reorder: hold an item, then drag it ---
    let dragFrom: number | null = null
    let dragTo = 0
    let dragY = 0
    let startY = 0
    let rowHeight = 60
    let holdTimer: any = null
    let moved = false

    function down(e: PointerEvent, index: number) {
        startY = e.clientY
        moved = false
        rowHeight = (e.currentTarget as HTMLElement).offsetHeight || 60
        clearTimeout(holdTimer)
        holdTimer = setTimeout(() => {
            dragFrom = index
            dragTo = index
            dragY = 0
            haptic()
        }, 380)
    }
    function move(e: PointerEvent) {
        if (dragFrom === null) {
            if (Math.abs(e.clientY - startY) > 8) {
                moved = true
                clearTimeout(holdTimer)
            }
            return
        }
        dragY = e.clientY - startY
        dragTo = Math.max(0, Math.min(items.length - 1, dragFrom + Math.round(dragY / rowHeight)))
    }
    function up(index: number) {
        clearTimeout(holdTimer)
        if (dragFrom !== null) {
            if (dragTo !== dragFrom) moveServiceItem(dragFrom, dragTo)
            dragFrom = null
            return
        }
        if (!moved) {
            haptic()
            startItem(index)
            if (isSong(items[index])) dispatch("started")
        }
    }
    function cancel() {
        clearTimeout(holdTimer)
        dragFrom = null
    }
    // stop the list from scrolling while an item is dragged (iOS needs a non-passive listener)
    function noScroll(node: HTMLElement) {
        const block = (e: TouchEvent) => dragFrom !== null && e.preventDefault()
        node.addEventListener("touchmove", block, { passive: false })
        return { destroy: () => node.removeEventListener("touchmove", block) }
    }
    function offset(index: number, from: number | null, to: number, y: number) {
        if (from === null) return 0
        if (index === from) return y
        if (from < to && index > from && index <= to) return -rowHeight
        if (from > to && index < from && index >= to) return rowHeight
        return 0
    }
    onDestroy(() => clearTimeout(holdTimer))

    // --- choose another service ---
    let picking = false
    $: projectList = [...$projects].sort((a, b) => (b.used || b.modified || b.created || 0) - (a.used || a.modified || a.created || 0))
</script>

<div class="screen">
    <header>
        <button class="head" on:click={() => (picking = !picking)}>
            <p>{dateLine($activeProject?.used || $activeProject?.created)}</p>
            <h1>{$activeProject?.name || "Служение"}</h1>
        </button>
    </header>

    {#if picking}
        <ul class="projects">
            {#each projectList as project (project.id)}
                <li>
                    <button class:active={project.id === $activeProjectId} on:click={() => ((picking = false), activeProjectId.set(project.id))}>
                        <span>{project.name}</span>
                        <span class="muted">{dateLine(project.used || project.created)}</span>
                    </button>
                </li>
            {/each}
        </ul>
    {:else}
        <div class="playing"><VideoBar /></div>
        <main use:noScroll>
            <ul>
                {#each items as item, index (item.id + "_" + index)}
                    {@const song = isSong(item)}
                    {@const live = isLive(item)}
                    <li class:dragging={dragFrom === index} style="transform:translateY({offset(index, dragFrom, dragTo, dragY)}px)" on:pointerdown={(e) => down(e, index)} on:pointermove={move} on:pointerup={() => up(index)} on:pointercancel={cancel} on:contextmenu|preventDefault>
                        {#if item.type === "section"}
                            <span class="section">{item.name || ""}</span>
                        {:else}
                            <span class="thumb" class:live class:video={item.type === "video" || item.type === "player"} class:dark={!song && item.type !== "video"}>
                                {#if song}
                                    {@const ref = firstSlide(item.id)}
                                    {#if ref}<SlideRender show={$showCache[item.id]} slideId={ref.id} background={ref.background || ""} textSize={1} hideText />{/if}
                                {:else if $mediaCache[item.id]}
                                    <img src={$mediaCache[item.id]} alt="" />
                                {:else if item.type === "scripture"}
                                    <span class="ref">{(item.name || "").split(" ").pop()}</span>
                                {/if}
                                {#if item.type === "video" || item.type === "player"}
                                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7" /></svg>
                                {/if}
                            </span>
                            <span class="info">
                                <span class="top">
                                    <span class="name" class:bold={live}>{title(item)}</span>
                                    <span class="meta">{song ? $showCache[item.id]?.meta?.key || "" : ""}</span>
                                </span>
                                {#if song}
                                    <GroupStrip show={$showCache[item.id]} />
                                {:else}
                                    <span class="kind">{KIND[item.type || ""] || ""}</span>
                                {/if}
                            </span>
                        {/if}
                    </li>
                {:else}
                    <li class="empty">Пока пусто. Нажмите «+», чтобы добавить песню.</li>
                {/each}
            </ul>
        </main>
    {/if}
</div>

<style>
    .screen {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    header {
        padding: calc(var(--sat) + 13px) 16px 16px;
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
    }
    .head {
        padding: 0;
        border: none;
        background: none;
        color: var(--text);
        text-align: left;
        min-width: 0;
    }
    .head p {
        margin: 0 0 2px;
        font-size: 14px;
        color: var(--muted);
        min-height: 17px;
    }
    .head h1 {
        margin: 0;
        font-size: 32px;
        font-weight: 800;
        letter-spacing: -1px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .playing {
        padding: 0 16px 8px;
    }
    .playing:not(:has(section)) {
        display: none;
    }
    main {
        flex: 1;
        overflow-y: auto;
        padding-bottom: 120px;
        -webkit-overflow-scrolling: touch;
    }
    ul {
        list-style: none;
        margin: 0;
        padding: 0;
    }
    main li {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 10px 16px;
        color: var(--text);
        position: relative;
        transition: transform 0.15s;
        -webkit-touch-callout: none;
    }
    main li.dragging {
        z-index: 2;
        transition: none;
        background: var(--surface);
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
    }
    .thumb {
        position: relative;
        flex-shrink: 0;
        width: 64px;
        height: 40px;
        border-radius: 7px;
        overflow: hidden;
        background: var(--slide-bg);
        box-shadow: 0 0 0 1px var(--line);
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .thumb.video {
        background: linear-gradient(135deg, #2b2216, #14110c);
    }
    .thumb.dark {
        background: #151515;
    }
    .thumb.live {
        box-shadow: 0 0 0 2px var(--live);
    }
    .thumb img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .thumb svg {
        position: relative;
    }
    .ref {
        font-size: 9px;
        font-weight: 700;
        color: #fff;
    }
    .info {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 7px;
    }
    .top {
        display: flex;
        justify-content: space-between;
        gap: 8px;
    }
    .name {
        font-size: 17px;
        font-weight: 600;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .name.bold {
        font-weight: 700;
    }
    .meta {
        font-size: 14px;
        font-weight: 600;
        color: var(--muted);
        flex-shrink: 0;
    }
    .kind {
        font-size: 13px;
        color: var(--muted);
    }
    .section {
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.4px;
        text-transform: uppercase;
        color: var(--muted);
        padding-top: 6px;
    }
    .empty {
        color: var(--muted);
        font-size: 15px;
    }
    .projects {
        flex: 1;
        overflow-y: auto;
        padding: 0 8px 120px;
    }
    .projects button {
        width: 100%;
        display: flex;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 8px;
        border: none;
        border-bottom: 1px solid var(--line);
        background: none;
        color: var(--text);
        font-size: 17px;
        font-weight: 600;
        text-align: left;
    }
    .projects button.active {
        color: var(--accent);
    }
    .muted {
        color: var(--muted);
        font-size: 14px;
        flex-shrink: 0;
    }
</style>
