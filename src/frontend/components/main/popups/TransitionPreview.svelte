<!-- NT Show: a small picture of a transition, it plays when the mouse is over it -->

<script lang="ts">
    import { onDestroy } from "svelte"
    import type { TransitionType } from "../../../../types/Show"
    import { getEffectBox, playEffect, setEffectMask } from "../../../utils/slideEffectPlayer"
    import { getEffectFrame, slideEffects } from "../../../utils/slideEffects"
    import { getEasing } from "../../../utils/transitions"

    export let type: TransitionType
    export let custom: any = {}
    export let playing = false

    // those are black in the middle
    const stillPosition = ["fade_black", "reveal"].includes(type) ? 0.25 : 0.42
    const DURATION = 900

    let stage: HTMLElement | undefined
    let newSlide: HTMLElement | undefined
    let oldSlides: (HTMLElement | undefined)[] = []

    const effect = slideEffects[type]
    const pieces = Array.from({ length: effect?.parts || 1 }, (_, i) => i)

    $: if (stage && newSlide) update(playing, custom)

    let animations: Animation[] = []
    let timeout: NodeJS.Timeout | null = null
    function stop() {
        if (timeout) clearTimeout(timeout)
        timeout = null
        animations.forEach((animation) => animation.cancel())
        animations = []
    }
    onDestroy(stop)

    function update(isPlaying: boolean, customData: any) {
        stop()
        if (type === "none") return

        if (isPlaying) play()
        else showStill(customData)
    }

    const getSlides = () => [{ node: newSlide!, role: "in" as const, part: undefined }, ...oldSlides.filter((node): node is HTMLElement => !!node).map((node, i) => ({ node, role: "out" as const, part: effect?.parts ? i : undefined }))]

    function showStill(customData: any) {
        const box = getEffectBox(stage!, true)
        getSlides().forEach(({ node, role, part }) => {
            node.style.cssText = ""
            setEffectMask(node, type, role, customData)
            node.style.cssText += getEffectFrame(type, stillPosition, role, customData, box, part)
        })
    }

    function play() {
        const box = getEffectBox(stage!, true)
        animations = getSlides().map(({ node, role, part }) => playEffect(node, { type, duration: DURATION, easing: "sine", custom }, role, { easing: getEasing("sine"), box, part }))
        timeout = setTimeout(play, DURATION + 500)
    }
</script>

<div class="stage" style={effect?.base ? `background: ${effect.base};` : ""} bind:this={stage}>
    {#each pieces as piece}
        <div class="slide old" bind:this={oldSlides[piece]}>A</div>
    {/each}
    <div class="slide new" bind:this={newSlide}>B</div>
</div>

<style>
    .stage {
        position: relative;
        width: 80px;
        height: 45px;
        overflow: hidden;
        isolation: isolate;
        background: var(--primary-darkest);
        pointer-events: none;
    }

    .slide {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 24px;
        font-weight: bold;
        line-height: 1;
    }
    .old {
        background: color-mix(in srgb, var(--text) 25%, var(--primary-darkest));
        color: color-mix(in srgb, var(--text) 60%, var(--primary-darkest));
    }
    .new {
        background: color-mix(in srgb, var(--text) 75%, var(--primary-darkest));
        color: var(--primary-darkest);
    }
</style>
