<!-- NT Show: order of the song parts in the active arrangement: drag to move, click to open, "+" to repeat a part -->

<script lang="ts">
    import { activeEdit, activeShow, dictionary, showsCache } from "../../stores"
    import { translateText } from "../../utils/language"
    import { clone } from "../helpers/array"
    import { getCalmColor } from "../helpers/color"
    import { history } from "../helpers/history"
    import Icon from "../helpers/Icon.svelte"
    import { getLayoutRef } from "../helpers/show"

    export let showId: string
    export let isLocked = false
    /** one row above the slides, a click scrolls to the part */
    export let strip = false

    $: show = $showsCache[showId]
    $: layoutId = show?.settings?.activeLayout || ""
    $: parts = getLayoutRef(showId, show).filter((a) => a.type === "parent")
    $: allParts = Object.entries(show?.slides || {}).filter(([_, slide]) => slide?.group)

    $: current = strip ? -1 : ($activeEdit.slide ?? -1)
    $: currentPart = parts.reduce((index, part, i) => (part.layoutIndex <= current ? i : index), -1)

    function getPart(id: string, updater = show) {
        const slide = updater?.slides?.[id]
        const color = slide?.color || "#4a4a52"
        return { name: !slide?.group || slide.group === "." ? "—" : slide.group, locked: !!slide?.locked, style: `background-color: ${getCalmColor(color)};color: #ffffff;` }
    }

    function open(index: number) {
        if (strip) {
            document.querySelectorAll("#showArea .grid > .main")[parts[index].layoutIndex]?.scrollIntoView({ block: "center", behavior: "smooth" })
            return
        }
        activeEdit.set({ slide: parts[index].layoutIndex, items: [], showId })
    }

    /** order: where each part is in the current arrangement, or the id of a part to add */
    function setOrder(order: (number | string)[]) {
        const layoutSlides = show?.layouts?.[layoutId]?.slides
        if (!layoutSlides || isLocked) return

        // keep the same slide open
        const offset = currentPart < 0 ? 0 : current - parts[currentPart].layoutIndex
        const newPart = order.indexOf(currentPart)

        const slides = clone(show.slides)
        const layout = order.map((a) => (typeof a === "string" ? { id: a } : clone(layoutSlides[a])))
        history({ id: "slide", oldData: { slides, layout: clone(layoutSlides) }, newData: { slides, layout }, location: { page: "edit", show: $activeShow!, layout: layoutId } })

        if (strip) return
        const newParts = getLayoutRef(showId).filter((a) => a.type === "parent")
        if (!newParts.length) return
        const slide = newPart < 0 ? newParts[Math.min(Math.max(currentPart, 0), newParts.length - 1)].layoutIndex : newParts[newPart].layoutIndex + offset
        if (slide !== current) activeEdit.set({ slide, items: [], showId })
    }

    const indexes = () => parts.map((_, i) => i)

    function remove(index: number) {
        setOrder(indexes().filter((i) => i !== index))
    }

    function add(id: string) {
        addOpen = false
        setOrder([...indexes(), id])
    }

    // DRAG

    let dragged = -1
    let dropAt = -1

    function dragstart(e: DragEvent, index: number) {
        dragged = index
        if (!e.dataTransfer) return
        e.dataTransfer.effectAllowed = "move"
        e.dataTransfer.setData("text/plain", "")
    }

    function dragover(e: DragEvent, index: number) {
        if (dragged < 0) return
        e.preventDefault()
        e.stopPropagation()
        const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
        dropAt = e.clientX > box.left + box.width / 2 ? index + 1 : index
    }

    function dragoverEnd(e: DragEvent) {
        if (dragged < 0) return
        e.preventDefault()
        // between the rows the last position is kept
        if (dropAt < 0) dropAt = parts.length
    }

    function drop(e: DragEvent) {
        if (dragged < 0) return
        e.preventDefault()
        e.stopPropagation()

        const from = dragged
        const to = dropAt
        dragend()
        if (to < 0 || to === from || to === from + 1) return

        const order: number[] = indexes().filter((i) => i !== from)
        order.splice(to > from ? to - 1 : to, 0, from)
        setOrder(order)
    }

    function dragend() {
        dragged = -1
        dropAt = -1
    }

    // ADD

    let addOpen = false
    function mousedown(e: MouseEvent) {
        if (addOpen && !(e.target as HTMLElement)?.closest(".arrangement")) addOpen = false
    }
