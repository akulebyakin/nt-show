<script lang="ts">
    // NT Show: a part of the service without songs or media under it (choir, sermon...), in the same style as the other playlist items
    import type { ProjectShowRef } from "../../../types/Projects"
    import { actions } from "../../stores"
    import { getActionIcon } from "../actions/actions"
    import { fadeColor } from "../helpers/color"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import { joinTimeBig } from "../helpers/time"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { getServicePartIcon } from "./servicePart"

    export let show: ProjectShowRef
    export let isActive = false
    /** action started by this part */
    export let action = ""
    /** seconds left, only for the closest part */
    export let timeLeft = 0

    $: color = show.color || ""
    $: details = (show.notes || "").replace(/\s+/g, " ").trim()
</script>

<MaterialButton {isActive} class="part {$$props.class || ''}" on:click tab>
    <span class="bar" style="background-color: {color || 'var(--text-muted)'};"></span>

    <span class="icon" style="background-color: {color ? fadeColor(color, 0.28) : 'var(--control)'};">
        <Icon id={getServicePartIcon(show.name)} size={1.1} custom white />
    </span>

    <span class="text">
        <span class="name" class:wrap={!details}>
            {#if show.name?.length}
                {show.name}
            {:else}
                <span style="opacity: 0.5;"><T id="main.unnamed" /></span>
            {/if}
        </span>
        {#if details}
            <span class="details" data-title={details}>{details}</span>
        {/if}
    </span>

    {#if show.data?.time}
        <span class="time">
            {show.data.time}
            {#if timeLeft}
                <span class="left">{joinTimeBig(timeLeft)}</span>
            {/if}
        </span>
    {/if}

    {#if action && $actions[action]}
        <span class="action" data-title={$actions[action].name}>
            <Icon id={getActionIcon(action)} size={0.8} white />
        </span>
    {/if}
</MaterialButton>

<style>
    /* same sizes as the project items in ShowButton */
    :global(#projectArea .listSection button.part) {
        width: 100%;
        min-height: 40px;
        padding: 4px 8px !important;
        justify-content: flex-start;
        gap: 10px;
        font-weight: normal;
        border: none !important;
        border-radius: 7px !important;
        box-shadow: none !important;
    }
    :global(#projectArea .listSection button.part.isActive) {
        background-color: var(--selected) !important;
    }
    :global(#projectArea .listSection button.part:not(.isActive):hover) {
        background-color: var(--control) !important;
    }

    .bar {
        flex-shrink: 0;
        width: 4px;
        height: 22px;
        border-radius: 2px;
    }
    .icon {
        flex-shrink: 0;
        width: 32px;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 6px;
    }

    .text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
    }
    .name,
    .details {
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .name {
        font-size: 13px;
        line-height: 1.3;
    }
    /* without notes there is room for a second line */
    .name.wrap {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        white-space: normal;
        text-align: start;
    }
    .details {
        font-size: 11px;
        color: var(--text-muted);
    }

    .time {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        font-size: 11px;
        font-variant-numeric: tabular-nums;
        color: var(--text-muted);
    }
    .left {
        color: var(--secondary);
    }
    .action {
        flex-shrink: 0;
        display: flex;
    }
</style>
