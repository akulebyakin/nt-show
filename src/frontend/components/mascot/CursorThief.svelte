<script lang="ts">
    import { onMount } from "svelte"
    import { createThief, THIEF_SIZE, updateThief, type Point, type Thief } from "./cursorThief"
    import { DRAG_DURATION, dragKeyframes, slideDrag, type SlideDrag } from "./slideDrag"
    import MascotGirl from "./MascotGirl.svelte"

    let thief: Thief | null = null
    let pointer: Point | null = null

    let frame = 0
    let timeout: NodeJS.Timeout | null = null
    let lastUpdate = 0

    function update() {
        stop()
        // she is busy with a slide
        if ($slideDrag) return

        const now = performance.now()
        const elapsed = now - lastUpdate
        lastUpdate = now

        const viewport = { width: window.innerWidth }
        if (!thief) {
            if (!pointer) return
            thief = createThief(pointer, viewport)
        }
        thief = updateThief(thief, pointer, viewport, elapsed)

        // only running needs every frame, the rest is animated by CSS
        if (thief.state === "run") frame = requestAnimationFrame(update)
        else if (thief.timeLeft > 0) timeout = setTimeout(update, thief.timeLeft)
    }

    function stop() {
        cancelAnimationFrame(frame)
        frame = 0
        if (timeout) clearTimeout(timeout)
        timeout = null
    }

    function requestUpdate() {
        if (!frame) frame = requestAnimationFrame(update)
    }

    function pointerMoved(e: MouseEvent) {
        pointer = { x: e.clientX, y: e.clientY }
        requestUpdate()
    }

    function pointerLeft() {
        pointer = null
        requestUpdate()
    }

    // DRAG SLIDES IN THE PREVIEW

    // her hands in the drawing, when she faces right
    const HANDS = { x: 53, y: 42 }
    const PROUD_DURATION = 700

    let carrier: HTMLElement | null = null
    let lastDrag: SlideDrag | null = null
    $: dragChanged($slideDrag)
    function dragChanged(drag: SlideDrag | null) {
        if (!drag && lastDrag) {
            // she continues to the pointer from where she let go of the slide
            const box = carrier?.getBoundingClientRect()
            if (box) {
                const x = box.left + box.width / 2
                const y = box.top + box.height / 2
                const proud = lastDrag.completed
                thief = { state: proud ? "proud" : "wait", x, y, side: 1, facing: "right", timeLeft: proud ? PROUD_DURATION : 0, attempts: 0 }
            }
            lastUpdate = performance.now()
            requestUpdate()
        }
        lastDrag = drag
    }

    function carry(node: HTMLElement, drag: SlideDrag) {
        const top = drag.bottom - THIEF_SIZE.height
        node.animate(
            dragKeyframes((offset) => `translate(${drag.left + drag.width * offset - HANDS.x}px, ${top}px)`),
            { duration: DRAG_DURATION, fill: "both" }
        )
    }

    onMount(() => {
        // "capture", so she also follows the pointer where a component stops the event
        window.addEventListener("mousemove", pointerMoved, { capture: true, passive: true })
        document.documentElement.addEventListener("mouseleave", pointerLeft)

        return () => {
            stop()
            window.removeEventListener("mousemove", pointerMoved, { capture: true })
            document.documentElement.removeEventListener("mouseleave", pointerLeft)
        }
    })
</script>

{#if $slideDrag}
    {#key $slideDrag.id}
        <div class="thief" use:carry={$slideDrag} bind:this={carrier}>
            <MascotGirl state="tug" facing="right" />
        </div>
    {/key}
{:else if thief}
    <div class="thief" style="transform: translate({thief.x - THIEF_SIZE.width / 2}px, {thief.y - THIEF_SIZE.height / 2}px);">
        <MascotGirl state={thief.state} facing={thief.facing} />
    </div>
{/if}

<style>
    .thief {
        position: fixed;
        top: 0;
        left: 0;
        /* above everything in the window, but every click goes through her */
        z-index: 5998;
        pointer-events: none;
    }
</style>
