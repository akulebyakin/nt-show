<script lang="ts">
    import { createEventDispatcher, onMount, tick } from "svelte"
    import { fly } from "svelte/transition"
    import { layoutRefs, setSlidePlainText, slidePlainText } from "../lib/groups"
    import { saveShow } from "../lib/remote"
    import type { Show } from "../lib/types"
    import SlideRender from "./SlideRender.svelte"

    export let show: Show
    export let slideId: string

    const dispatch = createEventDispatcher<{ close: void }>()

    let draft: Show = JSON.parse(JSON.stringify(show))
    let changed = false
    $: refs = layoutRefs(draft).filter((r, i, all) => all.findIndex((x) => x.id === r.id) === i)
    $: current = refs.find((r) => r.id === slideId) || refs[0]
    $: text = current ? slidePlainText(draft, current.id) : ""

    // four slides around the one being edited
    $: at = Math.max(0, refs.findIndex((r) => r.id === current?.id))
    $: start = Math.max(0, Math.min(at - 1, refs.length - 4))
    $: strip = refs.slice(start, start + 4)

    let area: HTMLTextAreaElement
    let boxHeight = 0
    // centre the text vertically like on the slide (a textarea can't do it by itself)
    $: lineCount = Math.max(1, text.split("\n").length)
    $: padTop = Math.max(12, (boxHeight - lineCount * 20 * 1.32) / 2)
    onMount(async () => {
        await tick()
        area?.focus()
        area?.setSelectionRange(area.value.length, area.value.length)
    })

    function input(e: Event) {
        const value = (e.target as HTMLTextAreaElement).value
        if (!current) return
        draft = setSlidePlainText(draft, current.id, value)
        changed = true
    }
    function done() {
        if (changed && show.id) saveShow(show.id, draft)
        dispatch("close")
    }
</script>

<div class="screen" transition:fly={{ y: 40, duration: 200 }}>
    <header>
        <button class="link muted" on:click={() => dispatch("close")}>Отмена</button>
        <span class="group">{current?.group || ""}</span>
        <button class="link strong" on:click={done}>Готово</button>
    </header>
    <main>
        <div class="slide" bind:clientHeight={boxHeight}>
            <SlideRender show={draft} slideId={current?.id || ""} background={current?.background || ""} hideText />
            <textarea bind:this={area} value={text} on:input={input} aria-label="Текст слайда" spellcheck="false" style="padding-top:{padTop}px"></textarea>
        </div>
        <div class="strip">
            {#each strip as ref (ref.id)}
                <button class="mini" class:on={ref.id === current?.id} on:click={() => (slideId = ref.id)}>
                    <SlideRender show={draft} slideId={ref.id} background={ref.background || ""} textSize={8} />
                </button>
            {/each}
        </div>
    </main>
</div>

<style>
    .screen {
        position: absolute;
        inset: 0;
        z-index: 20;
        background: var(--bg);
        display: flex;
        flex-direction: column;
    }
    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: calc(var(--sat) + 9px) 6px 10px;
    }
    .link {
        padding: 12px 10px;
        border: none;
        background: none;
        font-size: 17px;
    }
    .muted {
        color: var(--muted);
    }
    .strong {
        color: var(--accent);
        font-weight: 600;
    }
    .group {
        font-size: 16px;
        font-weight: 600;
    }
    main {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 8px 16px 0;
    }
    .slide {
        position: relative;
        aspect-ratio: 358 / 215;
        border-radius: 12px;
        overflow: hidden;
        background: var(--slide-bg);
        box-shadow: 0 0 0 2px var(--accent);
    }
    textarea {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        padding: 16px;
        border: none;
        outline: none;
        resize: none;
        background: transparent;
        color: #fff;
        caret-color: var(--accent);
        font: inherit;
        font-size: 20px;
        line-height: 1.32;
        font-weight: 600;
        text-align: center;
    }
    .strip {
        display: flex;
        gap: 6px;
    }
    .mini {
        position: relative;
        flex: 1;
        aspect-ratio: 85 / 56;
        border: none;
        padding: 0;
        border-radius: 6px;
        overflow: hidden;
        background: var(--slide-bg);
        box-shadow: 0 0 0 1px var(--line);
    }
    .mini.on {
        box-shadow: 0 0 0 2px var(--accent);
    }
</style>
