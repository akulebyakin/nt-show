<!-- NT Show: all music in one window: playlists, folders, recent files and any file on this computer -->

<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import { uid } from "uid"
    import { Main } from "../../../../types/IPC/Main"
    import { ToMain } from "../../../../types/IPC/ToMain"
    import { AudioPlayer } from "../../../audio/audioPlayer"
    import { AudioPlaylist } from "../../../audio/audioPlaylist"
    import { addRecent, matchesSearch } from "../../../audio/musicControl"
    import { destroyMain, receiveToMain, requestMain, sendMain } from "../../../IPC/main"
    import { activePlaylist, activePopup, audioFolders, audioPlaylists, media, outLocked, playingAudio, special } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { audioExtensions } from "../../../values/extensions"
    import { getMusicName, startMusic } from "../../actions/music"
    import { keysToID, sortByName } from "../../helpers/array"
    import { getExtension, getMediaType } from "../../helpers/media"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    type Source = { id: string; name: string; icon: string }
    type Track = { path: string; name: string; index: number }

    // folders inside the added folders are read too, but not without end
    const FOLDER_DEPTH = 3
    // a very long list makes the window slow, the search finds the rest
    const MAX_SHOWN = 300

    let search = ""
    let searchInput: HTMLInputElement | undefined
    onMount(() => searchInput?.focus())

    // SOURCES

    $: playlists = sortByName(keysToID($audioPlaylists)).map((a) => ({ id: "playlist_" + a.id, name: a.name || translateText("main.unnamed"), icon: "playlist" })) as Source[]
    $: files = [
        { id: "recent", name: translateText("nt.music_recent"), icon: "history" },
        { id: "folders", name: translateText("nt.music_folders"), icon: "folder" },
        { id: "favourites", name: translateText("category.favourites"), icon: "star" }
    ] as Source[]

    let active = $activePlaylist?.id && $audioPlaylists[$activePlaylist.id] ? "playlist_" + $activePlaylist.id : $special.ntRecentMusic?.length ? "recent" : Object.keys($audioPlaylists).length ? "playlist_" + sortByName(keysToID($audioPlaylists))[0].id : "folders"

    $: playlistId = active.startsWith("playlist_") ? active.slice("playlist_".length) : ""

    // TRACKS

    const toTracks = (paths: string[]): Track[] => paths.map((path, index) => ({ path, name: getMusicName(path), index }))

    let folderTracks: Track[] = []
    let loading = true
    onMount(async () => {
        const paths = Object.values($audioFolders)
            .map((a) => a.path || "")
            .filter(Boolean)
        const content = paths.length ? await requestMain(Main.READ_FOLDER, { path: paths, depth: FOLDER_DEPTH }) : {}
        folderTracks = sortByName(
            toTracks(
                Object.values(content || {})
                    .filter((a) => !a.isFolder && getMediaType(getExtension(a.name)) === "audio")
                    .map((a) => a.path)
            )
        )
        loading = false
    })

    $: recentTracks = toTracks($special.ntRecentMusic || [])
    $: favouriteTracks = sortByName(toTracks(Object.keys($media).filter((path) => $media[path]?.favourite && $media[path]?.audio))) as Track[]
    $: tracks = playlistId ? toTracks($audioPlaylists[playlistId]?.songs || []) : active === "recent" ? recentTracks : active === "favourites" ? favouriteTracks : folderTracks
    $: found = search.trim() ? tracks.filter((a) => matchesSearch(a.name, search.trim())) : tracks

    // ACTIVATE

    function isPlaying(track: Track, _updater: any) {
        const key = playlistId ? AudioPlayer.getKey(track.path, track.index) : track.path
        return !!$playingAudio[key] && (!playlistId || $activePlaylist?.id === playlistId)
    }

    function close() {
        activePopup.set(null)
    }

    function playFile(path: string) {
        if ($outLocked) return
        special.update((a) => ({ ...a, ntRecentMusic: addRecent(a.ntRecentMusic, path) }))
        startMusic(path)
        close()
    }

    function playPlaylist(track?: Track) {
        if ($outLocked) return

        const playingKey = AudioPlaylist.getPlayingKey()
        const isOn = $activePlaylist?.id === playlistId && $playingAudio[playingKey]
        // already on: only continue if it was paused
        if (isOn && (!track || isPlaying(track, null))) AudioPlayer.play(playingKey)
        else AudioPlaylist.start(playlistId, track?.path, track?.index, { pauseIfPlaying: true })
        close()
    }

    function choose(track: Track) {
        if (playlistId) playPlaylist(track)
        else playFile(track.path)
    }

    function keydown(e: KeyboardEvent) {
        if (e.key === "Enter" && search.trim() && found[0]) choose(found[0])
    }

    // FILE ON THIS COMPUTER

    const PICK_ID = uid()
    const listenerId = receiveToMain(ToMain.OPEN_FILE2, (data) => {
        if (data.id !== PICK_ID || !data.files?.length) return
        playFile(data.files[0])
    })
    onDestroy(() => destroyMain(listenerId))

    function chooseFile() {
        sendMain(Main.OPEN_FILE, { channel: "MEDIA", id: PICK_ID, filter: { name: "Audio", extensions: audioExtensions }, multiple: false })
    }
