<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { Resolution } from "../../../../types/Settings"
    import { translate } from "../../util/helpers"
    import { GetLayout } from "../../util/output"
    import { send } from "../../util/socket"
    import { dictionary, isCleared, mediaCache, outData, outLayout, outShow, outSlide, overlays, styleRes } from "../../util/stores"
    import Textbox from "../show/Textbox.svelte"
    import Zoomed from "../show/Zoomed.svelte"

    export let live: boolean

    const dispatch = createEventDispatcher<{ navigate: "previous_slide" | "next_slide" }>()

    let resolution: Resolution
    $: resolution = $styleRes?.width && $styleRes?.height ? $styleRes : { width: 1920, height: 1080 }

    $: layoutSlide = $outShow && $outSlide !== null ? GetLayout($outShow, $outLayout)[$outSlide] : null
    $: slide = (!$isCleared.slide && layoutSlide && $outShow?.slides?.[layoutSlide.id]) || null

    // the media on the background layer, or the one that belongs to the slide until the layer is known
    $: background = $outData?.background
    $: backgroundPath = $isCleared.background ? "" : background?.path || background?.id || $outShow?.media?.[layoutSlide?.background || ""]?.path || ""
    $: isDirectPath = /^(data|https?|blob):/.test(backgroundPath)
    $: backgroundSrc = $mediaCache[backgroundPath] || (isDirectPath ? backgroundPath : "")
    $: if (backgroundPath && !isDirectPath && !$mediaCache[backgroundPath]) send("API:get_thumbnail", { path: backgroundPath, small: true })

    $: activeOverlays = $isCleared.overlays ? [] : ($outData?.overlays || []).map((id) => $overlays[id]).filter(Boolean)

    function click(e: MouseEvent) {
        const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
        dispatch("navigate", e.clientX - box.left < box.width / 3 ? "previous_slide" : "next_slide")
    }
</script>

<button class="preview" class:live style="aspect-ratio: {resolution.width}/{resolution.height};" aria-label={translate("nt.remote_preview", $dictionary)} on:click={click}>
    <Zoomed {resolution} style="width: 100%;" background={slide?.settings?.color || "black"}>
        {#if backgroundSrc}
            <img src={backgroundSrc} alt="" draggable="false" />
        {/if}
        {#each slide?.items || [] as item}
            <Textbox {item} />
        {/each}
        {#each activeOverlays as overlay}
            {#each overlay.items || [] as item}
                <Textbox {item} />
            {/each}
        {/each}
    </Zoomed>

    {#if !live}
        <span class="empty">{translate("nt.remote_empty", $dictionary)}</span>
    {/if}
</button>

<style>
    .preview {
        position: relative;
        display: block;
        width: 100%;
        padding: 0;
        border: none;
        border-radius: 10px;
        background-color: black;
        color: inherit;
        font: inherit;
        text-align: start;
        overflow: hidden;
        outline: 1px solid var(--phone-line);
        outline-offset: 0;
    }
    .preview.live {
        outline: 2px solid var(--phone-live);
    }

    /* gradients are set as the slide color */
    .preview :global(.slide) {
        height: 100%;
    }

    img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
    }

    .empty {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 13px;
        color: var(--phone-muted);
    }
</style>
