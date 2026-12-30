<!-- NT Show: what can be added to the slide, always in view above the canvas -->

<script lang="ts">
    import type { ItemType } from "../../../types/Show"
    import { activeEdit, activePopup, dictionary, selected } from "../../stores"
    import { translateText } from "../../utils/language"
    import { simpleMode } from "../../utils/simpleMode"
    import Icon from "../helpers/Icon.svelte"
    import { addItem } from "./scripts/itemHelpers"

    export let isLocked = false

    const mainItems = [
        { id: "text", label: "nt.item_text" },
        { id: "shape", label: "nt.item_shape" },
        { id: "media", label: "items.media" },
        { id: "input", label: "nt.item_input" },
        { id: "web", label: "nt.item_web" },
        { id: "timer", label: "items.timer" },
        { id: "ticker", label: "nt.item_ticker" }
    ]
    // the same as on the "Insert" tab in PowerPoint
    const simpleItems = [...mainItems.filter((a) => ["text", "shape", "media"].includes(a.id)), { id: "table", label: "items.table" }]
    const moreItems = [
        { id: "clock", icon: "clock" },
        { id: "table", icon: "grid" },
        { id: "chart", icon: "pie_chart" },
        { id: "qr_code", icon: "qr_code" },
        { id: "slide_tracker", icon: "percentage" },
        { id: "events", icon: "calendar" },
        { id: "visualizer", icon: "visualizer" },
        { id: "weather", icon: "cloud" },
        { id: "captions", icon: "captions" }
    ]

    let moreOpen = false

    function add(id: string) {
        moreOpen = false

        if (id === "shape") {
            selected.set({ id: "slide_icon", data: [{ ...$activeEdit }] })
            activePopup.set("icon")
        } else if (id === "input") {
            addItem("media", null, { mediaType: "input" })
        } else if (id === "ticker") {
            // a line of text running along the bottom
            addItem("text", null, { scrolling: { type: "right_left", speed: 30, gap: 100 } }, translateText("nt.ticker_text", $dictionary), { left: "0px", top: "960px", width: "1920px", height: "100px" })
        } else {
            addItem(id as ItemType, null, {}, id === "text" && $activeEdit.type === "template" ? translateText("example.text", $dictionary) : "")
        }
    }

    function mousedown(e: MouseEvent) {
        if (moreOpen && !(e.target as HTMLElement)?.closest(".more")) moreOpen = false
    }

    function keydown(e: KeyboardEvent) {
        if (!moreOpen || e.key !== "Escape") return
        moreOpen = false
        e.preventDefault()
        e.stopPropagation()
    }
</script>

<svelte:window on:mousedown={mousedown} on:keydown|capture={keydown} />

<div class="bar">
    <div class="items">
        {#each $simpleMode ? simpleItems : mainItems as item}
            <button disabled={isLocked} on:click={() => add(item.id)}>{translateText(item.label, $dictionary)}</button>
        {/each}

        {#if !$simpleMode}
            <div class="more">
                <button disabled={isLocked} aria-expanded={moreOpen} on:click={() => (moreOpen = !moreOpen)}>{translateText("nt.more", $dictionary)}</button>

                {#if moreOpen}
                    <div class="menu">
                        {#each moreItems as item}
                            <button on:click={() => add(item.id)}>
                                <Icon id={item.icon} white />
                                {translateText("items." + item.id, $dictionary)}
                            </button>
                        {/each}
                    </div>
                {/if}
            </div>
        {/if}
    </div>

    <slot />
</div>

<style>
    .bar {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 12px;

        background-color: var(--primary-darker);
        border-bottom: 1px solid var(--border);
        /* the menu goes over the slide */
        position: relative;
        z-index: 210;
        overflow: visible;
    }

    .items {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        overflow: visible;
    }

    button {
        padding: 6px 10px;

        font-family: inherit;
        font-size: 12px;
        color: var(--text);
        background-color: var(--control);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        cursor: pointer;
    }
    button:hover:not(:disabled),
    button[aria-expanded="true"] {
        background-color: var(--control-hover);
    }
    button:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .more {
        position: relative;
        overflow: visible;
    }
    .menu {
        position: absolute;
        top: calc(100% + 4px);
        inset-inline-start: 0;

        display: flex;
        flex-direction: column;
        min-width: 190px;
        padding: 4px;

        background-color: var(--control);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
    }
    .menu button {
        display: flex;
        align-items: center;
        gap: 8px;
        text-align: start;
        background: none;
        border: none;
    }
</style>