</script>

<svelte:window on:mousedown={mousedown} />

<div class="arrangement" class:strip>
    <header>
        <p>{translateText("nt.arrangement", $dictionary)}{show?.layouts?.[layoutId]?.name ? ` · ${show.layouts[layoutId].name}` : ""}</p>
        <button class="icon" disabled={isLocked || !allParts.length} data-title={translateText("nt.add_part", $dictionary)} aria-expanded={addOpen} on:click={() => (addOpen = !addOpen)}>
            <Icon id="add" size={0.9} white />
        </button>
    </header>

    {#if addOpen}
        <div class="parts">
            {#each allParts as [id]}
                {@const part = getPart(id, show)}
                <button class="part" style={part.style} on:click={() => add(id)}>+ {part.name}</button>
            {/each}
        </div>
        <p class="hint">{translateText("nt.add_part_hint", $dictionary)}</p>
    {:else}
        <div class="parts" role="list" on:dragover={dragoverEnd} on:drop={drop}>
            {#each parts as slide, i}
                {@const part = getPart(slide.id, show)}
                <div class="item" role="listitem" class:before={dropAt === i} class:after={dropAt === parts.length && i === parts.length - 1} class:dragged={dragged === i} draggable={!isLocked && !part.locked} on:dragstart={(e) => dragstart(e, i)} on:dragover={(e) => dragover(e, i)} on:dragend={dragend}>
                    <button class="part" class:active={currentPart === i} style={part.style} on:click={() => open(i)}>{part.name}</button>
                    {#if !isLocked && !part.locked}
                        <button class="remove" aria-label="{translateText('actions.remove', $dictionary)} {part.name}" on:click={() => remove(i)}>×</button>
                    {/if}
                </div>
            {/each}
        </div>
        <p class="hint">{translateText("nt.arrangement_hint", $dictionary)}</p>
    {/if}
</div>

<style>
    .arrangement {
        width: 260px;
        flex-shrink: 0;
        padding: 10px 16px;

        display: flex;
        flex-direction: column;
        gap: 8px;
        border-inline-start: 1px solid var(--border);
    }

    .arrangement.strip {
        width: 100%;
        padding: 8px 16px;
        flex-direction: row;
        align-items: flex-start;
        border: none;
    }
    .strip header {
        height: 22px;
        order: 1;
    }
    .strip header p,
    .strip .hint {
        display: none;
    }
    .strip .parts {
        max-height: 82px;
    }

    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        height: 18px;
        flex-shrink: 0;
    }
    header p {
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--text-muted);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    button {
        font-family: inherit;
        border: none;
        cursor: pointer;
    }

    .icon {
        display: flex;
        padding: 2px;
        color: var(--text);
        background: none;
        border-radius: 4px;
    }
    .icon:hover:not(:disabled),
    .icon[aria-expanded="true"] {
        background-color: var(--control-hover);
    }
    .icon:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .parts {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-wrap: wrap;
        align-content: flex-start;
        gap: 6px;
        /* room for the ring of the open part */
        margin: -3px;
        padding: 3px;
        overflow-y: auto;
    }

    .item {
        position: relative;
        max-width: 100%;
        overflow: visible;
    }
    .item.dragged {
        opacity: 0.4;
    }
    .item.before::before,
    .item.after::after {
        content: "";
        position: absolute;
        top: 0;
        bottom: 0;
        inset-inline-start: -4px;
        width: 2px;
        background-color: var(--text);
    }
    .item.after::after {
        inset-inline-start: auto;
        inset-inline-end: -4px;
    }

    .part {
        max-width: 100%;
        padding: 4px 8px;
        border-radius: 4px;

        font-size: 11px;
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .part.active {
        box-shadow:
            0 0 0 1px var(--primary-darker),
            0 0 0 2px var(--secondary);
    }

    .remove {
        position: absolute;
        top: -3px;
        inset-inline-end: -3px;
        width: 14px;
        height: 14px;

        display: none;
        align-items: center;
        justify-content: center;

        font-size: 11px;
        line-height: 1;
        color: white;
        background-color: #000;
        border-radius: 50%;
    }
    .item:hover .remove,
    .remove:focus-visible {
        display: flex;
    }

    .hint {
        flex-shrink: 0;
        font-size: 12px;
        line-height: 1.35;
        color: var(--text-muted);
        white-space: normal;
    }
</style>
