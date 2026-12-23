<!-- NT Show: choose music and control it (seek, speed, volume) without opening the bin -->

<script lang="ts">
    import { onDestroy } from "svelte"
    import { clearAudio } from "../../../audio/audioFading"
    import { AudioPlayer } from "../../../audio/audioPlayer"
    import { AudioPlaylist } from "../../../audio/audioPlaylist"
    import { clampSpeed, clampTime, MAX_SPEED, MIN_SPEED, stepSpeed } from "../../../audio/musicControl"
    import { activePlaylist, activePopup, audioPlaylists, media, outLocked } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { getMusicName } from "../../actions/music"
    import Icon from "../../helpers/Icon.svelte"
    import { joinTime, secondsToTime } from "../../helpers/time"
    import { updateStore } from "../../helpers/update"
    import Slider from "../../inputs/Slider.svelte"
    import PanelSection from "../../main/PanelSection.svelte"

    /** key in playingAudio, empty when no music is on */
    export let key = ""
    export let playing: any = null

    $: path = key ? AudioPlayer.getPath(key) : ""
    $: name = playing?.name || getMusicName(path)
    $: paused = playing?.paused !== false
    $: playlist = key && $activePlaylist?.activeKey === key ? $audioPlaylists[$activePlaylist.id] : null
    $: options = $media[path] || {}

    // TIME

    let currentTime = 0
    let duration = 0
    let seeking: number | null = null

    $: if (key) updateTime()
    function updateTime() {
        const audio = key ? AudioPlayer.getAudio(key) : null
        currentTime = audio?.currentTime || 0
        // streams have no end
        duration = audio && isFinite(audio.duration) ? audio.duration : 0
    }
    const interval = setInterval(updateTime, 200)
    onDestroy(() => clearInterval(interval))

    $: shownTime = seeking ?? currentTime

    function seek(time: number) {
        AudioPlayer.setTime(key, clampTime(time, AudioPlayer.getStartTime(path), AudioPlayer.getEndTime(path, duration)))
        updateTime()
    }

    function seekEnd(e: any) {
        seek(Number(e.target.value))
        seeking = null
        release(e)
    }

    // the arrow keys and space should change slide, not move the slider or press the button again
    function release(e: any) {
        e.currentTarget?.blur?.()
        e.target?.blur?.()
    }

    const inputValue = (e: any) => Number(e.target.value)

    // CONTROLS

    function togglePlay() {
        if (paused) AudioPlayer.play(key)
        else AudioPlayer.pause(key)
    }

    // SPEED & VOLUME

    $: speed = options.tempo ?? 1
    function setSpeed(value: number) {
        value = clampSpeed(value)
        updateStore("media", { keys: [path, "tempo"], value })
        AudioPlayer.setTempo(key, value)
    }

    // the volume of a playlist stays the same for all of its songs
    $: volume = (playlist ? playlist.volume : options.volume) ?? 1
    function setVolume(value: number) {
        value = Math.min(1, Math.max(0, Number(value.toFixed(2))))
        if (playlist) {
            AudioPlaylist.update($activePlaylist.id, "volume", value)
            return
        }
        updateStore("media", { keys: [path, "volume"], value })
        AudioPlayer.updateVolume(key)
    }

    function toggleLoop() {
        updateStore("media", { keys: [path, "loop"], value: !options.loop })
    }

    const time = (seconds: number) => joinTime(secondsToTime(Math.floor(seconds)))
    const percent = (value: number) => `${Math.round(value * 100)}%`
</script>

