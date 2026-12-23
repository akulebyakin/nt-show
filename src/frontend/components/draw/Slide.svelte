<script lang="ts">
    import { onDestroy } from "svelte"
    import { draw, drawSettings, drawTool, outputs, styles } from "../../stores"
    import { getFirstActiveOutput, getOutputResolution } from "../helpers/output"
    import Output from "../output/Output.svelte"
    import { getStyleResolution } from "../slide/getStyleResolution"

    $: outputId = getFirstActiveOutput($outputs)?.id || ""
    // $: ref = $activeShow?.id ? getLayoutRef() : null
    // $: currentOutput = $outputs[outputId] || {}
    // $: Slide = currentOutput.out?.slide && ref ? _show().slides([ref[currentOutput.out.slide.index!]?.id]).get()?.[0] : null

    let width = 0
    let height = 0
    // Slide?.settings?.resolution
    $: resolution = getOutputResolution(outputId, $outputs, true, "", $styles)
    let ratio = 0

    let initial: ["x" | "y", number] = ["y", 0]
    let parent: HTMLElement | undefined
    function onMouseMove(e: any) {
        let slide = e.target.closest(".slide")

        if ($drawTool === "zoom") {
            if (zooming) moveZoom(e)
            return
        }

        if ((!e.buttons && $drawSettings[$drawTool]?.hold) || e.target.closest(".parent") !== parent || !slide || slide?.closest(".previewOutput")) {
            draw.set(null)
            initial = ["y", 0]
            return
        }

        const rect = slide.getBoundingClientRect()

        let x = (e.clientX - rect.left) / ratio
        let y = (e.clientY - rect.top) / ratio

        // straight
        let mode: "x" | "y" = e.shiftKey ? "x" : "y"
        if (!initial[1] || initial[0] !== mode) initial = [mode, mode === "x" ? x : y]
        if ($drawSettings[$drawTool]?.straight) {
            if (mode === "x") x = initial[1]
            else y = initial[1]
        }

        if ($drawTool === "pointer" || $drawTool === "focus") {
            let size = $drawSettings[$drawTool]?.size
            x -= size / 2
            y -= size / 2
        }

        draw.set({ x, y, resolution })
    }

    // ZOOM: nothing changes until the slide is pressed, the area under the mouse is enlarged until it is released

    const MIN_ZOOM = 110
    let zooming: HTMLElement | null = null

    function onMouseDown(e: any) {
        if ($drawTool !== "zoom") {
            onMouseMove(e)
            return
        }

        const slide = e.target.closest(".slide")
        if (e.button !== 0 || !slide) return

        // 100% used to be the way of turning the zoom off
        if (!(($drawSettings.zoom?.size ?? 200) > 100)) {
            drawSettings.update((a) => {
                a.zoom = { ...(a.zoom || {}), size: 200 }
                return a
            })
        }

        e.preventDefault()
        zooming = slide
        moveZoom(e)
    }

    function moveZoom(e: MouseEvent) {
        // released outside of the window
        if (!zooming || !(e.buttons & 1)) {
            stopZoom()
            return
        }

        const rect = zooming.getBoundingClientRect()
        const area = { width: rect.width / ratio, height: rect.height / ratio }
        const x = Math.min(Math.max((e.clientX - rect.left) / ratio, 0), area.width)
        const y = Math.min(Math.max((e.clientY - rect.top) / ratio, 0), area.height)
        draw.set({ x, y, resolution: area })
    }

    function stopZoom() {
        if (!zooming) return
        zooming = null
        draw.set(null)
    }

    onDestroy(stopZoom)

    const wheel = (e: any) => {
        if (draw === null || !$drawSettings[$drawTool]?.size || e.target.closest(".parent") !== parent || !e.target.closest(".slide")) return

        drawSettings.update((a) => {
            let newSize = 10
            if (e.altKey) newSize = 1
            if (e.ctrlKey || e.metaKey) newSize = 25

            let direction: number = e.deltaY > 0 ? 1 : -1
            const previousSize = a[$drawTool].size
            newSize = Math.max($drawTool === "zoom" ? MIN_ZOOM : 1, Math.min($drawTool === "zoom" ? 1000 : 2000, previousSize - newSize * direction))

            const sizeDiff = newSize - previousSize
            a[$drawTool].size = newSize

            // the zoom and the brush stay centered on the mouse
            if ($draw && ($drawTool === "pointer" || $drawTool === "focus")) draw.set({ x: $draw.x - sizeDiff / 2, y: $draw.y - sizeDiff / 2, resolution })

            return a
        })
    }
</script>

<svelte:window
    on:mouseup={() => {
        if (zooming) stopZoom()
        else if ($drawSettings[$drawTool]?.hold && $drawTool !== "zoom") draw.set(null)
    }}
    on:blur={stopZoom}
    on:mousemove={onMouseMove}
/>

<div class="parent" class:zoomTool={$drawTool === "zoom"} class:zooming={!!zooming} bind:this={parent} bind:offsetWidth={width} bind:offsetHeight={height}>
    <div style="width: 100%;height: 100%;display: flex;flex-direction: column;justify-content: center;" on:mousedown={onMouseDown} on:wheel|passive={wheel}>
        <Output {outputId} style={getStyleResolution(resolution, width, height, "fit")} bind:ratio mirror />
    </div>
</div>

<style>
    .parent {
        width: 100%;
        height: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        /* padding: 10px; */
        overflow: auto;
    }

    .parent.zoomTool :global(.slide) {
        cursor: zoom-in;
    }
    .parent.zoomTool.zooming :global(.slide) {
        cursor: move;
    }
</style>
