<!-- NT Show: a blurred copy of a picture or video, placed behind it to fill the empty edges -->

<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import type { MediaStyle } from "../../../types/Main"
    import { DEFAULT_BLUR_AMOUNT, getBlurFillStyle, getCopySize, getCoverCrop, hasBars } from "./blurFill"
    import { getRotation } from "./inspector/playback"

    /** the element that shows the media, its own frames are copied, so the fill is always in step with it */
    export let source: HTMLImageElement | HTMLVideoElement | null | undefined = null
    export let mediaStyle: MediaStyle = {}

    let container: HTMLDivElement | null = null
    let canvas: HTMLCanvasElement | null = null
    let visible = false

    $: blurAmount = mediaStyle.fitOptions?.blurAmount ?? DEFAULT_BLUR_AMOUNT
    $: if (container && canvas) follow(source)
    $: if (blurAmount !== undefined) draw()

    const events = ["load", "loadeddata", "seeked"]
    let followed: HTMLImageElement | HTMLVideoElement | null = null
    let frameRequest = 0

    function follow(newSource: typeof source) {
        if (followed === (newSource || null)) return
        unfollow()
        if (!newSource) return

        followed = newSource
        events.forEach((event) => newSource.addEventListener(event, draw))
        if (newSource instanceof HTMLVideoElement) frameRequest = newSource.requestVideoFrameCallback(nextFrame)
        draw()
    }

    function unfollow() {
        const oldSource = followed
        if (!oldSource) return
        events.forEach((event) => oldSource.removeEventListener(event, draw))
        if (oldSource instanceof HTMLVideoElement) oldSource.cancelVideoFrameCallback(frameRequest)
        followed = null
    }

    function nextFrame() {
        if (!(followed instanceof HTMLVideoElement)) return
        draw()
        frameRequest = followed.requestVideoFrameCallback(nextFrame)
    }

    function draw() {
        if (!followed || !canvas || !container) return

        const isVideo = followed instanceof HTMLVideoElement
        const media = followed instanceof HTMLVideoElement ? { width: followed.videoWidth, height: followed.videoHeight } : { width: followed.naturalWidth, height: followed.naturalHeight }
        const screen = { width: container.clientWidth, height: container.clientHeight }

        const isSideways = getRotation(mediaStyle) % 180 !== 0
        visible = hasBars(isSideways ? { width: media.height, height: media.width } : media, screen)
        if (!visible || (isVideo && (followed as HTMLVideoElement).readyState < 2)) return

        const copy = getCopySize(screen, blurAmount)
        if (canvas.width !== copy.width || canvas.height !== copy.height) {
            canvas.width = copy.width
            canvas.height = copy.height
        }

        const ctx = canvas.getContext("2d")
        if (!ctx) return
        ctx.imageSmoothingQuality = isVideo ? "low" : "high"
        const crop = getCoverCrop(media, screen)
        ctx.clearRect(0, 0, copy.width, copy.height)
        ctx.drawImage(followed, crop.x, crop.y, crop.width, crop.height, 0, 0, copy.width, copy.height)
    }

    let resizeObserver: ResizeObserver | null = null
    onMount(() => {
        resizeObserver = new ResizeObserver(draw)
        if (container) resizeObserver.observe(container)
    })
    onDestroy(() => {
        resizeObserver?.disconnect()
        unfollow()
    })
</script>

<div class="fill" bind:this={container}>
    <canvas bind:this={canvas} class:visible style={getBlurFillStyle(mediaStyle)} />
</div>

<style>
    .fill {
        position: absolute;
        inset: 0;
        overflow: hidden;
        pointer-events: none;
        /* the blur is a part of the width (cqw) */
        container-type: size;
    }

    canvas {
        position: absolute;
        visibility: hidden;
    }
    canvas.visible {
        visibility: visible;
    }
</style>
