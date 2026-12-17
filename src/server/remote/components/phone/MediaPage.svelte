<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import type { ProjectShowRef } from "../../../../types/Projects"
    import Center from "../../../common/components/Center.svelte"
    import Icon from "../../../common/components/Icon.svelte"
    import { getFileName, removeExtension } from "../../../common/util/media"
    import { translate } from "../../util/helpers"
    import { send } from "../../util/socket"
    import { active, activeProject, dictionary, mediaCache, mediaFolder, mediaFolders, outData } from "../../util/stores"
    import ShowContent from "../pages/ShowContent.svelte"
    import TabletDrawerAudio from "../tablet/layout/drawer/pages/TabletDrawerAudio.svelte"
    import TabletDrawerOverlays from "../tablet/layout/drawer/pages/TabletDrawerOverlays.svelte"
    import PhoneHeader from "./PhoneHeader.svelte"
    import Segments from "./Segments.svelte"

    const PAGE_SIZE = 60
    const MEDIA_TYPES = ["image", "video", "player", "audio"]

    let mode = "media"
    $: options = [
        { id: "media", name: translate("nt.remote_media", $dictionary) },
        { id: "overlays", name: translate("nt.bin_overlays", $dictionary) },
        { id: "audio", name: translate("nt.remote_sound", $dictionary) }
    ]

    onMount(() => send("GET_MEDIA_FOLDERS"))

    type Item = { id: string; name: string; type: string; thumbnail?: string }

    let folderId = ""
    let folderPath = ""
    let limit = PAGE_SIZE

    function openFolder(id: string, path = "") {
        folderId = id
        folderPath = path
        limit = PAGE_SIZE
        if (id) send("GET_MEDIA_FOLDER", { id, path })
    }

    // the answer for a folder that was left already is not shown
    $: folder = $mediaFolder?.id === folderId && $mediaFolder?.path === folderPath ? $mediaFolder : null

    let items: Item[]
    $: items = folderId ? (folder?.files || []).map((a) => ({ id: a.path, name: a.name, type: a.type })) : ($activeProject?.shows || []).filter((a) => MEDIA_TYPES.includes(a.type || "")).map((a) => ({ id: a.id || "", name: a.name || "", type: a.type || "" }))

    // only load the thumbnails that are on the screen
    function thumbnail(node: HTMLElement, item: Item) {
        const observer = new IntersectionObserver((entries) => {
            if (!entries.some((a) => a.isIntersecting)) return
            observer.disconnect()
            if (!$mediaCache[item.id] && item.type !== "audio") send("API:get_thumbnail", { path: item.id, small: true })
        })
        observer.observe(node)
        return { destroy: () => observer.disconnect() }
    }

    function getName(item: Item) {
        return removeExtension(item.name || getFileName(item.id)) || item.id
    }

    $: liveId = $outData?.background?.path || $outData?.background?.id || ""

    // PREVIEW

    // the opened song should still be opened after looking at a file
    let previous: ProjectShowRef | null = null
    let opened: Item | null = null

    function open(item: Item) {
        previous = $active
        opened = item
        active.set({ id: item.id, name: item.name, type: item.type as any })
    }
    function close() {
        if (previous) active.set(previous)
        previous = null
        opened = null
    }
    onDestroy(close)

    $: parentPath = folder?.parent
</script>

