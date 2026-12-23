<!-- The focus (dark screen with a light spot) and the pointer. They stay in place, and fade in and out with CSS -->

<script lang="ts">
    import type { Draw } from "../../../types/Draw"
    import { draw } from "../../stores"

    export let type: "focus" | "pointer"
    export let settings: { [key: string]: any } = {}

    // keep the last position while fading out
    let position: Draw | null = null
    let visible = false
    $: update($draw)
    function update(pos: Draw | null) {
        if (!pos) {
            visible = false
            return
        }

        const first = !position
        position = pos
        // start transparent to fade in the first time as well
        if (first) requestAnimationFrame(() => (visible = $draw !== null))
        else visible = true
    }

    $: size = settings.size || 100
    // the edge fades from the full color to nothing inside the spot
    $: edge = settings.glow ? size * 0.09 : 0
    $: style = `--color: ${settings.color};--opacity: ${settings.opacity ?? 0.8};--edge: ${edge}px;--line: ${Math.max(5, size * 0.09)}px;--glow: ${size / 4}px;border-radius: ${settings.radius}%;width: ${size}px;height: ${size}px;`
</script>

{#if position}
    <div class="spot {type}" class:visible class:hollow={settings.hollow === true} class:glow={settings.glow === true} style="left: {position.x}px;top: {position.y}px;{style}" />
{/if}

<style>
    .spot {
        position: absolute;
        pointer-events: none;

        opacity: 0;
        visibility: hidden;
        transition:
            opacity 0.2s ease,
            transform 0.2s ease,
            visibility 0s 0.2s;
    }
    .spot.visible {
        opacity: var(--opacity);
        visibility: visible;
        transition:
            opacity 0.2s ease,
            transform 0.2s ease;
    }

    .focus {
        box-shadow: 0 0 0 50000px var(--color);
    }
    /* a bit larger than the spot, to not leave a thin line where the shadows meet */
    .focus::after {
        content: "";
        position: absolute;
        inset: -2px;
        border-radius: inherit;
        box-shadow: inset 0 0 var(--edge) calc(var(--edge) + 2px) var(--color);
    }

    .pointer {
        transform: scale(1.5);
        background-color: var(--color);
        /* the thin dark edge keeps it visible on a light slide */
        box-shadow: 0 0 6px rgb(0 0 0 / 0.55);
    }
    .pointer.visible {
        transform: none;
    }
    .pointer.hollow {
        background-color: color-mix(in srgb, var(--color) 15%, transparent);
        border: var(--line) solid var(--color);
        box-shadow:
            0 0 6px rgb(0 0 0 / 0.55),
            inset 0 0 6px rgb(0 0 0 / 0.55);
    }
    .pointer.glow {
        box-shadow: 0 0 var(--glow) calc(var(--glow) / 4) var(--color);
    }
    .pointer.hollow.glow {
        box-shadow:
            0 0 var(--glow) calc(var(--glow) / 4) var(--color),
            inset 0 0 var(--glow) var(--color);
    }
</style>
