<!-- NT Show: drag the edge between two parts of a side panel, double-click it to go back to the default -->

<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { startResizing, stopResizing } from "../../utils/cursor"

    /** the height is a part of this element */
    export let container: HTMLElement | undefined
    /** the edge of the part that is resized */
    export let edge: "top" | "bottom"

    const dispatch = createEventDispatcher<{ drag: number; drop: void; reset: void }>()
    let dragging = false

    function start(e: PointerEvent) {
        if (e.button !== 0) return
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        startResizing("ns-resize")
        dragging = true
    }
    function move(e: PointerEvent) {
        const box = container?.getBoundingClientRect()
        if (!dragging || !box?.height) return
        dispatch("drag", (edge === "top" ? box.bottom - e.clientY : e.clientY - box.top) / box.height)
    }
    function stop() {
        if (!dragging) return
        dragging = false
        stopResizing()
        dispatch("drop")
    }
</script>

<!-- svelte-ignore a11y-no-static-element-interactions -->
<div class="handle {edge}" on:pointerdown={start} on:pointermove={move} on:pointerup={stop} on:lostpointercapture={stop} on:dblclick={() => dispatch("reset")} />

<style>
    .handle {
        position: absolute;
        left: 0;
        right: 0;
        height: 8px;
        z-index: 4;
        cursor: ns-resize;
        touch-action: none;
    }
    .handle.top {
        top: -4px;
    }
    .handle.bottom {
        bottom: -4px;
    }
    .handle:hover {
        background: linear-gradient(transparent 3px, var(--secondary) 3px 5px, transparent 5px);
    }
</style>
