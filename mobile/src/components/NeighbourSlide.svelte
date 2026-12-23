<!-- A big slide that is also a button: the previous, the current or the next one. -->
<script lang="ts">
    import type { Neighbour } from "../lib/neighbours"
    import { mediaCache, requestThumbnail } from "../lib/remote"
    import { isPictureSlide, slideWords, textOn } from "../lib/groups"
    import FitText from "./FitText.svelte"
    import SlideRender from "./SlideRender.svelte"

    export let slide: Neighbour | null
    export let role: "previous" | "current" | "next"
    export let live = false
    /** what to say when there is nothing to show */
    export let empty = ""

    const LABEL = { previous: "Предыдущий слайд", current: "Текущий слайд, открыть меню", next: "Следующий слайд" }
    // a narrow or a tiny block: large words over the whole block instead of a slide too small to read
    let width = 0
    let height = 0
    $: words = slide?.ref && (width / height < 1.25 || Math.min(width, (height * 16) / 9) < 220) && !isPictureSlide(slide.show, slide.ref.id) ? slideWords(slide.show, slide.ref.id) : ""

    $: if (slide?.kind === "media") requestThumbnail(slide.path)
    // from another song or a picture: say which one
    $: title = slide ? (slide.item !== null || !slide.ref ? slide.name : /[\p{L}\p{N}]/u.test(slide.ref.group) ? slide.ref.group : `Слайд ${slide.ref.index + 1}`) : ""
</script>

<button class="cell {role}" class:live class:off={role === "current" && !live} disabled={role !== "current" && !slide} aria-label="{LABEL[role]}{title ? `: ${title}` : ''}" on:click>
    <span class="picture" bind:clientWidth={width} bind:clientHeight={height}>
        {#if slide?.kind === "media"}
            {#if $mediaCache[slide.path]}<img src={$mediaCache[slide.path]} alt="" />{/if}
        {:else if slide?.ref}
            <SlideRender show={slide.show} slideId={slide.ref.id} background={slide.ref.background || ""} onScreen={role === "current" && live} textSize={words ? 1 : 0} hideText={!!words} />
            {#if words}<FitText text={words} />{/if}
        {/if}
        {#if role === "current" && !live}<span class="note">{empty}</span>{/if}
    </span>
    {#if title}
        <span class="plate" style={slide?.ref ? `background:${slide.ref.color};color:${textOn(slide.ref.color)}` : ""}>
            {#if role === "previous"}<span aria-hidden="true">‹</span>{/if}
            <span class="title">{title}</span>
            {#if role === "next"}<span aria-hidden="true">›</span>{/if}
        </span>
    {/if}
</button>

<style>
    .cell {
        position: relative;
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        width: 100%;
        height: 100%;
        padding: 0;
        border: none;
        border-radius: 10px;
        overflow: hidden;
        background: #000;
        color: #fff;
        box-shadow: 0 0 0 1px var(--line);
        touch-action: manipulation;
    }
    .cell.live {
        box-shadow: 0 0 0 2.5px var(--live);
    }
    .cell:disabled {
        background: var(--sheet);
    }
    .picture {
        position: relative;
        flex: 1;
        min-height: 0;
        width: 100%;
    }
    .off .picture > :global(.box),
    .off .picture > :global(.fit),
    .off img {
        opacity: 0.2;
    }
    img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
    }
    .note {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 8px;
        font-size: 16px;
        font-weight: 700;
        text-align: center;
    }
    .plate {
        flex-shrink: 0;
        width: 100%;
        height: 20px;
        display: flex;
        align-items: center;
        gap: 5px;
        padding: 0 8px;
        background: #f2f2f3;
        color: var(--bg);
        font-size: 12px;
        font-weight: 700;
        white-space: nowrap;
    }
    .next .plate {
        justify-content: flex-end;
    }
    .title {
        overflow: hidden;
        text-overflow: ellipsis;
    }
</style>
