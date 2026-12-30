<!-- NT Show: the file with a slider, frame by frame, and where it starts and ends. Nothing here changes the screens. -->

<script lang="ts">
    import { createEventDispatcher, onDestroy, onMount } from "svelte"
    import type { MediaStyle } from "../../../../types/Main"
    import type { MediaMarker } from "../../../../types/Show"
    import { AudioAnalyser } from "../../../audio/audioAnalyser"
    import { createWaveform } from "../../../audio/audioWaveform"
    import { outputs, special, styles } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import { cropImageToBase64, encodeFilePath, getMedia, getMediaStyle } from "../../helpers/media"
    import { getCurrentStyle, getFirstActiveOutput, getResolution } from "../../helpers/output"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import BlurFill from "../BlurFill.svelte"
    import type { InspectorFile } from "./inspectorData"
    import { formatTime, getFrameLength } from "./inspectorTime"
    import { getPlacementCss, getRotation, hasCropping } from "./playback"

    export let file: InspectorFile
    export let settings: MediaStyle
    export let markers: MediaMarker[] = []
    export let time = 0
    export let duration = 0
    export let fps = 0
    export let size = { width: 0, height: 0 }
    export let element: HTMLVideoElement | HTMLAudioElement | null = null

    const dispatch = createEventDispatcher()
    const isAudio = file.type === "audio"
    const isImage = file.type === "image"

    // the file might have been moved
    let src = ""
    let failed = false
    onMount(async () => {
        time = 0
        duration = 0
        fps = 0
        size = { width: 0, height: 0 }
        const located = file.type === "audio" ? null : await getMedia(file.path)
        src = encodeFilePath(located?.path || file.path)
    })

    let image: HTMLImageElement | null = null
    $: style = getMediaStyle(settings, getCurrentStyle($styles, getFirstActiveOutput($outputs)?.style))
    $: resolution = getResolution(null, { $outputs, $styles })
    $: css = `${getPlacementCss(style, !isImage)}filter: ${style.filter || "none"};`

    let croppedImage = ""
    $: if (isImage && hasCropping(style)) cropImageToBase64(file.path, style.cropping).then((a) => (croppedImage = a))

    // PLAY

    // a video starts without sound, because the computer might be connected to the speakers of the hall
    let muted = !isAudio
    let paused = true

    $: start = Math.min(settings.fromTime || 0, duration)
    $: end = settings.toTime ? Math.min(settings.toTime, duration) : duration
    $: speed = Number(isAudio ? settings.tempo : settings.speed) || 1
    $: if (element && src) element.playbackRate = Math.min(16, Math.max(0.1, speed))
    $: if (element) element.volume = Math.min(1, Math.max(0, settings.volume ?? 1))
    $: if (element && $special.ntInspectorOutput !== undefined) setOutput($special.ntInspectorOutput)
    function setOutput(id: string) {
        ;(element as any)?.setSinkId?.(id).catch(() => {})
    }

    function loaded() {
        if (!element) return
        duration = Number.isFinite(element.duration) ? element.duration : 0
        if (element instanceof HTMLVideoElement) size = { width: element.videoWidth, height: element.videoHeight }
        element.currentTime = settings.fromTime || 0
        measureFps()
    }

    function togglePlay() {
        if (!element) return
        if (!element.paused) return element.pause()
        if (time >= end - 0.05 || time < start) element.currentTime = start
        AudioAnalyser.resumeContext()
        element.play().catch(() => {})
    }

    function checkEnd() {
        if (!element || element.paused) return
        if (end && element.currentTime >= end) {
            element.pause()
            element.currentTime = end
        }
    }

    const seek = (newTime: number) => element && (element.currentTime = Math.min(duration, Math.max(0, newTime)))
    function step(frames: number) {
        element?.pause()
        seek(time + frames * getFrameLength(fps))
    }

    // the clock of the element updates only four times a second
    let request = 0
    function tick() {
        if (element) {
            if (!isDragging) time = element.currentTime
            checkEnd()
        }
        request = requestAnimationFrame(tick)
    }
    onMount(tick)

    // while it plays, the browser tells the time of each frame
    const frameTimes: number[] = []
    function measureFps() {
        if (!(element instanceof HTMLVideoElement)) return
        const video = element
        video.requestVideoFrameCallback(function next(_now, data) {
            if (video !== element || fps) return
            if (!video.paused) frameTimes.push(data.mediaTime)
            if (frameTimes.length > 24) {
                // a slow computer skips frames, so the shortest step is the real one
                const steps = frameTimes.slice(1).map((a, i) => a - frameTimes[i])
                fps = Math.round(100 / Math.min(...steps.filter((a) => a > 0.001))) / 100
            }
            video.requestVideoFrameCallback(next)
        })
    }

    onDestroy(() => {
        cancelAnimationFrame(request)
        if (!element) return
        element.pause()
        element.removeAttribute("src")
        element.load()
        element = null
    })

    // BAR

    let bar: HTMLElement | undefined
    let isDragging = false
    function drag(e: PointerEvent) {
        if (!bar || !duration || !isDragging) return
        const box = bar.getBoundingClientRect()
        time = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * duration
        seek(time)
    }
    function startDrag(e: PointerEvent) {
        isDragging = true
        bar?.setPointerCapture(e.pointerId)
        drag(e)
    }

    const percent = (value: number, total: number) => (total ? Math.min(100, Math.max(0, (value / total) * 100)) : 0)

    let waveform: HTMLElement | undefined
    $: if (waveform && isAudio && src) createWaveform(waveform, file.path)

    const JUMPS = [90, 60, 30, 10]
