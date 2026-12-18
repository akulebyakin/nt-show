<!-- NT Show: what the musicians see, next to the main preview -->

<script lang="ts">
    import { activeStage, outputs, stageShows } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { openViewMode } from "../../../utils/viewModes"
    import { keysToID, sortByName } from "../../helpers/array"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import PanelSection from "../../main/PanelSection.svelte"
    import StageLayout from "../../stage/StageLayout.svelte"

    // no stage output yet: say so, a black box looked like something was broken
    $: stageOutputs = sortByName(keysToID($outputs).filter((a) => a.enabled && a.stageOutput && $stageShows[a.stageOutput]))
    $: firstLayoutId = sortByName(keysToID($stageShows))[0]?.id || ""
    $: monitors = stageOutputs.map((a) => ({ outputId: a.id, layoutId: a.stageOutput || "", name: a.name }))

    function open(layoutId: string) {
        activeStage.set({ id: layoutId, items: [] })
        openViewMode("stage")
    }
</script>

<PanelSection id="stage" title="nt.stage_monitor" collapsible>
    {#each monitors as { outputId, layoutId, name } (outputId + layoutId)}
        <button id={outputId} class="monitor output_button context #output_preview" data-title="{name} – {translateText('nt.open_stage')}" on:click={() => open(layoutId)}>
            <StageLayout {outputId} stageId={layoutId} preview edit={false} />
        </button>
    {:else}
        <button class="monitor empty" on:click={() => (firstLayoutId ? open(firstLayoutId) : openViewMode("stage"))}>
            <Icon id="stage" size={1.4} white />
            <span class="title"><T id="nt.no_stage" /></span>
            <span class="hint"><T id="nt.no_stage_hint" /></span>
        </button>
    {/each}
</PanelSection>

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
    .monitor.empty {
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        background-color: var(--primary-darkest);
        border: 1px dashed var(--border);
    }
    .monitor.empty > :global(*) {
        flex: 0 0 auto;
    }
    .monitor.empty .title {
        margin-top: 4px;
        font-size: 0.9em;
        color: var(--text);
        opacity: 0.8;
    }
    .monitor.empty .hint {
        font-size: 0.78em;
        color: var(--text-muted);
    }
    .monitor:hover {
        outline: 1px solid var(--border);
        outline-offset: 0;
    }
</style>
