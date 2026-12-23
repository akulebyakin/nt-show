<!-- Everything on the computer that can go on the screen: pictures, videos and presentations, newest first, with a search.
     Used by the "Файлы" tab and by the "+" window. -->
<script lang="ts">
    import { onMount } from "svelte"
    import { haptic } from "../lib/native"
    import { activeProject, addMediaToService, addSongToService, clearLayer, cleared, files, loadFiles, loadMediaFolder, mediaCache, mediaFolder, mediaFolders, openPresentation, opening, outBackground, outShowId, playMediaNow, requestShow, requestThumbnail, send, showCache } from "../lib/remote"
    import { layoutRefs } from "../lib/groups"
    import { fileKind, mediaAction, type FileKind } from "../lib/settings"
    import SlideRender from "./SlideRender.svelte"
    import VideoBar from "./VideoBar.svelte"

    interface Tile {
        path: string
        name: string
        type: string
        folder?: string
        showId?: string
    }

    const KINDS: { id: FileKind; name: string }[] = [
        { id: "all", name: "Все" },
        { id: "image", name: "Фото" },
        { id: "video", name: "Видео" },
        { id: "presentation", name: "Презентации" },
        { id: "folders", name: "Папки" }
    ]
    const PAGE = 60

    let query = ""
    let limit = PAGE
    let old = false // an older NT Show on the computer knows only folders
    onMount(() => {
        loadFiles()
        send("GET_MEDIA_FOLDERS")
        const timer = setTimeout(() => (old = !$files), 4000)
        return () => clearTimeout(timer)
    })
    $: if ($files) old = false

    $: kind = old ? "folders" : $fileKind
    function choose(id: FileKind) {
        $fileKind = id
        limit = PAGE
    }

    const norm = (s: string) => (s || "").normalize("NFC").toLowerCase().replace(/ё/g, "е").trim()
    // every word must be in the name or in the name of the folder
    $: words = norm(query).split(/\s+/).filter(Boolean)
    $: found = find($files, kind, words)
    function find(list: typeof $files, type: FileKind, parts: string[]): Tile[] {
        if (type === "folders" && !parts.length) return []
        return (list || []).filter((f) => {
            if (type !== "all" && type !== "folders" && f.type !== type) return false
            const text = norm(`${f.name} ${f.folder}`)
            return parts.every((part) => text.includes(part))
        })
    }
    $: browsing = kind === "folders" && !words.length

    // --- folders ---
    let folderId = ""
    let folderPath = ""
    $: if (browsing && !folderId && $mediaFolders.length) openFolder($mediaFolders[0].id)
    function openFolder(id: string, path = "") {
        folderId = id
        folderPath = path
        limit = PAGE
        loadMediaFolder(id, path)
    }
    // the answer for a folder that was left already is not shown
    $: folder = $mediaFolder?.id === folderId && ($mediaFolder?.path || "") === folderPath ? $mediaFolder : null

    $: tiles = browsing ? ((folder?.files || []) as Tile[]) : found
    $: loading = browsing ? !!folderId && !folder : !$files

    // --- tap ---
    let added = new Set<string>()
    const title = (file: Tile) => file.name.replace(/\.[^.]+$/, "")
    function tap(file: Tile) {
        haptic()
        if (file.type === "presentation") {
            if ($mediaAction === "screen") return openPresentation(file.path, "screen")
            if (file.showId) addSongToService(file.showId)
            else openPresentation(file.path, "service")
        } else {
            // stays open: the next tap tries another background
            if ($mediaAction === "screen") return playMediaNow(file.path, file.type)
            addMediaToService(file.path, file.type, title(file))
        }
        added = new Set([...added, file.path])
    }

    // previews are made by the computer: ask only for what is in sight
    function preview(node: HTMLElement, file: Tile) {
        let current = file
        const load = () => {
            if (current.type === "presentation") {
                if (current.showId) requestShow(current.showId)
            } else if (current.type !== "audio") requestThumbnail(current.path)
        }
        let seen = false
        const observer = new IntersectionObserver((entries) => {
            if (!entries.some((e) => e.isIntersecting)) return
            seen = true
            observer.disconnect()
            load()
        })
        observer.observe(node)
        return {
            update: (next: Tile) => {
                current = next
                if (seen) load()
            },
            destroy: () => observer.disconnect()
        }
    }
    function more(node: HTMLElement) {
        const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && (limit += PAGE), { rootMargin: "300px" })
        observer.observe(node)
        return { destroy: () => observer.disconnect() }
    }
    const extension = (file: Tile) => (/\.([^.]+)$/.exec(file.name)?.[1] || "").toUpperCase()
