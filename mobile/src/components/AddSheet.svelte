<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { fade, fly } from "svelte/transition"
    import { haptic } from "../lib/native"
    import { activeProject, addMediaToService, addSongToService, clearLayer, cleared, loadMediaFolder, mediaCache, mediaFolder, mediaFolders, outBackground, playMediaNow, requestShow, send, showCache, shows } from "../lib/remote"
    import { mediaAction } from "../lib/settings"
    import GroupStrip from "./GroupStrip.svelte"

    const dispatch = createEventDispatcher<{ close: void }>()

    export let kind: "song" | "media" | "scripture" = "song"
    let query = ""
    let reference = ""
    let added = new Set<string>()

    const norm = (s: string) =>
        (s || "")
            .toLowerCase()
            .replace(/ё/g, "е")
            .replace(/[^\p{L}\p{N} ]/gu, "")
            .trim()

    $: inService = new Set(($activeProject?.shows || []).map((s) => s.id))
    $: all = Object.values($shows).filter((s) => !s.private)
    // "часто поём": the songs used most recently first
    $: list = (query.trim() ? all.filter((s) => norm(s.name).includes(norm(query))) : [...all].sort((a, b) => (b.timestamps?.used || 0) - (a.timestamps?.used || 0))).slice(0, 40)
    $: list.slice(0, 14).forEach((s) => requestShow(s.id))

    function add(id: string) {
        haptic()
        addSongToService(id)
        added = new Set([...added, id])
    }

    let folderId = ""
    $: if (kind === "media" && !$mediaFolders.length) send("GET_MEDIA_FOLDERS")
    $: if (kind === "media" && !folderId && $mediaFolders.length) openFolder($mediaFolders[0].id)
    function openFolder(id: string, path = "") {
        folderId = id
        mediaFolder.set(null)
        loadMediaFolder(id, path)
    }
    function addMedia(file: { path: string; name: string; type: string }) {
        haptic()
        // stays open: the next tap tries another background
        if ($mediaAction === "screen") return playMediaNow(file.path, file.type)
        addMediaToService(file.path, file.type, file.name.replace(/\.[^.]+$/, ""))
        added = new Set([...added, file.path])
    }

    function showScripture() {
        if (!reference.trim()) return
        haptic()
        send("API:start_scripture", { reference: reference.trim() })
        dispatch("close")
    }
</script>

