<script lang="ts">
    import { translate } from "../../util/helpers"
    import { activeTab, dictionary, scriptures } from "../../util/stores"
    import Project from "../pages/Project.svelte"
    import Scripture from "../pages/Scripture.svelte"
    import Shows from "../pages/Shows.svelte"
    import Segments from "./Segments.svelte"

    export let page: string

    $: options = [{ id: "project", name: translate("nt.remote_playlist", $dictionary) }, { id: "shows", name: translate("nt.remote_songs", $dictionary) }, ...(Object.keys($scriptures).length ? [{ id: "scripture", name: translate("nt.remote_bible", $dictionary) }] : [])]

    let active = page
    $: active = page
    $: if (active !== page) activeTab.set(active)
</script>

<div class="segments"><Segments {options} bind:active /></div>

<div class="content">
    {#if page === "project"}
        <Project />
    {:else if page === "shows"}
        <Shows />
    {:else}
        <Scripture />
    {/if}
</div>

<style>
    .segments {
        padding-top: 14px;
    }

    .content {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        overflow: hidden;
    }

    /* the lists are shared with the tablet layout */
    .content :global(.header) {
        height: 48px;
        background-color: transparent;
        border-bottom: none;
    }
    .content :global(.project-sections),
    .content :global(.fullTree) {
        padding: 0 16px;
        margin: 4px 0 10px;
    }
    .content :global(.section-card),
    .content :global(.rootFolder) {
        max-width: none;
        border: 1px solid var(--phone-line);
        border-radius: 10px;
        background-color: var(--phone-bar);
    }
    .content :global(.section-title),
    .content :global(.rootFolder .title) {
        padding: 8px 14px;
        background-color: transparent;
        border-bottom-color: var(--phone-line);
        font-size: 11px;
        color: var(--phone-muted);
    }
    .content :global(#showSearch) {
        min-height: 44px;
        margin: 0 16px 8px;
        padding: 0 14px;
        border: 1px solid var(--phone-line);
        border-radius: 10px;
        background-color: var(--phone-bar);
        font-size: 16px;
    }
</style>