</script>

<div class="files">
    {#if !old}
        <label class="search">
            <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            <input aria-label="Найти файл" placeholder="Найти файл" bind:value={query} on:input={() => (limit = PAGE)} autocomplete="off" />
            {#if query}<button class="wipe" aria-label="Очистить поиск" on:click={() => (query = "")}>×</button>{/if}
        </label>
        <div class="chips">
            {#each KINDS as item (item.id)}
                <button class:on={kind === item.id} aria-pressed={kind === item.id} on:click={() => choose(item.id)}>{item.name}</button>
            {/each}
        </div>
    {/if}
    <div class="action">
        <div class="segments">
            <button class:on={$mediaAction === "screen"} aria-pressed={$mediaAction === "screen"} on:click={() => ($mediaAction = "screen")}>На экран</button>
            <button class:on={$mediaAction === "service"} aria-pressed={$mediaAction === "service"} disabled={!$activeProject} on:click={() => ($mediaAction = "service")}>В служение</button>
        </div>
        <button class="off" disabled={!$outBackground || $cleared.background} on:click={() => (haptic(), clearLayer("background"))}>Убрать фон</button>
    </div>
    <VideoBar />
    {#if browsing && $mediaFolders.length > 1}
        <div class="chips folders">
            {#each $mediaFolders as item (item.id)}
                <button class:on={folderId === item.id} on:click={() => openFolder(item.id)}>{item.name}</button>
            {/each}
        </div>
    {/if}
    <div class="media">
        {#if browsing && folder}
            {#if folder.parent !== null}
                <button class="tile folder" aria-label="Назад" on:click={() => openFolder(folderId, folder?.parent || "")}>‹ Назад</button>
            {/if}
            {#each folder.folders as sub (sub.path)}
                <button class="tile folder" on:click={() => openFolder(folderId, sub.path)}><span>{sub.name}</span></button>
            {/each}
        {/if}
        {#each tiles.slice(0, limit) as file (file.path)}
            {@const slides = file.type === "presentation"}
            {@const show = file.showId ? $showCache[file.showId] : null}
            {@const live = slides ? !!file.showId && file.showId === $outShowId && !$cleared.slide : $outBackground === file.path && !$cleared.background}
            {@const wait = $opening?.path === file.path && !$opening.failed}
            <button class="tile" class:done={$mediaAction === "service" && added.has(file.path)} class:live class:slides use:preview={file} disabled={wait} on:click={() => tap(file)}>
                {#if slides && show}
                    {@const first = layoutRefs(show).find((r) => !r.disabled)}
                    {#if first}<SlideRender {show} slideId={first.id} background={first.background || ""} />{/if}
                {:else if slides}
                    <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="1.5" /><path d="M12 16v4M8 20h8" /></svg>
                {:else if $mediaCache[file.path]}
                    <img src={$mediaCache[file.path]} alt="" />
                {/if}
                {#if live}<span class="badge">ЭФИР</span>{/if}
                {#if slides}<span class="kind">{extension(file)}</span>{/if}
                {#if file.type === "video"}
                    <svg class="play" aria-label="Видео" width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="rgba(0,0,0,0.55)" /><path d="M9.5 7.5l7 4.5-7 4.5z" fill="#fff" /></svg>
                {/if}
                {#if wait}<span class="wait"><i></i></span>{/if}
                <span class="label">{title(file)}</span>
            </button>
        {/each}
        {#if tiles.length > limit}
            {#key limit}<span class="sentinel" use:more></span>{/key}
        {/if}
        {#if old && !$mediaFolders.length}
            <p class="none">Компьютер не ответил. Возможно, на нём старая версия NT Show.</p>
        {:else if loading}
            <p class="none">{browsing || $files ? "Загрузка…" : "Собираю список файлов…"}</p>
        {:else if browsing && !$mediaFolders.length}
            <p class="none">На компьютере нет папок с медиа. Добавьте папку в NT Show: раздел «Медиа», кнопка «+».</p>
        {:else if !tiles.length && !(browsing && folder?.folders.length)}
            <p class="none">
                {#if words.length}Ничего не нашлось{:else if browsing}Пусто{:else if kind === "presentation"}Нет презентаций. Положите PDF или PowerPoint (.pptx) в папку медиа или в «Загрузки» на компьютере.{:else}Нет файлов. Добавьте папку в NT Show: раздел «Медиа», кнопка «+».{/if}
            </p>
        {/if}
    </div>
    {#if old && $mediaFolders.length}<p class="note">Поиск и презентации появятся, когда на компьютере обновится NT Show.</p>{/if}
</div>

<style>
    .files {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
    }
    .search {
        display: flex;
        align-items: center;
        gap: 10px;
        height: 46px;
        padding: 0 16px;
        border-radius: 23px;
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
    .wipe {
        width: 44px;
        height: 44px;
        margin-right: -14px;
        border: none;
        background: none;
        color: var(--muted);
        font-size: 24px;
    }
    .chips {
        display: flex;
        gap: 6px;
        flex-shrink: 0;
        overflow-x: auto;
        margin: 0 -16px;
        padding: 0 16px;
    }
    .chips::-webkit-scrollbar {
        display: none;
    }
    .chips button {
        height: 38px;
        padding: 0 11px;
        border-radius: 19px;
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
    .chips.folders button {
        height: 32px;
        font-size: 13px;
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
        padding: 0 8px;
        border: none;
        border-radius: 11px;
        background: transparent;
        color: var(--text);
        font-size: clamp(12px, 3.6vw, 14px);
        font-weight: 600;
        white-space: nowrap;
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
    .off:disabled,
    .segments button:disabled {
        opacity: 0.4;
    }
    .media {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
        align-content: start;
        gap: 8px;
        margin: 0 -16px;
        padding: 3px 16px var(--files-bottom, calc(var(--sab) + 20px));
        -webkit-overflow-scrolling: touch;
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
    .tile.slides {
        color: var(--muted);
        background: var(--field);
    }
    .tile.slides > svg {
        margin-bottom: 14px;
    }
    .tile.done {
        box-shadow: 0 0 0 2px var(--accent);
    }
    .tile.live {
        box-shadow: 0 0 0 2.5px var(--live);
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
        color: #fff;
        font-size: 11px;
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
        overflow-wrap: anywhere;
    }
    .badge,
    .kind {
        position: absolute;
        top: 5px;
        z-index: 1;
        padding: 2px 6px;
        border-radius: 5px;
        font-size: 10px;
        font-weight: 800;
        color: #fff;
    }
    .badge {
        left: 5px;
        background: var(--live);
    }
    .kind {
        right: 5px;
        background: rgba(0, 0, 0, 0.6);
    }
    .play {
        position: absolute;
        top: 4px;
        right: 4px;
    }
    .wait {
        position: absolute;
        inset: 0;
        z-index: 2;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.6);
    }
    .wait i {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        border: 3px solid rgba(255, 255, 255, 0.3);
        border-top-color: #fff;
        animation: spin 0.9s linear infinite;
    }
    @keyframes spin {
        to {
            transform: rotate(360deg);
        }
    }
    .sentinel {
        height: 1px;
    }
    .none {
        grid-column: 1 / -1;
        margin: 8px 0;
        color: var(--muted);
        font-size: 15px;
        line-height: 1.4;
    }
    .note {
        margin: 0;
        padding-bottom: var(--files-bottom, calc(var(--sab) + 12px));
        color: var(--muted);
        font-size: 13px;
    }
    /* split screen */
    @media (max-height: 560px) {
        .files {
            gap: 8px;
        }
        .search {
            height: 38px;
        }
        .segments button,
        .off {
            min-height: 34px;
        }
        .chips button {
            height: 32px;
        }
    }
</style>
