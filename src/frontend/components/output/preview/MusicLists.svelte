<!-- NT Show: music playlists and files in the quick panel, one click plays a song. The "Choose music" window has the same lists in a larger size -->

<script lang="ts">
    import { AudioPlayer } from "../../../audio/audioPlayer"
    import { matchesSearch } from "../../../audio/musicControl"
    import { getFavouriteMusic, playMusicFile, playMusicPlaylist, readMusicFolders, toTracks, type Track } from "../../../audio/musicPlayer"
    import { activePlaylist, activePopup, audioFolders, audioPlaylists, dictionary, media, outLocked, playingAudio, special } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { changedFolder } from "../../../utils/watchedFolders"
    import { keysToID, sortByName } from "../../helpers/array"
    import Icon from "../../helpers/Icon.svelte"
    import { joinTime, secondsToTime } from "../../helpers/time"
    import FilterInput from "../../inputs/FilterInput.svelte"
    import { formatLength } from "../../show/playlistSummary"

    /** files are read only while the lists are on the screen */
    export let visible = true

    // a longer list makes the panel slow, the filter finds the rest
    const MAX_SHOWN = 100

    type Source = { id: string; name: string; icon: string }

    $: playlists = sortByName(keysToID($audioPlaylists)).map((a) => ({ id: "playlist_" + a.id, name: a.name || translateText("main.unnamed", $dictionary), icon: "playlist" })) as Source[]
    $: sources = [...playlists, { id: "recent", name: translateText("nt.music_recent", $dictionary), icon: "history" }, { id: "folders", name: translateText("nt.music_folders", $dictionary), icon: "folder" }, { id: "favourites", name: translateText("category.favourites", $dictionary), icon: "star" }] as Source[]

    let chosen = ""
    // follow a playlist that is started somewhere else
    $: if ($activePlaylist?.id) chosen = "playlist_" + $activePlaylist.id
    $: active = (sources.find((a) => a.id === chosen) || sources[0]).id
    $: playlistId = active.startsWith("playlist_") ? active.slice("playlist_".length) : ""

    // TRACKS

    let folderTracks: Track[] = []
    $: if (visible && active === "folders") loadFolders([$audioFolders, $changedFolder])
    async function loadFolders(_updater: any) {
        folderTracks = sortByName(toTracks(await readMusicFolders()))
    }

    $: tracks = getTracks(active, [$audioPlaylists, $special.ntRecentMusic, $media, folderTracks])
    function getTracks(id: string, _updater: any): Track[] {
        if (id === "folders") return folderTracks
        if (id === "recent") return toTracks($special.ntRecentMusic || [])
        if (id === "favourites") return sortByName(toTracks(getFavouriteMusic())) as Track[]
        return toTracks($audioPlaylists[playlistId]?.songs || [])
    }

    let filter = ""
    $: found = filter.trim() ? tracks.filter((a) => matchesSearch(a.name, filter.trim())) : tracks
    $: shown = found.slice(0, MAX_SHOWN)

    // LENGTH

    let lengths: { [path: string]: number } = {}
    let request = 0
    $: shownPaths = shown.map((a) => a.path).join("\n")
    $: if (visible) loadLengths(shownPaths)
    async function loadLengths(paths: string) {
        const current = ++request
        // one by one, so the disk is free for what is on the screen
        for (const path of paths.split("\n")) {
            if (!path || lengths[path] !== undefined) continue
            const length = await AudioPlayer.getDuration(path)
            lengths = { ...lengths, [path]: length }
            if (current !== request) return
        }
    }

    $: total = tracks.length > MAX_SHOWN ? 0 : tracks.reduce((sum, a) => sum + (lengths[a.path] || 0), 0)
    $: summary = [`${translateText("nt.items_count", $dictionary)}: ${tracks.length}`, formatLength(total, translateText("nt.hours_short", $dictionary), translateText("nt.minutes_short", $dictionary))].filter(Boolean).join(" · ")

    // PLAY

    function isPlaying(track: Track, _updater: any) {
        const key = playlistId ? AudioPlayer.getKey(track.path, track.index) : track.path
        return !!$playingAudio[key] && (!playlistId || $activePlaylist?.id === playlistId)
    }

    // the space key should change slide, not press the button again
    const blur = (e: MouseEvent) => (e.currentTarget as HTMLElement | null)?.blur()

    function play(e: MouseEvent, track: Track) {
        blur(e)
        if (playlistId) playMusicPlaylist(playlistId, track)
        else playMusicFile(track.path)
    }
</script>

<div class="sources">
    {#each sources as source (source.id)}
        <button
            class="source"
            class:active={active === source.id}
            on:click={(e) => {
                blur(e)
                chosen = source.id
                filter = ""
            }}
        >
            <Icon id={source.icon} class="glyph" size={1.2} white />
            <span class="name">{source.name}</span>
        </button>
    {/each}
</div>

<div class="summary">
    <span>{summary}</span>
    <button disabled={$outLocked} aria-label={translateText("popup.choose_music", $dictionary)} data-title={translateText("popup.choose_music", $dictionary)} on:click={() => activePopup.set("choose_music")}><Icon id="add" size={1.1} white /></button>
</div>

<div class="tracks">
    {#each shown as track (track.path + track.index)}
        {@const playing = isPlaying(track, [$playingAudio, $activePlaylist, playlistId])}
        <button class="track" class:playing disabled={$outLocked} data-title={track.path} on:click={(e) => play(e, track)}>
            <Icon id={playing ? "volume" : "music"} size={0.9} white />
            <span class="name">{track.name}</span>
            <span class="length">{lengths[track.path] ? joinTime(secondsToTime(Math.round(lengths[track.path]))) : ""}</span>
        </button>
    {:else}
        <p>{translateText(filter.trim() ? "nt.music_not_found_search" : "empty.general", $dictionary)}</p>
    {/each}
</div>

<FilterInput bind:value={filter} />

<style>
    button {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        padding: 0;

        font-family: inherit;
        font-size: 13px;
        color: inherit;
        text-align: start;
        background: none;
        border: none;
        border-radius: var(--radius);
        cursor: pointer;
    }
    button:disabled {
        opacity: 0.4;
        cursor: default;
    }
    button:not(:disabled):hover {
        background-color: var(--hover);
    }

    .sources,
    .tracks {
        display: flex;
        flex-direction: column;
        min-height: 0;
        overflow-y: auto;
    }
    .sources {
        flex-shrink: 0;
        max-height: 124px;
        padding-bottom: 4px;
    }
    .tracks {
        flex: 1 0 72px;
        height: 0;
        background-color: var(--primary-darker);
    }

    .source,
    .track {
        gap: 8px;
        width: 100%;
        min-height: 24px;
        padding: 0 14px;
    }
    .source.active {
        background-color: var(--row-selected);
        box-shadow: inset 0 0 0 1px var(--row-outline);
    }
    .source :global(.glyph) {
        padding: 0.18em;
        color: #ffffff;
        background-color: var(--accent-fill);
        border-radius: var(--radius);
    }
    .track.playing {
        color: var(--secondary);
    }

    .name {
        flex: 1;
        min-width: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .length {
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        color: var(--text-muted);
    }

    .summary {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
        height: 26px;
        padding: 0 10px 0 14px;

        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--text-muted);
        background-color: var(--primary-darkest);
    }
    .summary button {
        padding: 2px;
        color: var(--text);
    }

    p {
        padding: 6px 14px;
        font-size: 12px;
        color: var(--text-muted);
    }
</style>
