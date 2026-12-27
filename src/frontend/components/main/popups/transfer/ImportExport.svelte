<script lang="ts">
    // One window for files: the "import" and "export" popups are its two tabs.
    import { activePopup, popupData } from "../../../../stores"
    import Icon from "../../../helpers/Icon.svelte"
    import T from "../../../helpers/T.svelte"
    import Export from "../export/Export.svelte"
    import Import from "../Import.svelte"

    const tabs: ("import" | "export")[] = ["import", "export"]
    let tab: "import" | "export" = $activePopup === "export" ? "export" : "import"

    // "project": opened from a playlist, so the files go there
    const fromPlaylist = $popupData.mode === "project"
    const projectId: string = $popupData.projectId || ""
    popupData.set({})
</script>

<div class="tabs" role="tablist">
    {#each tabs as id}
        <button role="tab" id="transfer_{id}" aria-selected={tab === id} class:active={tab === id} on:click={() => (tab = id)}>
            <Icon {id} size={1.1} white />
            <T id="popup.{id}" />
        </button>
    {/each}
</div>

<div class="content">
    {#if tab === "import"}
        <Import {fromPlaylist} />
    {:else}
        <Export {projectId} />
    {/if}
</div>

<style>
    .tabs {
        display: flex;
        gap: 3px;
        padding: 3px;
        margin-bottom: 16px;

        background-color: var(--primary-darkest);
        border-radius: var(--radius);
    }
    .tabs button {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 8px;

        font-family: inherit;
        font-size: 0.9em;
        color: var(--text);
        background-color: transparent;
        border: none;
        border-radius: var(--radius);
        opacity: 0.7;
        cursor: pointer;
    }
    .tabs button:hover {
        opacity: 1;
    }
    .tabs button.active {
        opacity: 1;
        font-weight: 600;
        background-color: var(--primary-lighter);
    }

    .content {
        display: flex;
        flex-direction: column;
        width: 780px;
        max-width: 100%;
    }
</style>