{#if opened}
    <PhoneHeader title={getName(opened)} subtitle={translate("nt.remote_media", $dictionary)}>
        <button class="back" on:click={close}>{translate("nt.remote_previous", $dictionary)}</button>
    </PhoneHeader>

    <div class="file"><ShowContent /></div>
{:else}
    <PhoneHeader title={translate("nt.remote_media", $dictionary)} />
    <Segments {options} bind:active={mode} />

    {#if mode === "overlays"}
        <div class="overlays"><TabletDrawerOverlays /></div>
    {:else if mode === "audio"}
        <TabletDrawerAudio />
    {:else}
        <div class="folders">
            <button class:active={!folderId} on:click={() => openFolder("")}>{translate("nt.remote_in_playlist", $dictionary)}</button>
            {#each $mediaFolders as a (a.id)}
                <button class:active={folderId === a.id} on:click={() => openFolder(a.id)}>{a.name}</button>
            {/each}
        </div>

        <div class="scroll">
            {#if folderId && !folder}
                <Center faded>{translate("remote.loading", $dictionary)}</Center>
            {:else}
                {#if typeof parentPath === "string" || folder?.folders.length}
                    <div class="subfolders">
                        {#if typeof parentPath === "string"}
                            <button on:click={() => openFolder(folderId, parentPath || "")}>‹ {translate("nt.remote_previous", $dictionary)}</button>
                        {/if}
                        {#each folder?.folders || [] as a (a.path)}
                            <button on:click={() => openFolder(folderId, a.path)}><Icon id="folder" size={1} right />{a.name}</button>
                        {/each}
                    </div>
                {/if}

                {#if items.length}
                    <div class="grid">
                        {#each items.slice(0, limit) as item, i (item.id + i)}
                            <button class="item" class:live={item.id === liveId} use:thumbnail={item} on:click={() => open(item)}>
                                <span class="image">
                                    {#if $mediaCache[item.id]}
                                        <img src={$mediaCache[item.id]} alt="" draggable="false" />
                                    {:else}
                                        <Icon id={item.type === "audio" ? "music" : item.type} size={1.6} />
                                    {/if}
                                </span>
                                <span class="name">{getName(item)}</span>
                            </button>
                        {/each}
                    </div>
                    {#if items.length > limit}
                        <button class="more" on:click={() => (limit += PAGE_SIZE)}>{translate("nt.remote_more", $dictionary)} ({items.length - limit})</button>
                    {/if}
                {:else if !folder?.folders.length}
                    <Center faded>{translate(folderId ? "nt.remote_folder_empty" : "nt.remote_playlist_no_media", $dictionary)}</Center>
                {/if}
            {/if}
        </div>
    {/if}
{/if}

<style>
    button {
        border: none;
        background-color: var(--phone-control);
        color: var(--text);
        font: inherit;
        font-size: 13px;
    }

    .back {
        min-height: 40px;
        padding: 0 14px;
        border-radius: 10px;
        font-weight: 600;
    }
    .file {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
    }

    .folders {
        display: flex;
        flex-shrink: 0;
        gap: 6px;
        padding: 0 16px 12px;
        overflow-x: auto;
        scrollbar-width: none;
    }
    .folders button {
        flex-shrink: 0;
        min-height: 34px;
        padding: 0 14px;
        border-radius: 20px;
        color: var(--phone-muted);
    }
    .folders button.active {
        background-color: #22345c;
        color: #8fb4ff;
        font-weight: 600;
    }

    .scroll {
        flex: 1;
        min-height: 0;
        padding: 2px 16px 12px;
        overflow: hidden auto;
    }

    .subfolders {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin-bottom: 12px;
    }
    .subfolders button {
        display: flex;
        align-items: center;
        min-height: 44px;
        padding: 0 12px;
        border-radius: 8px;
        font-size: 14px;
        text-align: start;
    }

    .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 8px;
    }
    .item {
        display: flex;
        flex-direction: column;
        min-width: 0;
        border-radius: 8px;
        overflow: hidden;
    }
    .item.live {
        outline: 2px solid var(--phone-live);
        outline-offset: 0;
    }
    .image {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        aspect-ratio: 16 / 9;
        background-color: black;
    }
    .image img {
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .name {
        width: 100%;
        padding: 6px 8px;
        font-size: 12px;
        text-align: start;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .more {
        width: 100%;
        min-height: 44px;
        margin-top: 10px;
        border-radius: 10px;
    }

    .overlays {
        flex: 1;
        min-height: 0;
    }
    .overlays :global(.column),
    .overlays :global(.scroll-container) {
        background-color: var(--phone-bg);
    }
    .overlays :global(.grid) {
        padding: 2px 16px 12px;
    }
    .overlays :global(.overlay-card) {
        width: calc(50% - 4px);
    }
</style>
