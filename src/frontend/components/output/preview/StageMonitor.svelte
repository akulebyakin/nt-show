<!-- NT Show: what the musicians see, next to the main preview -->

<script lang="ts">
    import { activeStage, outputs, stageShows } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { openViewMode } from "../../../utils/viewModes"
    import { keysToID, sortByName } from "../../helpers/array"
    import PanelSection from "../../main/PanelSection.svelte"
    import StageLayout from "../../stage/StageLayout.svelte"

    // no stage output yet: show the first layout, so it is clear what it will look like
    $: stageOutputs = sortByName(keysToID($outputs).filter((a) => a.enabled && a.stageOutput && $stageShows[a.stageOutput]))
    $: firstLayoutId = sortByName(keysToID($stageShows))[0]?.id || ""
    $: monitors = stageOutputs.length ? stageOutputs.map((a) => ({ outputId: a.id, layoutId: a.stageOutput || "", name: a.name })) : firstLayoutId ? [{ outputId: "", layoutId: firstLayoutId, name: $stageShows[firstLayoutId]?.name || "" }] : []

    function open(layoutId: string) {
        activeStage.set({ id: layoutId, items: [] })
        openViewMode("stage")
    }
</script>

{#if monitors.length}
    <PanelSection id="stage" title="nt.stage_monitor" collapsible>
        {#each monitors as { outputId, layoutId, name } (outputId + layoutId)}
            <button id={outputId} class="monitor {outputId ? 'output_button context #output_preview' : ''}" data-title="{name} – {translateText('nt.open_stage')}" on:click={() => open(layoutId)}>
                <StageLayout {outputId} stageId={layoutId} preview edit={false} />
            </button>
        {/each}
    </PanelSection>
{/if}

<style>
    .monitor {
        position: relative;
        display: flex;
        width: 100%;
        aspect-ratio: 16/9;
        padding: 0;

        background-color: black;
        border: none;
        border-radius: 6px;
        overflow: hidden;
        color: inherit;
        font: inherit;
        cursor: pointer;
    }
    .monitor > :global(*) {
        pointer-events: none;
        flex: 1;
        min-width: 0;
    }
    .monitor:hover {
        outline: 1px solid var(--border);
        outline-offset: 0;
    }
</style>
