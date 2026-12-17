<!-- NT Show: name, resolution and state of an output, shown above its preview -->

<script lang="ts">
    import type { Output } from "../../../../types/Output"
    import { ndiData, outputs, outputState } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Icon from "../../helpers/Icon.svelte"
    import { getOutputResolution } from "../../helpers/output"
    import { isOutputShown, toggleOutputLock } from "./outputState"

    export let output: Output & { id: string }
    export let outs: Output[] = []

    $: canLock = outs.length > 1 && !output.stageOutput
    $: isLocked = canLock && !output.active

    $: resolution = getOutputResolution(output.id, $outputs, true)

    $: hasContent = !!(output.out?.slide || output.out?.background || output.out?.overlays?.length)
    $: isShown = [isOutputShown(output), $outputState, $ndiData][0]

    $: state = isLocked ? "locked" : isShown ? (hasContent ? "live" : "on") : hasContent ? "preview" : "off"
</script>

<div class="outputHeader" style="--output-color: {output.color || 'transparent'};">
    <button class="name output_button context #output_active_button" id={output.id} class:canLock class:isLocked data-title={canLock ? translateText("actions.toggle_output_lock") : ""} on:click={(e) => canLock && toggleOutputLock(output.id, e.ctrlKey || e.metaKey)}>
        {#if outs.length > 1}<span class="color"></span>{/if}
        {#if output.stageOutput}<Icon id="stage" size={0.8} white />{/if}
        <p>{output.name}</p>
        {#if resolution?.width}<span class="resolution">{resolution.width}×{resolution.height}</span>{/if}
    </button>

    {#if state !== "off"}
        <span class="state {state}">
            <span class="dot"></span>
            <span>{translateText(`nt.output_${state}`)}</span>
        </span>
    {/if}
</div>

<style>
    .outputHeader {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
        min-height: 18px;

        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--text-muted);
    }

    .name {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;

        background: none;
        border: none;
        color: inherit;
        font: inherit;
        letter-spacing: inherit;
        text-transform: inherit;
    }
    .name.canLock {
        cursor: pointer;
    }
    .name.canLock:hover {
        color: var(--text);
    }
    .name.isLocked p {
        text-decoration: line-through;
    }
    .name p {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .color {
        flex-shrink: 0;
        width: 8px;
        height: 8px;
        border-radius: 2px;
        background-color: var(--output-color);
    }
    .resolution {
        white-space: nowrap;
        opacity: 0.8;
    }

    .state {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
        white-space: nowrap;
    }
    .dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background-color: currentColor;
    }
    .state.live {
        color: #ff6b61;
    }
    .state.on {
        color: #5fd38a;
    }
    .state.locked {
        color: #ffb16d;
    }
</style>
