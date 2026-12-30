<script lang="ts">
    // NT Show: a part of the service without songs or media under it (choir, sermon...), in the same style as the other playlist items
    import type { ProjectShowRef } from "../../../types/Projects"
    import { actions } from "../../stores"
    import { getActionIcon } from "../actions/actions"
    import { getCalmColor } from "../helpers/color"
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
    <span class="icon" style={color ? `background-color: ${getCalmColor(color)};` : ""}>
        <Icon id={getServicePartIcon(show.name)} size={0.8} custom white />
    </span>

    <span class="name" class:full={!details}>
        {#if show.name?.length}
            {show.name}
        {:else}
            <span style="opacity: 0.5;"><T id="main.unnamed" /></span>
        {/if}
    </span>
    {#if details}
        <span class="details" data-title={details}>{details}</span>
    {/if}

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
        min-height: 25px;
        padding: 0 14px !important;
        justify-content: flex-start;
        gap: 8px;
        font-weight: normal;
        border: none !important;
        border-radius: var(--radius) !important;
        box-shadow: none !important;
    }
    :global(#projectArea .listSection button.part.isActive) {
        background-color: var(--row-selected) !important;
        box-shadow: inset 0 0 0 1px var(--row-outline) !important;
    }
    :global(#projectArea .listSection button.part:not(.isActive):hover) {
        background-color: var(--hover) !important;
    }

    /* wider than the icons of the songs, but the names stay in one column */
    .icon {
        flex-shrink: 0;
        width: 20px;
        height: 18px;
        margin: 0 -4px 0 -2px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: var(--radius);
    }

    .name,
    .details {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .name {
        flex: 1 0 auto;
        max-width: 75%;
        text-align: start;
        font-size: 13px;
        line-height: 1.3;
    }
    .name.full {
        flex: 1;
        max-width: none;
    }
    .details {
        flex: 0 1 auto;
        min-width: 0;
        font-size: 12px;
        color: var(--text-muted);
    }

    .time {
        flex-shrink: 0;
        display: flex;
        gap: 5px;
        font-size: 12px;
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
