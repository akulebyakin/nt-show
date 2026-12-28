<!-- NT Show: moves a whole slide at once, like PowerPoint does -->
<!-- The slide is changed in one step, and a still copy of the old one is shown next to it until the effect is over -->

<script lang="ts">
    import { onDestroy, tick } from "svelte"
    import type { Transition } from "../../../../types/Show"
    import { copyElement, getEffectBox, playEffect, syncAnimations, clearEffectMask } from "../../../utils/slideEffectPlayer"
    import { slideEffects } from "../../../utils/slideEffects"
    import { getEasing } from "../../../utils/transitions"

    /** hides what is left of a slide that was shown without this layer */
    export let active = false

    let stage: HTMLElement | undefined
    let oldHost: HTMLElement | undefined
    let live: HTMLElement | undefined

    let running = false
    let animations: Animation[] = []
    let copy: HTMLElement | null = null
    let playId = 0
    let finishTimeout: NodeJS.Timeout | null = null

    /** Call right before the slide changes. */
    export function begin() {
        finish()
        if (!live || !oldHost) return

        copy = copyElement(live)
        copy.classList.remove("live")
        oldHost.appendChild(copy)
        syncAnimations(live, copy)
        running = true
    }

    /**
     * Call right after the slide has changed.
     * @param colors backgrounds of the old and the new slide, null when something else is behind them
     */
    export async function play(transition: Transition, colors: { old: string; new: string } | null) {
        const id = ++playId
        await tick()
        if (id !== playId || !live || !copy || !stage || !oldHost) return

        if (transition.type === "none" || !transition.duration) {
            finish()
            return
        }

        const effect = slideEffects[transition.type]
        const solid = !!colors && !effect?.contentOnly
        const box = getEffectBox(stage, solid)
        const easing = getEasing(transition.easing)

        stage.style.background = solid ? effect?.base || "" : ""
        live.style.background = solid ? colors!.new : ""
        copy.style.background = solid ? colors!.old : ""

        // some effects cut the old slide into pieces
        const pieces = [copy]
        for (let i = 1; i < (effect?.parts || 1); i++) {
            const piece = copyElement(copy)
            oldHost.appendChild(piece)
            pieces.push(piece)
        }

        animations = [playEffect(live, transition, "in", { easing, box }), ...pieces.map((piece, i) => playEffect(piece, transition, "out", { easing, box, part: effect?.parts ? i : undefined }))]
        const done = () => {
            if (id === playId) finish()
        }
        animations[0].onfinish = done
        // a hidden window draws no frames, and never finishes an animation
        finishTimeout = setTimeout(done, transition.duration + 1000)
    }

    function finish() {
        playId++
        if (finishTimeout) clearTimeout(finishTimeout)
        finishTimeout = null
        animations.forEach((animation) => {
            animation.onfinish = null
            animation.cancel()
        })
        animations = []
        copy = null
        running = false

        oldHost?.replaceChildren()
        if (stage) stage.style.background = ""
        if (live) {
            live.style.background = ""
            clearEffectMask(live)
        }
    }

    onDestroy(finish)
</script>

<div class="stage" class:running class:active bind:this={stage}>
    <div class="old" bind:this={oldHost} />
    <div class="live" bind:this={live}>
        <slot />
    </div>
</div>

<style>
    /* nothing changes for the slide while there is no effect */
    .stage,
    .old,
    .live {
        display: contents;
    }

    .stage.running {
        display: block;
        position: absolute;
        inset: 0;
        overflow: hidden;
        isolation: isolate;
        pointer-events: none;
    }
    .stage.running .live,
    .old > :global(div) {
        display: block;
        position: absolute;
        inset: 0;
        overflow: hidden;
    }

    .stage.active .live > :global(.transitioner) {
        display: none;
    }
</style>