<div class="dim" transition:fade={{ duration: 180 }} on:click={() => dispatch("close")} aria-hidden="true"></div>
<section aria-label="Добавить" transition:fly={{ y: 700, duration: 260, opacity: 1 }}>
    <span class="handle"></span>
    <div class="head">
        <h2>Добавить</h2>
        <button class="close" aria-label="Закрыть" on:click={() => dispatch("close")}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ededee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
    </div>
    <div class="chips">
        <button class:on={kind === "song"} on:click={() => (kind = "song")}>Песня</button>
        <button class:on={kind === "media"} on:click={() => (kind = "media")}>Фото, видео</button>
        <button class:on={kind === "scripture"} on:click={() => (kind = "scripture")}>Писание</button>
    </div>

    {#if kind === "song"}
        <label class="search">
            <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            <input aria-label="Найти песню" placeholder="Найти песню" bind:value={query} autocomplete="off" />
        </label>
        <ul class="list">
            {#each list as song (song.id)}
                {@const done = added.has(song.id) || inService.has(song.id)}
                <li>
                    <span class="info">
                        <span class="top">
                            <span class="name">{song.name}</span>
                            <span class="meta">{$showCache[song.id]?.meta?.key || ""}</span>
                        </span>
                        <GroupStrip show={$showCache[song.id]} />
                    </span>
                    <button class="plus" class:done aria-label="Добавить «{song.name}»" on:click={() => add(song.id)}>
                        {#if done}
                            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ededee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10" /></svg>
                        {:else}
                            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ededee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14" /></svg>
                        {/if}
                    </button>
                </li>
            {:else}
                <li class="none">Ничего не нашлось</li>
            {/each}
        </ul>
    {:else if kind === "media"}
        <div class="action">
            <div class="segments">
                <button class:on={$mediaAction === "screen"} aria-pressed={$mediaAction === "screen"} on:click={() => ($mediaAction = "screen")}>На экран</button>
                <button class:on={$mediaAction === "service"} aria-pressed={$mediaAction === "service"} on:click={() => ($mediaAction = "service")}>В служение</button>
            </div>
            <button class="off" disabled={!$outBackground || $cleared.background} on:click={() => (haptic(), clearLayer("background"))}>Убрать фон</button>
        </div>
        {#if $mediaFolders.length > 1}
            <div class="chips folders">
                {#each $mediaFolders as folder (folder.id)}
                    <button class:on={folderId === folder.id} on:click={() => openFolder(folder.id)}>{folder.name}</button>
                {/each}
            </div>
        {/if}
        <div class="media">
            {#if $mediaFolder?.parent}
                <button class="tile folder" on:click={() => openFolder(folderId, $mediaFolder?.parent || "")}>‹</button>
            {/if}
            {#each $mediaFolder?.folders || [] as sub (sub.path)}
                <button class="tile folder" on:click={() => openFolder(folderId, sub.path)}><span>{sub.name}</span></button>
            {/each}
            {#each $mediaFolder?.files || [] as file (file.path)}
                {@const live = $outBackground === file.path && !$cleared.background}
                <button class="tile" class:done={$mediaAction === "service" && added.has(file.path)} class:live on:click={() => addMedia(file)}>
                    {#if $mediaCache[file.path]}<img src={$mediaCache[file.path]} alt="" />{/if}
                    {#if live}<span class="badge">ЭФИР</span>{/if}
                    <span class="label">{file.name.replace(/\.[^.]+$/, "")}</span>
                </button>
            {:else}
                {#if !$mediaFolder?.folders?.length}<p class="none">{$mediaFolders.length ? "Пусто" : "На Mac нет папок с медиа"}</p>{/if}
            {/each}
        </div>
    {:else}
        <form class="search" on:submit|preventDefault={showScripture}>
            <input aria-label="Место Писания" placeholder="Иоанна 3:16" bind:value={reference} autocomplete="off" />
            <button class="go" type="submit">Показать</button>
        </form>
    {/if}
</section>

<style>
    .dim {
        position: absolute;
        inset: 0;
        background: rgba(0, 0, 0, 0.5);
        z-index: 10;
    }
    section {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        top: calc(var(--sat) + 73px);
        z-index: 11;
        border-radius: 28px 28px 0 0;
        background: var(--sheet);
        box-shadow: 0 0 0 1px #2a2a2d;
        padding: 10px 16px 0;
        display: flex;
        flex-direction: column;
        gap: 14px;
    }
    .handle {
        align-self: center;
        width: 40px;
        height: 5px;
        border-radius: 3px;
        background: #3a3a3e;
        flex-shrink: 0;
    }
    .head {
        display: flex;
        justify-content: space-between;
        align-items: center;
    }
    h2 {
        margin: 0;
        font-size: 24px;
        font-weight: 800;
        letter-spacing: -0.5px;
    }
    .close {
        width: 44px;
        height: 44px;
        border-radius: 50%;
        border: none;
        background: var(--field);
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .chips {
        display: flex;
        gap: 8px;
        flex-shrink: 0;
        overflow-x: auto;
    }
    .chips::-webkit-scrollbar {
        display: none;
    }
    .chips button {
        height: 40px;
        padding: 0 16px;
        border-radius: 20px;
        border: none;
        background: var(--field);
        color: var(--text);
        font-size: 14px;
        font-weight: 500;
        white-space: nowrap;
        flex-shrink: 0;
    }
    .chips button.on {
        background: #f2f2f3;
        color: var(--bg);
        font-weight: 700;
    }
    .folders button {
        height: 32px;
        font-size: 13px;
    }
    .search {
        display: flex;
        align-items: center;
        gap: 10px;
        height: 48px;
        padding: 0 16px;
        border-radius: 24px;
        background: var(--field);
        color: var(--muted);
        flex-shrink: 0;
    }
    .search input {
        flex: 1;
        min-width: 0;
        border: none;
        outline: none;
        background: transparent;
        color: var(--text);
        font: inherit;
        font-size: 16px;
    }
    .go {
        height: 36px;
        margin-right: -10px;
        padding: 0 14px;
        border: none;
        border-radius: 18px;
        background: var(--accent);
        color: #fff;
        font-size: 14px;
        font-weight: 700;
    }
    .list {
        list-style: none;
        margin: 0;
        padding: 0 0 calc(var(--sab) + 20px);
        overflow-y: auto;
        flex: 1;
    }
    .list li {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 9px 0;
    }
    .info {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 7px;
    }
    .top {
        display: flex;
        justify-content: space-between;
        gap: 8px;
    }
    .name {
        font-size: 17px;
        font-weight: 600;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .meta {
        font-size: 14px;
        font-weight: 600;
        color: var(--muted);
    }
    .plus {
        width: 44px;
        height: 44px;
        border-radius: 50%;
        border: none;
        background: var(--field);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
    }
    .plus.done {
        background: transparent;
        box-shadow: inset 0 0 0 1px #3a3a3e;
    }
    .none {
        color: var(--muted);
        font-size: 15px;
    }
    .media {
        flex: 1;
        overflow-y: auto;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        align-content: start;
        gap: 8px;
        margin: 0 -16px;
        padding: 3px 16px calc(var(--sab) + 20px);
    }
    .tile {
        position: relative;
        aspect-ratio: 16 / 10;
        border: none;
        border-radius: 8px;
        overflow: hidden;
        background: #151515;
        box-shadow: 0 0 0 1px var(--line);
        color: var(--text);
        padding: 0;
    }
    .tile.done {
        box-shadow: 0 0 0 2px var(--accent);
    }
    .tile.live {
        box-shadow: 0 0 0 2.5px var(--live);
    }
    .badge {
        position: absolute;
        top: 5px;
        left: 5px;
        z-index: 1;
        padding: 2px 6px;
        border-radius: 5px;
        background: var(--live);
        font-size: 10px;
        font-weight: 800;
        color: #fff;
    }
    .action {
        display: flex;
        gap: 8px;
        flex-shrink: 0;
    }
    .segments {
        flex: 1;
        display: flex;
        padding: 3px;
        border-radius: 14px;
        background: var(--field);
    }
    .segments button,
    .off {
        min-height: 42px;
        padding: 0 10px;
        border: none;
        border-radius: 11px;
        background: transparent;
        color: var(--text);
        font-size: 14px;
        font-weight: 600;
    }
    .segments button {
        flex: 1;
    }
    .segments button.on {
        background: var(--accent);
        color: var(--bg);
        font-weight: 700;
    }
    .off {
        border-radius: 14px;
        background: var(--field);
    }
    .off:disabled {
        opacity: 0.4;
    }
    .tile img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .tile .label {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        padding: 3px 6px;
        background: rgba(0, 0, 0, 0.6);
        font-size: 10px;
        font-weight: 600;
        text-align: left;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .tile.folder {
        background: var(--field);
        font-size: 13px;
        font-weight: 600;
        padding: 6px;
    }
    @media (max-height: 560px) {
        section {
            top: calc(var(--sat) + 8px);
            gap: 10px;
        }
    }
</style>
