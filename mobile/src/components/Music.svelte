<!-- Music of the computer: playlists, all songs with a search, and the controls of what is playing. -->
<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import { haptic } from "../lib/native"
    import { controlMusic, loadMusic, loadMusicState, music, musicState, type Track } from "../lib/remote"

    const PAGE = 100

    let old = false // an older NT Show on the computer never answers
    onMount(() => {
        loadMusic()
        loadMusicState()
        const interval = setInterval(loadMusicState, 1000)
        const timer = setTimeout(() => (old = !$musicState), 4000)
        return () => {
            clearInterval(interval)
            clearTimeout(timer)
        }
    })
    $: if ($musicState) old = false

    $: playing = $musicState?.playing || null
    $: locked = !!$musicState?.locked

    // --- lists ---
    let query = ""
    let chosen = "" // "all", "recent" or the id of a playlist
    let limit = PAGE
    $: if ($music && !chosen) chosen = playing?.playlistId || $music.playlists[0]?.id || "all"
    $: playlist = $music?.playlists.find((p) => p.id === chosen) || null

    const norm = (s: string) => (s || "").normalize("NFC").toLowerCase().replace(/ё/g, "е").trim()
    $: words = norm(query).split(/\s+/).filter(Boolean)
    $: byPath = new Map(($music?.songs || []).map((song) => [song.path, song]))
    $: recent = ($music?.recent || []).map((path) => byPath.get(path)).filter((song): song is Track => !!song)
    // a search looks through everything there is
    $: songs = words.length ? ($music?.songs || []).filter((song) => words.every((word) => norm(song.name).includes(word))) : playlist ? playlist.songs : chosen === "recent" ? recent : $music?.songs || []
    $: inPlaylist = !words.length && !!playlist

    function choose(id: string) {
        chosen = id
        query = ""
        limit = PAGE
    }

    // --- controls ---
    // what was tapped waits for the computer: a long file starts a moment later
    let starting = ""
    let startTimer: any = null
    onDestroy(() => clearTimeout(startTimer))
    function start(id: string, control: Parameters<typeof controlMusic>[0]) {
        haptic()
        starting = id
        clearTimeout(startTimer)
        startTimer = setTimeout(() => (starting = ""), 2500)
        controlMusic(control)
    }
    $: if (playing && starting && isOn(songs[Number(starting.split(":")[0])], Number(starting.split(":")[0]), playing)) starting = ""

    function isOn(song: Track | undefined, index: number, now: typeof playing) {
        if (!song || !now || now.path !== song.path) return false
        return inPlaylist ? now.playlistId === playlist?.id && now.index === index : true
    }
    function tap(song: Track, index: number) {
        const id = `${index}:${song.path}`
        if (inPlaylist && playlist) start(id, { action: "play_playlist", id: playlist.id, index })
        else start(id, { action: "play_file", path: song.path })
    }

    function press(control: Parameters<typeof controlMusic>[0], change: Parameters<typeof controlMusic>[1] = {}) {
        haptic()
        controlMusic(control, change)
    }
    function jump(seconds: number) {
        if (!playing) return
        const time = Math.min(playing.duration, Math.max(0, playing.time + seconds))
        press({ action: "seek", value: time }, { time })
    }
    function speed(step: 1 | -1 | 0) {
        if (!playing) return
        const steps = Math.round(playing.speed * 20 * 100) / 100
        const value = step ? Math.min(1.5, Math.max(0.5, (step > 0 ? Math.floor(steps) + 1 : Math.ceil(steps) - 1) / 20)) : 1
        press({ action: "speed", value }, { speed: value })
    }

    let dragged: number | null = null
    function seek() {
        if (dragged === null) return
        controlMusic({ action: "seek", value: dragged }, { time: dragged })
        dragged = null
    }
    function volume(e: { currentTarget: HTMLInputElement }) {
        const value = Number(e.currentTarget.value)
        controlMusic({ action: "volume", value }, { volume: value })
    }

    $: time = dragged ?? playing?.time ?? 0
    const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
    const percent = (n: number) => `${Math.round(n * 100)}%`
</script>