</script>

<div class="screen" class:audio={isAudio} style={isAudio ? "" : `aspect-ratio: ${resolution.width} / ${resolution.height};${getRotation(style) % 180 ? "container-type: size;" : ""}`}>
    {#if failed}
        <p class="failed"><T id="error.media" /></p>
    {:else if isImage}
        {#if style.fit === "blur"}<BlurFill source={image} mediaStyle={style} />{/if}
        {#if src}<img bind:this={image} src={hasCropping(style) ? croppedImage || src : src} style={css} alt="" draggable="false" on:load={() => image && !hasCropping(style) && (size = { width: image.naturalWidth, height: image.naturalHeight })} on:error={() => (failed = true)} />{/if}
    {:else if isAudio}
        <div class="waveform" bind:this={waveform} />
        <div class="trim" style="left: 0;width: {percent(start, duration)}%;" />
        <div class="trim" style="right: 0;width: {100 - percent(end, duration)}%;" />
        <div class="playhead" style="left: {percent(time, duration)}%;" />
        {#if src}<audio bind:this={element} {src} {muted} preload="auto" on:loadedmetadata={loaded} on:play={() => (paused = false)} on:pause={() => (paused = true)} on:error={() => src && (failed = true)} />{/if}
    {:else}
        {#if style.fit === "blur" && element instanceof HTMLVideoElement}<BlurFill source={element} mediaStyle={style} />{/if}
        {#if src}<video bind:this={element} {src} {muted} preload="auto" style={css} on:loadedmetadata={loaded} on:play={() => (paused = false)} on:pause={() => (paused = true)} on:error={() => src && (failed = true)}><track kind="captions" /></video>{/if}
    {/if}
</div>

{#if !isImage}
    <div class="times">
        <span>{formatTime(time)}</span>
        <span class="muted">−{formatTime(Math.max(0, end - time))}</span>
    </div>

    <div class="bar" role="none" bind:this={bar} on:pointerdown={startDrag} on:pointermove={drag} on:pointerup={() => (isDragging = false)} on:pointercancel={() => (isDragging = false)}>
        <div class="track" />
        <div class="range" style="left: {percent(start, duration)}%;right: {100 - percent(end, duration)}%;" />
        {#each markers as marker}
            <button class="marker" style="left: {percent(marker.time, duration)}%;background-color: {marker.color || 'var(--text)'};" data-title={marker.name} aria-label={marker.name} on:pointerdown|stopPropagation on:click={() => seek(marker.time)} />
        {/each}
        <div class="handle" style="left: {percent(time, duration)}%;" />
    </div>

    <div class="buttons">
        <MaterialButton title="inspector.back_15" on:click={() => seek(time - 15)}>−15</MaterialButton>
        {#if !isAudio}<MaterialButton icon="previous" title="inspector.frame_back" on:click={() => step(-1)} white />{/if}
        <MaterialButton icon={paused ? "play" : "pause"} iconSize={1.4} title={paused ? "media.play" : "media.pause"} on:click={togglePlay} />
        {#if !isAudio}<MaterialButton icon="next" title="inspector.frame_forward" on:click={() => step(1)} white />{/if}
        <MaterialButton title="inspector.forward_15" on:click={() => seek(time + 15)}>+15</MaterialButton>
        <MaterialButton title={muted ? "actions.unmute" : "actions.mute"} on:click={() => (muted = !muted)}>
            <Icon id={muted ? "muted" : "volume"} white={muted} />
        </MaterialButton>

        <span class="jumps" data-title={translateText("inspector.before_end_tip")}>
            <span class="muted"><T id="inspector.before_end" /></span>
            {#each JUMPS as seconds}
                <MaterialButton small disabled={end - start <= seconds} on:click={() => seek(end - seconds)}>{seconds}</MaterialButton>
            {/each}
        </span>
    </div>

    <div class="points">
        {#each [{ key: "fromTime", label: "inspector.in", value: start, isSet: !!settings.fromTime, canSet: time < end - 0.05 }, { key: "toTime", label: "inspector.out", value: end, isSet: !!settings.toTime, canSet: time > start + 0.05 }] as point}
            <div class="point">
                <MaterialButton variant="outlined" title="{point.label}_tip" disabled={!point.canSet} on:click={() => dispatch("change", { [point.key]: Math.round(time * 100) / 100 })}><T id={point.label} /></MaterialButton>
                <span class:muted={!point.isSet}>{formatTime(point.value)}</span>
                {#if point.isSet}<MaterialButton icon="reset" title="actions.reset" on:click={() => dispatch("change", { [point.key]: undefined })} white />{/if}
            </div>
        {/each}
    </div>
{/if}

<style>
    .screen {
        position: relative;
        flex-shrink: 0;
        width: 100%;
        max-height: 52vh;
        overflow: hidden;
        background-color: black;
        border-radius: var(--radius);
    }
    .screen.audio {
        height: 200px;
        background-color: var(--primary-darkest);
    }
    .screen video,
    .screen img {
        display: block;
    }
    .screen img {
        position: absolute;
        inset: 0;
    }
    .failed {
        padding: 20px;
        white-space: normal;
    }

    .waveform {
        display: flex;
        align-items: center;
        gap: 1px;
        height: 100%;
    }
    .waveform :global(.wave-bar) {
        min-height: 2px;
        max-height: 95%;
        background-color: var(--secondary);
    }
    .trim {
        position: absolute;
        top: 0;
        bottom: 0;
        background-color: var(--primary-darkest);
        opacity: 0.75;
    }
    .playhead {
        position: absolute;
        top: 0;
        bottom: 0;
        width: 2px;
        margin-left: -1px;
        background-color: var(--text);
    }

    .times {
        display: flex;
        justify-content: space-between;
        font-variant-numeric: tabular-nums;
    }
    .muted {
        color: var(--text-muted);
    }

    .bar {
        position: relative;
        flex-shrink: 0;
        height: 22px;
        margin: 0 7px;
        cursor: pointer;
        touch-action: none;
    }
    .track,
    .range {
        position: absolute;
        top: 9px;
        height: 4px;
        border-radius: 2px;
    }
    .track {
        left: 0;
        right: 0;
        background-color: var(--control);
    }
    .range {
        background-color: var(--secondary);
    }
    .handle {
        position: absolute;
        top: 4px;
        width: 14px;
        height: 14px;
        margin-left: -7px;
        border-radius: 50%;
        background-color: var(--text);
        pointer-events: none;
    }
    .marker {
        position: absolute;
        top: 0;
        width: 5px;
        height: 22px;
        margin-left: -2px;
        padding: 0;
        border: none;
        border-radius: 2px;
        cursor: pointer;
    }

    .buttons,
    .points,
    .point,
    .jumps {
        display: flex;
        align-items: center;
        gap: 4px;
    }
    .buttons {
        flex-wrap: wrap;
    }
    .jumps {
        margin-inline-start: auto;
        font-size: 0.85em;
    }
    .points {
        gap: 20px;
        font-variant-numeric: tabular-nums;
    }
    .point {
        gap: 8px;
    }
</style>
