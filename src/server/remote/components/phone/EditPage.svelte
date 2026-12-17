<script context="module" lang="ts">
    // unsaved text of each song, so nothing is lost when switching tabs
    const drafts: { [showId: string]: string } = {}
</script>

<script lang="ts">
    import Center from "../../../common/components/Center.svelte"
    import { translate } from "../../util/helpers"
    import { send } from "../../util/socket"
    import { _set, _update, active, activeShow, dictionary, isCleared, outShow, textCache } from "../../util/stores"
    import AddGroups from "../pages/AddGroups.svelte"
    import GroupsEdit from "../pages/GroupsEdit.svelte"
    import TextEdit from "../pages/TextEdit.svelte"
    import PhoneHeader from "./PhoneHeader.svelte"
    import Segments from "./Segments.svelte"

    let mode = "text"
    let addGroups = false
    $: if (mode !== "groups") addGroups = false

    $: options = [
        { id: "text", name: translate("nt.remote_text", $dictionary) },
        { id: "groups", name: translate("nt.remote_parts", $dictionary) }
    ]

    $: showId = $activeShow?.id || ""
    $: isLive = !!showId && $outShow?.id === showId && !$isCleared.slide

    $: saved = $textCache[showId]
    let value = ""
    let loadedId = ""
    let loadedText = ""
    $: load(showId, saved)
    function load(id: string, text: string | undefined) {
        // keep what is being typed when the text changes in the app
        if (id === loadedId && value !== loadedText) return

        loadedId = id
        loadedText = text ?? ""
        value = drafts[id] ?? loadedText
    }

    $: changed = typeof saved === "string" && loadedId === showId && value !== saved
    $: if (loadedId && loadedId === showId) {
        if (changed) drafts[showId] = value
        else delete drafts[showId]
    }

    function save() {
        send("API:set_plain_text", { id: showId, value })
        loadedText = value
        _update("textCache", showId, value)

        // the app might have formatted it
        const id = showId
        setTimeout(() => send("API:get_plain_text", { id }), 800)
    }

    function cancel() {
        delete drafts[showId]
        loadedText = saved
        value = saved
    }

    function openPlaylist() {
        _set("activeTab", "project")
    }
</script>

<PhoneHeader title={$activeShow?.name || translate("nt.remote_edit", $dictionary)} subtitle={$activeShow ? translate("nt.remote_edit", $dictionary) : ""}>
    {#if mode === "text" && !isLive && changed}
        <button class="cancel" on:click={cancel}>{translate("nt.remote_cancel", $dictionary)}</button>
        <button class="save" on:click={save}>{translate("nt.remote_save", $dictionary)}</button>
    {:else if mode === "groups" && !isLive && $activeShow}
        <button class="cancel" on:click={() => (addGroups = !addGroups)}>{translate(addGroups ? "nt.remote_previous" : "settings.add", $dictionary)}</button>
    {/if}
</PhoneHeader>

{#if !$activeShow || ($active.type || "show") !== "show"}
    <Center>
        <p class="hint">{translate("nt.remote_edit_select", $dictionary)}</p>
        <button class="save" on:click={openPlaylist}>{translate("nt.remote_playlist", $dictionary)}</button>
    </Center>
{:else if isLive}
    <Center>
        <p class="hint">{translate("nt.remote_edit_live", $dictionary)}</p>
    </Center>
{:else}
    <Segments {options} bind:active={mode} />

    <div class="content">
        {#if mode === "text"}
            {#key showId}
                <TextEdit bind:value />
            {/key}
        {:else if addGroups}
            <AddGroups show={$activeShow} on:added={() => (addGroups = false)} />
        {:else}
            <GroupsEdit show={$activeShow} />
        {/if}
    </div>
{/if}

<style>
    .content {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        padding: 0 16px 12px;
    }
    .content :global(textarea) {
        border-radius: 10px;
        /* smaller text makes iOS zoom in when focused */
        font-size: 16px;
        line-height: 1.5;
        user-select: text;
        -webkit-user-select: text;
    }

    /* parts of the song, shared with the tablet layout */
    .content :global(.groups) {
        padding: 0;
    }
    .content :global(.group) {
        min-height: 46px;
        margin-bottom: 6px;
        align-items: center;
        border: none;
        border-radius: 8px;
        background-color: var(--color);
        color: white;
        font-size: 15px;
        font-weight: 600;
    }
    .content :global(.group svg) {
        fill: white;
    }

    .hint {
        max-width: 280px;
        margin-bottom: 16px;
        color: var(--phone-muted);
        font-size: 14px;
        line-height: 1.5;
        text-align: center;
    }

    button {
        flex-shrink: 0;
        min-height: 40px;
        padding: 0 14px;
        border: none;
        border-radius: 10px;
        font: inherit;
        font-size: 14px;
        font-weight: 600;
    }
    .save {
        background-color: var(--secondary);
        color: var(--secondary-text);
    }
    .cancel {
        background-color: var(--phone-control);
        color: var(--text);
    }
</style>
