<!-- NT Show: the part of the song that is on the screen, what comes next, and the switch between the multitrack player and the operator -->

<script lang="ts">
    import type { Output } from "../../../../types/Output"
    import { groups, special, showsCache } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { getPartProgress, getPartText } from "../../../utils/partProgress"
    import { getMidiCuesSettings, manualMode, setManualMode } from "../../actions/midiCues"
    import Icon from "../../helpers/Icon.svelte"
    import { getSongGroups } from "../../helpers/songGroups"

    export let currentOutput: Output

    $: slide = currentOutput?.out?.slide
    $: isShow = !!slide && (slide.type || "show") === "show" && !!$showsCache[slide.id]
    $: part = isShow ? getPart(slide!.id, slide!.layout, slide!.index ?? -1, $showsCache, $groups) : null
    function getPart(showId: string, layoutId: string | undefined, index: number, _shows: any, _groups: any) {
        return getPartProgress(getSongGroups(showId, layoutId), index)
    }

    $: hasPlayer = getMidiCuesSettings($special).enabled

    // the space key should change slide, not press the button again
    function toggle(e: MouseEvent) {
        ;(e.currentTarget as HTMLElement).blur()
        setManualMode(!$manualMode)
    }
</script>

{#if part || hasPlayer}
    <div class="part">
        <p class="now">
            {#if part}
                <b>{getPartText(part)}</b>
                {#if part.next}<span class="next" data-title={translateText("nt.part_next")}>→ {part.next}</span>{/if}
            {/if}
        </p>

        {#if hasPlayer}
            <button class:active={$manualMode} aria-pressed={$manualMode} data-title={translateText($manualMode ? "nt.manual_on_tip" : "nt.manual_off_tip")} on:click={toggle}>
                <Icon id="hand" size={0.8} white />
                {translateText("nt.manual")}
            </button>
        {/if}
    </div>
{/if}

<style>
    .part {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 28px;
        margin-top: 6px;
        font-size: 13px;
    }
    .now {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .next {
        margin-inline-start: 6px;
        color: var(--text-muted);
    }

    button {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
        min-height: 28px;
        padding: 0 10px;
        font-family: inherit;
        font-size: 12px;
        color: inherit;
        background-color: var(--control);
        border: 1px solid transparent;
        border-radius: var(--radius);
        cursor: pointer;
    }
    button:hover {
        background-color: var(--focus);
    }
    button.active {
        background-color: var(--selected);
        border-color: var(--secondary);
    }
</style>
