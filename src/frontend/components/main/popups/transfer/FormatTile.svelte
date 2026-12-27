<script lang="ts">
    import Icon from "../../../helpers/Icon.svelte"

    export let name: string
    export let hint = ""
    export let title = ""
    /** file name in public/import-logos */
    export let logo = ""
    export let icon = ""
    export let active = false
    export let disabled = false
</script>

<button class="tile" class:active {disabled} data-title={title} aria-pressed={active} on:click>
    <span class="picture">
        {#if icon}
            <Icon id={icon} size={1.7} white />
        {:else}
            <img src="./import-logos/{logo}.webp" alt="" draggable={false} />
        {/if}
    </span>
    <span class="text">
        <span class="name">{name}</span>
        {#if hint}<span class="hint">{hint}</span>{/if}
    </span>
</button>

<style>
    .tile {
        display: flex;
        align-items: center;
        gap: 12px;

        min-width: 0;
        min-height: 58px;
        padding: 8px 12px;

        font-family: inherit;
        font-size: 0.85em;
        text-align: start;

        color: var(--text);
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: var(--radius);
        cursor: pointer;
    }
    .tile:hover:not(:disabled) {
        background-color: var(--primary-lighter);
    }
    .tile:focus-visible {
        outline: 2px solid var(--secondary);
    }
    .tile.active {
        border-color: var(--secondary);
        box-shadow: inset 0 0 0 1px var(--secondary);
    }
    .tile:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .picture {
        display: flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 34px;
    }
    .picture img {
        width: 34px;
        height: 34px;
        object-fit: contain;
    }

    .text {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
    }
    .name {
        line-height: 1.2;
    }
    .hint {
        font-size: 0.82em;
        opacity: 0.6;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
