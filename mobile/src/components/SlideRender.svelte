<!-- One slide of a song, drawn like the Mac's output: 1920x1080 scaled to the box it sits in.
     Small previews (textSize) fill the box with the background and show the words as plain text, so they stay readable. -->
<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import { slidePlainText } from "../lib/groups"
    import { cleared, mediaCache, outBackground } from "../lib/remote"
    import type { Show } from "../lib/types"
    import Textbox from "./Textbox.svelte"

    export let show: Show | null
    export let slideId: string = ""
    export let background: string = "" // layout background id
    export let hideText = false
    export let textSize = 0
    /** this slide is on the Mac's screen now: show the background that really plays, not the one saved in the song */
    export let onScreen = false

    const W = 1920
    const H = 1080

    let box: HTMLElement
    let scale = 0
    let observer: ResizeObserver | null = null
    onMount(() => {
        // always on: the same slide can turn from plain words into a drawn one when the window grows
        observer = new ResizeObserver(([entry]) => {
            const { width, height } = entry.contentRect
            scale = Math.min(width / W, height / H)
        })
        observer.observe(box)
    })
    onDestroy(() => observer?.disconnect())

    $: slide = show?.slides?.[slideId] || null
    $: media = background ? show?.media?.[background] : null
    // a slide without its own background shows over whatever plays on the Mac's screen now
    $: ownPath = media?.path || media?.id || ""
    $: path = onScreen ? $outBackground || ($cleared.background ? "" : ownPath) : ownPath || $outBackground
    $: bgSrc = path ? $mediaCache[path] || (/^(data:|https?:)/.test(path) ? path : "") : ""
    // a page of a PDF is the slide itself: nothing may be cut off
    $: page = !!slide && !(slide.items || []).length && !!ownPath && path === ownPath
    // the slide's own colour (PowerPoint). Plain white words can't be read on it, so then the slide is drawn also when small
    $: color = (!hideText && slide?.settings?.color) || ""
</script>

<div class="box" class:plain={!bgSrc} bind:this={box}>
    {#if textSize && !color}
        {#if bgSrc}<img class="bg" class:page src={bgSrc} alt="" />{/if}
        {#if slide && show && !hideText}<span class="text" style="font-size:{textSize}px">{slidePlainText(show, slideId)}</span>{/if}
    {:else if scale}
        <div class="frame" style="width:{W * scale}px;height:{H * scale}px;background:{color || 'transparent'}">
            {#if bgSrc}<img class="bg" class:page src={bgSrc} alt="" />{/if}
            {#if slide && !hideText}
                <span class="stage" style="transform:scale({scale})">
                    {#each slide.items || [] as item}
                        <Textbox {item} />
                    {/each}
                </span>
            {/if}
        </div>
    {/if}
</div>

<style>
    .box {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
    }
    .box.plain {
        background: #000;
    }
    .frame {
        position: relative;
        overflow: hidden;
        flex-shrink: 0;
    }
    .bg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .bg.page {
        object-fit: contain;
        background: #000;
    }
    .text {
        position: absolute;
        inset: 0 4px;
        display: flex;
        align-items: center;
        justify-content: center;
        white-space: pre-line;
        text-align: center;
        line-height: 1.3;
        font-weight: 600;
        color: #fff;
        overflow: hidden;
    }
    .stage {
        position: absolute;
        left: 0;
        top: 0;
        width: 1920px;
        height: 1080px;
        transform-origin: top left;
        pointer-events: none;
    }
</style>