</script>

<div class="window">
    <div class="sources">
        <MaterialButton variant="contained" icon="folder" disabled={$outLocked} on:click={chooseFile}><T id="nt.music_from_computer" /></MaterialButton>

        <div class="list">
            {#each files as source (source.id)}
                <button class="source" class:active={active === source.id} on:click={() => (active = source.id)}>
                    <Icon id={source.icon} size={0.9} white={active !== source.id} />
                    <span>{source.name}</span>
                </button>
            {/each}

            <p class="title"><T id="audio.playlists" /></p>
            {#each playlists as source (source.id)}
                <button class="source" class:active={active === source.id} on:click={() => (active = source.id)}>
                    <Icon id={source.icon} size={0.9} white={active !== source.id} />
                    <span>{source.name}</span>
                </button>
            {:else}
                <p class="hint"><T id="nt.music_no_playlists" /></p>
            {/each}
        </div>
    </div>

    <div class="tracks">
        <div class="top">
            <input class="edit" type="text" bind:this={searchInput} bind:value={search} placeholder={translateText("nt.music_search")} on:keydown={keydown} />
            {#if playlistId && tracks.length}
                <MaterialButton variant="outlined" icon="play" disabled={$outLocked} on:click={() => playPlaylist()}><T id="nt.music_play_playlist" /></MaterialButton>
            {/if}
        </div>

        <div class="list">
            {#each found.slice(0, MAX_SHOWN) as track (track.path + track.index)}
                <button class="track" class:active={isPlaying(track, [$playingAudio, $activePlaylist, playlistId])} disabled={$outLocked} data-title={track.path} on:click={() => choose(track)}>
                    <Icon id={isPlaying(track, [$playingAudio, $activePlaylist, playlistId]) ? "volume" : "music"} size={0.9} white />
                    <span>{track.name}</span>
                </button>
            {:else}
                <p class="hint">
                    {#if active === "folders" && loading}
                        <T id="nt.music_loading" />
                    {:else if search.trim()}
                        <T id="nt.music_not_found_search" />
                    {:else if active === "folders"}
                        <T id="nt.music_no_folders" />
                    {:else}
                        <T id="empty.general" />
                    {/if}
                </p>
            {/each}
            {#if found.length > MAX_SHOWN}
                <p class="hint"><T id="nt.music_more" /></p>
            {/if}
        </div>
    </div>
</div>

<style>
    .window {
        display: flex;
        gap: 16px;
        width: min(860px, 80vw);
        height: min(520px, 65vh);
        font-size: 14px;
    }

    .sources {
        display: flex;
        flex-direction: column;
        gap: 10px;
        width: 240px;
        flex-shrink: 0;
    }
    .tracks {
        display: flex;
        flex-direction: column;
        gap: 10px;
        flex: 1;
        min-width: 0;
    }

    .top {
        display: flex;
        gap: 10px;
    }
    input {
        flex: 1;
        min-width: 0;
        min-height: 40px;
        padding: 0 12px;
        font: inherit;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--border);
        border-radius: 6px;
    }
    input:focus {
        outline: 1px solid var(--secondary);
    }

    .list {
        display: flex;
        flex-direction: column;
        gap: 2px;
        flex: 1;
        min-height: 0;
        overflow-y: auto;
    }

    button {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        min-height: 36px;
        padding: 0 10px;
        flex-shrink: 0;

        font: inherit;
        color: inherit;
        text-align: start;
        background: none;
        border: none;
        border-radius: 6px;
        cursor: pointer;
    }
    button:disabled {
        opacity: 0.4;
        cursor: default;
    }
    button:not(:disabled):hover {
        background-color: var(--hover);
    }
    button.active {
        background-color: var(--focus);
    }
    button span {
        min-width: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .title {
        margin: 12px 10px 4px;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--text-muted);
    }
    .hint {
        padding: 8px 10px;
        white-space: normal;
        color: var(--text-muted);
    }
</style>
