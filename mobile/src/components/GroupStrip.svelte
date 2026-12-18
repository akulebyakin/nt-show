<script lang="ts">
    import { groupStrip } from "../lib/groups"
    import type { Show } from "../lib/types"

    export let show: Show | null | undefined
    $: strip = groupStrip(show)
</script>

<span aria-hidden="true" class="strip">
    {#each strip as part}
        <span style="flex:{part.size};background:{part.color}"></span>
    {:else}
        <span class="empty"></span>
    {/each}
</span>

<style>
    .strip {
        display: flex;
        gap: 2px;
        width: 100%;
    }
    .strip span {
        height: 4px;
        border-radius: 2px;
    }
    .strip .empty {
        flex: 1;
        background: var(--line);
    }
</style>