<PanelSection id="music" title="nt.music" collapsible>
    <svelte:fragment slot="actions">
        {#if key}
            <button class="choose" disabled={$outLocked} on:click={() => activePopup.set("choose_music")}>
                <Icon id="playlist" size={0.9} white />
                {translateText("popup.choose_music")}
            </button>
        {/if}
    </svelte:fragment>

    {#if key}
        <div class="player">
            <div class="row">
                <Icon id="music" size={0.9} white />
                <p class="name" data-title={path}>{name}</p>
                {#if playlist}<span class="playlist">{playlist.name}</span>{/if}
            </div>

            <div class="row">
                <span class="time">{time(shownTime)}</span>
                <Slider value={shownTime} max={duration || 1} step={0.1} disabled={$outLocked || !duration} on:input={(e) => (seeking = inputValue(e))} on:change={seekEnd} />
                <span class="time end">{duration ? time(duration) : ""}</span>
            </div>

            <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
            <div class="row buttons" on:click={release}>
                {#if playlist}
                    <button disabled={$outLocked} data-title={translateText("media.previous")} on:click={() => AudioPlaylist.previous()}><Icon id="previousFull" size={1.2} white /></button>
                {/if}
                <button disabled={$outLocked || !duration} data-title={translateText("media.back10")} on:click={() => seek(currentTime - 10)}><Icon id="back_10" size={1.2} white /></button>
                <button class="play" disabled={$outLocked} data-title={translateText(paused ? "media.play" : "media.pause")} on:click={togglePlay}><Icon id={paused ? "play" : "pause"} size={1.5} white /></button>
                <button disabled={$outLocked || !duration} data-title={translateText("media.forward10")} on:click={() => seek(currentTime + 10)}><Icon id="forward_10" size={1.2} white /></button>
                {#if playlist}
                    <button disabled={$outLocked} data-title={translateText("media.next")} on:click={() => AudioPlaylist.next()}><Icon id="nextFull" size={1.2} white /></button>
                {/if}
                <button class:active={options.loop} aria-pressed={!!options.loop} data-title={translateText("nt.music_repeat")} on:click={toggleLoop}><Icon id="loop" size={1.1} white={!options.loop} /></button>
                <button disabled={$outLocked} data-title={translateText("media.stop")} on:click={() => clearAudio(key, { clearPlaylist: true, commonClear: true })}><Icon id="stop" size={1.2} white /></button>
            </div>

            <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
            <div class="row" on:click={release}>
                <span class="label">{translateText("media.speed")}</span>
                <button class="step" disabled={speed <= MIN_SPEED} data-title={translateText("nt.music_slower")} on:click={() => setSpeed(stepSpeed(speed, -1))}><Icon id="remove" size={0.9} white /></button>
                <Slider value={speed} min={MIN_SPEED} max={MAX_SPEED} step={0.01} on:input={(e) => setSpeed(inputValue(e))} on:change={release} />
                <button class="step" disabled={speed >= MAX_SPEED} data-title={translateText("nt.music_faster")} on:click={() => setSpeed(stepSpeed(speed, 1))}><Icon id="add" size={0.9} white /></button>
                <button class="value" class:changed={speed !== 1} data-title={translateText("nt.music_speed_reset")} on:click={() => setSpeed(1)}>{percent(speed)}</button>
            </div>

            <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
            <div class="row" on:click={release}>
                <span class="label">{translateText("media.volume")}</span>
                <button class="step" disabled={volume <= 0} data-title={translateText("nt.music_quieter")} on:click={() => setVolume(volume - 0.05)}><Icon id="remove" size={0.9} white /></button>
                <Slider value={volume} min={0} max={1} step={0.01} on:input={(e) => setVolume(inputValue(e))} on:change={release} />
                <button class="step" disabled={volume >= 1} data-title={translateText("nt.music_louder")} on:click={() => setVolume(volume + 0.05)}><Icon id="add" size={0.9} white /></button>
                <span class="value">{percent(volume)}</span>
            </div>
        </div>
    {:else}
        <button class="empty" disabled={$outLocked} on:click={() => activePopup.set("choose_music")}>
            <Icon id="music" size={0.9} white />
            {translateText("popup.choose_music")}
        </button>
    {/if}
</PanelSection>

<style>
    button {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;

        font-family: inherit;
        color: inherit;
        background: none;
        border: none;
        border-radius: 4px;
        cursor: pointer;
    }
    button:disabled {
        opacity: 0.4;
        cursor: default;
    }
    button:not(:disabled):hover {
        background-color: var(--hover);
    }

    .choose {
        gap: 6px;
        padding: 2px 6px;
        font-size: 12px;
    }

    .player {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px;
        background-color: var(--control);
        border-radius: 6px;
        font-size: 13px;
    }

    .row {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
    }
    /* the sliders shrink, the text around them does not */
    .row :global(input) {
        flex: 1;
        width: 0;
        min-width: 0;
    }

    .name {
        flex: 1;
        min-width: 0;
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .playlist {
        max-width: 40%;
        color: var(--text-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .time {
        min-width: 38px;
        font-variant-numeric: tabular-nums;
        color: var(--text-muted);
    }
    .time.end {
        text-align: end;
    }

    .buttons {
        justify-content: space-between;
    }
    .buttons button {
        flex: 1;
        height: 32px;
    }
    .buttons .play {
        background-color: var(--focus);
    }
    .buttons .active {
        background-color: var(--focus);
    }

    .label {
        width: 74px;
        color: var(--text-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .step {
        width: 26px;
        height: 26px;
        flex-shrink: 0;
        background-color: var(--focus);
    }
    .value {
        width: 42px;
        height: 26px;
        flex-shrink: 0;
        justify-content: flex-end;
        text-align: end;
        line-height: 26px;
        font-size: 13px;
        font-variant-numeric: tabular-nums;
    }
    .value.changed {
        color: var(--secondary);
        font-weight: 600;
    }

    .empty {
        gap: 8px;
        padding: 10px;
        font-size: 12px;
        color: var(--text-muted);
        border: 1px dashed var(--border);
        border-radius: 6px;
    }
</style>