<div class="music">
    {#if playing}
        <section class="player" aria-label="Сейчас играет">
            <div class="title">
                <span class="name">{playing.name}</span>
                {#if playing.playlist}<span class="from">{playing.playlist}</span>{/if}
            </div>
            <input type="range" aria-label="Перемотка" min="0" max={playing.duration || 1} step="0.1" value={time} disabled={locked || !playing.duration} on:input={(e) => (dragged = Number(e.currentTarget.value))} on:change={seek} />
            <div class="times"><span>{clock(time)}</span><span>{playing.duration ? clock(playing.duration) : ""}</span></div>

            <div class="buttons">
                <button class="loop" class:on={playing.loop} aria-label="Повторять эту песню" aria-pressed={playing.loop} disabled={locked} on:click={() => press({ action: "loop" }, { loop: !playing?.loop })}>
                    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l3 3-3 3M4 12V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 12v3a3 3 0 0 1-3 3H4" /></svg>
                </button>
                {#if playing.playlistId}
                    <button aria-label="Предыдущая песня" disabled={locked} on:click={() => press({ action: "previous" })}>
                        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h2.4v14H6zM19 5v14L9.5 12z" /></svg>
                    </button>
                {/if}
                <button class="jump" aria-label="Назад 10 секунд" disabled={locked || !playing.duration} on:click={() => jump(-10)}>−10</button>
                <button class="play" aria-label={playing.paused ? "Играть" : "Пауза"} disabled={locked} on:click={() => press({ action: playing?.paused ? "play" : "pause" }, { paused: !playing?.paused })}>
                    <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><path d={playing.paused ? "M8 5l11 7-11 7z" : "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"} /></svg>
                </button>
                <button class="jump" aria-label="Вперёд 10 секунд" disabled={locked || !playing.duration} on:click={() => jump(10)}>+10</button>
                {#if playing.playlistId}
                    <button aria-label="Следующая песня" disabled={locked} on:click={() => press({ action: "next" })}>
                        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M15.6 5H18v14h-2.4zM5 5l9.5 7L5 19z" /></svg>
                    </button>
                {/if}
                <button aria-label="Остановить" disabled={locked} on:click={() => press({ action: "stop" })}>
                    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="1.5" /></svg>
                </button>
            </div>

            <div class="line">
                <span class="label">Скорость</span>
                <button class="step" aria-label="Медленнее" disabled={locked || playing.speed <= 0.5} on:click={() => speed(-1)}>−</button>
                <button class="value" class:changed={playing.speed !== 1} aria-label="Скорость {percent(playing.speed)}, вернуть обычную" disabled={locked} on:click={() => speed(0)}>{percent(playing.speed)}</button>
                <button class="step" aria-label="Быстрее" disabled={locked || playing.speed >= 1.5} on:click={() => speed(1)}>+</button>
            </div>
            <div class="line">
                <span class="label">Громкость</span>
                <input class="volume" type="range" aria-label="Громкость" min="0" max="1" step="0.01" value={playing.volume} disabled={locked} on:input={volume} />
                <span class="percent">{percent(playing.volume)}</span>
            </div>
        </section>
    {/if}
    {#if locked}<p class="none">Вывод закреплён на компьютере. Снимите замок, чтобы управлять музыкой.</p>{/if}

    {#if $music}
        <label class="search">
            <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            <input aria-label="Найти музыку" placeholder="Найти музыку" bind:value={query} on:input={() => (limit = PAGE)} autocomplete="off" />
            {#if query}<button class="wipe" aria-label="Очистить поиск" on:click={() => (query = "")}>×</button>{/if}
        </label>
        {#if !words.length}
            <div class="chips">
                {#each $music.playlists as item (item.id)}
                    <button class:on={chosen === item.id} aria-pressed={chosen === item.id} on:click={() => choose(item.id)}>{item.name}</button>
                {/each}
                <button class:on={chosen === "all"} aria-pressed={chosen === "all"} on:click={() => choose("all")}>Вся музыка</button>
                {#if recent.length}<button class:on={chosen === "recent"} aria-pressed={chosen === "recent"} on:click={() => choose("recent")}>Недавние</button>{/if}
            </div>
        {/if}
    {/if}

    <div class="list">
        {#if inPlaylist && playlist?.songs.length}
            <button class="song whole" disabled={locked} on:click={() => start("", { action: "play_playlist", id: playlist?.id })}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z" /></svg>
                <span>Включить плейлист</span>
            </button>
        {/if}
        {#each songs.slice(0, limit) as song, i (inPlaylist ? i : song.path)}
            <button class="song" class:on={isOn(song, i, playing)} class:starting={starting === `${i}:${song.path}`} disabled={locked} on:click={() => tap(song, i)}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l10-2v11" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="15" r="2.5" /></svg>
                <span>{song.name}</span>
            </button>
        {/each}
        {#if songs.length > limit}
            <button class="song more" on:click={() => (limit += PAGE)}><span>Показать ещё</span></button>
        {/if}

        {#if old}
            <p class="none">Обновите NT Show на компьютере, чтобы управлять музыкой с телефона.</p>
        {:else if !$music}
            <p class="none">Собираю список музыки…</p>
        {:else if !songs.length}
            <p class="none">
                {#if words.length}Ничего не нашлось{:else if playlist}В плейлисте пока нет песен{:else}Музыки нет. Добавьте папку в NT Show на компьютере: раздел «Аудио» внизу.{/if}
            </p>
        {/if}
    </div>
</div>

<style>
    .music {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
    }
    button {
        border: none;
        background: none;
        color: var(--text);
    }
    button:disabled {
        opacity: 0.4;
    }

    .player {
        flex-shrink: 0;
        padding: 12px 14px 6px;
        border-radius: 18px;
        background: var(--surface);
        box-shadow: 0 0 0 1px var(--line);
    }
    .title {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
    }
    .name,
    .from {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .name {
        font-size: 17px;
        font-weight: 700;
    }
    .from {
        max-width: 45%;
        flex-shrink: 0;
        font-size: 13px;
        color: var(--muted);
    }
    input[type="range"] {
        display: block;
        width: 100%;
        height: 32px;
        margin: 0;
        accent-color: var(--accent);
    }
    .times {
        display: flex;
        justify-content: space-between;
        margin-top: -4px;
        font-size: 12px;
        font-weight: 600;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
    }
    .buttons {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin: 2px -6px 4px;
    }
    .buttons button {
        flex: 0 1 46px;
        min-width: 0;
        height: 48px;
        padding: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 14px;
    }
    .buttons .jump {
        font-size: 15px;
        font-weight: 700;
    }
    .buttons .play {
        flex: 0 0 56px;
        height: 56px;
        border-radius: 50%;
        background: var(--accent);
        color: var(--bg);
    }
    .buttons .loop {
        color: var(--muted);
    }
    .buttons .loop.on {
        color: var(--accent);
    }

    .line {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 46px;
    }
    .label {
        width: 82px;
        flex-shrink: 0;
        font-size: 14px;
        color: var(--muted);
    }
    .step {
        flex: 1;
        height: 40px;
        border-radius: 12px;
        background: #2c2c30;
        font-size: 22px;
        font-weight: 600;
        line-height: 1;
    }
    .value {
        width: 68px;
        height: 40px;
        padding: 0;
        font-size: 16px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }
    .value.changed {
        color: var(--accent);
    }
    .line .volume {
        flex: 1;
        width: 0;
        min-width: 0;
    }
    .percent {
        width: 44px;
        font-size: 14px;
        font-weight: 600;
        text-align: right;
        font-variant-numeric: tabular-nums;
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
        padding: 0 13px;
        border-radius: 19px;
        background: var(--field);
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

    .list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding-bottom: var(--files-bottom, calc(var(--sab) + 20px));
        -webkit-overflow-scrolling: touch;
    }
    .song {
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        min-height: 50px;
        padding: 6px 0;
        font-size: 16px;
        font-weight: 500;
        text-align: left;
    }
    .song + .song {
        border-top: 1px solid var(--line);
    }
    .song svg {
        flex-shrink: 0;
        color: var(--muted);
    }
    .song span {
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .song.on,
    .song.on svg,
    .song.whole,
    .song.whole svg {
        color: var(--accent);
        font-weight: 700;
    }
    .song.starting {
        opacity: 0.6;
    }
    .song.more {
        justify-content: center;
        color: var(--muted);
    }
    .none {
        margin: 8px 0;
        color: var(--muted);
        font-size: 15px;
        line-height: 1.4;
    }
    /* split screen: the player and the list scroll together */
    @media (max-height: 640px) {
        .music {
            overflow-y: auto;
            margin: 0 -16px;
            padding: 1px 16px 0;
        }
        .list {
            flex: none;
            overflow: visible;
        }
    }
</style>
