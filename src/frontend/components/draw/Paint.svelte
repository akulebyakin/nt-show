<script lang="ts">
    import { onMount } from "svelte"
    import type { Draw, DrawLine } from "../../../types/Draw"
    import { draw, drawSettings, outputs, paintCache, paintCacheSlide, styles } from "../../stores"
    import { clone } from "../helpers/array"
    import { getFirstActiveOutput, getOutputResolution } from "../helpers/output"
    import { drawStroke, splitStrokes } from "./paintStrokes"

    export let settings: { [key: string]: any } = {}

    let canvas: HTMLCanvasElement | null = null
    let ctx: CanvasRenderingContext2D | null = null

    let lines: DrawLine[] = []

    $: outputId = getFirstActiveOutput($outputs)?.id || ""
    $: resolution = getOutputResolution(outputId, $outputs, true, "", $styles)

    $: outSlide = $outputs[outputId]?.out?.slide
    $: outSlideId = (outSlide?.id || "") + (outSlide?.index || 0) + (outSlide?.layout || "")
    let previousOutSlideId = ""
    $: linkToSlide = settings.link_to_slide
    $: if (linkToSlide && outSlideId !== undefined) updateDrawing()
    function updateDrawing() {
        if (!mounted) return

        paintCacheSlide.update((a) => {
            a[previousOutSlideId] = clone(lines)
            return a
        })

        paintCache.set(clone($paintCacheSlide[outSlideId] || []))
        lines = $paintCache
        redraw()

        previousOutSlideId = outSlideId
    }

    let mounted = false
    onMount(() => {
        if (canvas) ctx = canvas.getContext("2d")
        if ($paintCache) {
            lines = clone(linkToSlide ? $paintCacheSlide[outSlideId] || [] : $paintCache)
        }
        redraw()
        mounted = true
    })

    // finished strokes are kept on their own canvas, only the current one is drawn again when it changes
    let finished: HTMLCanvasElement | null = null
    let stroke: Exclude<DrawLine, "mouseup">[] = []

    function redraw() {
        if (!canvas || !ctx) return

        finished = document.createElement("canvas")
        finished.width = canvas.width
        finished.height = canvas.height
        const finishedCtx = finished.getContext("2d")
        if (finishedCtx) splitStrokes(lines).forEach((points) => drawStroke(finishedCtx, points))

        stroke = []
        render()
    }

    function render() {
        if (!canvas || !ctx) return

        ctx.clearRect(0, 0, canvas.width, canvas.height)
        if (finished) ctx.drawImage(finished, 0, 0)
        if (stroke.length) drawStroke(ctx, stroke)
    }

    // TODO: history!

    $: if (settings.clear) clear()
    function clear() {
        if (!ctx) return

        lines = []
        paintCache.set([])
        redraw()

        setTimeout(() => {
            drawSettings.update((a) => {
                if (a.paint?.clear) delete a.paint.clear
                return a
            })
        }, 100)
    }

    $: if (mounted) paint($draw)
    function paint(pos: Draw | null) {
        if (!pos) {
            finishStroke()
            return
        }

        const point = {
            x: pos.x,
            y: pos.y,
            size: settings.size || 10,
            color: settings.color || "#ffffff",
            ...(settings.dots ? { dots: true } : {}),
            ...(settings.threed ? { threed: true } : {})
        }
        stroke.push(point)
        lines.push(point)
        paintCache.set(lines)
        render()
    }

    function finishStroke() {
        if (lines.length && lines[lines.length - 1] !== "mouseup") lines.push("mouseup")
        if (!stroke.length) return

        const finishedCtx = finished?.getContext("2d")
        if (finishedCtx) drawStroke(finishedCtx, stroke)
        stroke = []
    }
</script>

<canvas bind:this={canvas} width={resolution.width} height={resolution.height} />

<style>
    canvas {
        position: absolute;
        top: 0;
        left: 0;
        border: none;
        background-color: transparent;
        width: 100%;
        height: 100%;
    }
</style>
