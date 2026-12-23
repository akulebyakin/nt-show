<!-- Only three slides over the whole window: made for a small window next to the sermon notes.
     The previous and the next slide go on screen when tapped, the current one opens the menu. -->
<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { fade } from "svelte/transition"
    import { isPictureSlide, layoutRefs, textOn } from "../lib/groups"
    import { haptic } from "../lib/native"
    import { around, goTo, type Neighbour } from "../lib/neighbours"
    import { cleared, clearLayer, clearScreen, openShow, outBackground, outShow, showSlideOf } from "../lib/remote"
    import { threeSlidesLayout } from "../lib/settings"
    import NeighbourSlide from "./NeighbourSlide.svelte"
    import SlideRender from "./SlideRender.svelte"

    const dispatch = createEventDispatcher<{ service: void; remote: void; edit: { slideId: string }; media: void; settings: void; macros: void }>()

    export let menu = false

    // --- side by side in a split-screen window, one under another in a tall one; the menu can swap it ---
    const PLATE = 20
    let width = 0
    let height = 0
    $: shape = height > width * 1.2 ? ("tall" as const) : ("wide" as const)
    $: chosen = $threeSlidesLayout[shape]
    // words grow to fill a narrow block, a picture can't: then the current one is large on top and the others stand below it
    $: narrow = width / 3 < (height - PLATE) * 1.25
    $: arrangement = chosen === "row" && narrow && isPicture($around.current || $around.next) ? ("pyramid" as const) : chosen
    function isPicture(slide: Neighbour | null) {
        return !!slide && (slide.kind === "media" || (!!slide.ref && isPictureSlide(slide.show, slide.ref.id)))
    }
    function swap() {
        threeSlidesLayout.update((l) => ({ ...l, [shape]: l[shape] === "row" ? "column" : "row" }))
    }

    // --- menu ---
    $: song = $outShow || $openShow
    $: refs = layoutRefs(song).filter((r) => !r.disabled)
    $: current = $around.current
    $: empty = $around.other ? "На экране Писание" : current ? "Текст убран" : "Экран пуст"

    function open() {
        haptic()
        menu = true
    }
    /** closes the menu and does one thing */
    function run(action: () => void) {
        haptic()
        menu = false
        action()
    }
    function restore() {
        if (current?.ref) showSlideOf(current.showId, current.ref.index, current.layout)
    }
</script>

<div class="screen">
    <div class="slides {arrangement}" bind:clientWidth={width} bind:clientHeight={height}>
        <div class="previous"><NeighbourSlide role="previous" slide={$around.previous} on:click={() => goTo($around.previous, $around, "previous")} /></div>
        <div class="current"><NeighbourSlide role="current" slide={current} live={$around.live} {empty} on:click={open} /></div>
        <div class="next"><NeighbourSlide role="next" slide={$around.next} on:click={() => goTo($around.next, $around, "next")} /></div>
    </div>

    {#if menu}
        <section class="menu" aria-label="Меню пульта" transition:fade={{ duration: 120 }}>
            <div class="actions">
                <button class="back" on:click={() => run(() => {})}>К слайдам</button>
                {#if $around.live || $around.other}
                    <button disabled={current?.kind === "media"} on:click={() => run(clearScreen)}>Убрать текст</button>
                {:else}
                    <button disabled={!current?.ref} on:click={() => run(restore)}>Вернуть текст</button>
                {/if}
                <button disabled={!$outBackground || $cleared.background} on:click={() => run(() => clearLayer("background"))}>Убрать фон</button>
                <button on:click={() => run(() => clearLayer("all"))}>Убрать всё</button>
                <button on:click={() => run(() => dispatch("media"))}>Поставить фон</button>
                {#if current?.ref}
                    <button on:click={() => run(() => current?.ref && dispatch("edit", { slideId: current.ref.id }))}>Править текст</button>
                {/if}
                <button on:click={() => run(() => dispatch("macros"))}>Макросы, экраны</button>
                <button on:click={() => run(() => dispatch("service"))}>Служение</button>
                <button on:click={() => run(swap)}>{chosen === "row" ? "Друг под другом" : "Слайды рядом"}</button>
                <button on:click={() => run(() => dispatch("remote"))}>Обычный пульт</button>
            </div>
            {#if song?.id && refs.length}
                <h3>{song.name}</h3>
                <div class="grid">
                    {#each refs as ref (ref.index)}
                        <button class="slide" class:on={$around.live && current?.showId === song.id && current?.ref?.index === ref.index} on:click={() => run(() => showSlideOf(song?.id || "", ref.index))}>
                            <span class="art"><SlideRender show={song} slideId={ref.id} background={ref.background || ""} textSize={9.5} /></span>
                            <span class="plate" style="background:{ref.color};color:{textOn(ref.color)}">{ref.group}</span>
                        </button>
                    {/each}
                </div>
            {/if}
        </section>
    {/if}
</div>

<style>
    .screen {
        position: absolute;
        inset: 0;
        padding: calc(var(--sat) + 5px) calc(env(safe-area-inset-right, 0px) + 5px) calc(var(--sab) + 5px) calc(env(safe-area-inset-left, 0px) + 5px);
    }
    .slides {
        width: 100%;
        height: 100%;
        display: grid;
        gap: 6px;
    }
    .slides > div {
        min-width: 0;
        min-height: 0;
    }
    .row {
        grid-template: "previous current next" minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr);
    }
    .column {
        grid-template: "previous" minmax(0, 1fr) "current" minmax(0, 1fr) "next" minmax(0, 1fr) / minmax(0, 1fr);
    }
    .pyramid {
        grid-template: "current current" minmax(0, 5fr) "previous next" minmax(0, 3fr) / minmax(0, 1fr) minmax(0, 1fr);
    }
    .previous {
        grid-area: previous;
    }
    .current {
        grid-area: current;
    }
    .next {
        grid-area: next;
    }

    .menu {
        position: absolute;
        inset: 0;
        z-index: 8;
        overflow-y: auto;
        padding: calc(var(--sat) + 8px) 8px calc(var(--sab) + 12px);
        background: var(--sheet);
    }
    .actions {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
        gap: 6px;
    }
    .actions button {
        min-height: 48px;
        padding: 0 8px;
        border: none;
        border-radius: 12px;
        background: var(--field);
        color: var(--text);
        font-size: 15px;
        font-weight: 600;
    }
    .actions button:disabled {
        opacity: 0.4;
    }
    .actions .back {
        background: var(--accent);
        color: var(--bg);
        font-weight: 700;
    }
    h3 {
        margin: 14px 2px 8px;
        font-size: 15px;
        font-weight: 700;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
        gap: 8px;
    }
    .slide {
        position: relative;
        aspect-ratio: 16 / 10;
        padding: 0;
        border: none;
        border-radius: 8px;
        overflow: hidden;
        background: #000;
        color: #fff;
        box-shadow: 0 0 0 1px var(--line);
    }
    .slide.on {
        box-shadow: 0 0 0 2px var(--live);
    }
    .art {
        position: absolute;
        inset: 0 0 18px;
    }
    .plate {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 18px;
        padding: 0 7px;
        font-size: 10.5px;
        font-weight: 700;
        line-height: 18px;
        color: var(--bg);
        text-align: left;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
</style>
