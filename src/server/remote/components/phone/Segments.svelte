<script lang="ts">
    export let options: { id: string; name: string }[]
    export let active: string
</script>

<div class="segments">
    {#each options as option}
        <button class:active={active === option.id} aria-pressed={active === option.id} on:click={() => (active = option.id)}>{option.name}</button>
    {/each}
</div>

<style>
    .segments {
        display: flex;
        gap: 2px;
        margin: 0 16px 12px;
        padding: 2px;
        border-radius: 10px;
        background-color: var(--phone-control);
    }

    button {
        flex: 1;
        min-width: 0;
        min-height: 36px;
        padding: 0 6px;
        border: none;
        border-radius: 8px;
        background: none;
        color: var(--phone-muted);
        font: inherit;
        font-size: 13px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    button.active {
        background-color: #3a3a42;
        color: var(--text);
        font-weight: 600;
    }
</style>
