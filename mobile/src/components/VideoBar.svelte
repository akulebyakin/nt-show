<!-- The video that plays on the screen: pause, sound, repeat and the place in it. Hidden when there is no video. -->
<script lang="ts">
    import { onDestroy } from "svelte"
    import { haptic } from "../lib/native"
    import { cleared, controlVideo, loadVideo, outBackground, outBackgroundType, seekVideo, video } from "../lib/remote"

    $: playing = !!$outBackground && ["video", "player"].includes($outBackgroundType) && !$cleared.background

    let timer: any = null
    let watched = ""
    $: watch(playing ? $outBackground : "")
    function watch(path: string) {
        if (path === watched) return
        watched = path
        clearInterval(timer)
        video.set(null)
        if (!path) return
        // the computer has just started it: its length is known a moment later
        timer = setInterval(() => {
            if (dragged === null && Date.now() - touched > 900) loadVideo()
        }, 1000)
    }
    onDestroy(() => clearInterval(timer))

    // after a tap the answer that was on its way must not turn the button back
    let touched = 0
    function control(action: Parameters<typeof controlVideo>[0]) {
        haptic()
        touched = Date.now()
        controlVideo(action)
    }

    let dragged: number | null = null
    function seek() {
        if (dragged === null) return
        touched = Date.now()
        seekVideo(dragged)
        dragged = null
    }

    $: name = ($outBackground.split(/[\\/]/).pop() || "").replace(/\.[^.]+$/, "")
    $: time = dragged ?? $video?.time ?? 0
    const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
</script>

{#if playing && $video}
    <section class="video" aria-label="Видео на экране">
        <button aria-label={$video.paused ? "Продолжить видео" : "Пауза"} on:click={() => control("toggle_playing_video")}>
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d={$video.paused ? "M8 5l11 7-11 7z" : "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"} /></svg>
        </button>
        <div class="middle">
            <span class="top"><span class="name">{name}</span><span class="time">{clock(time)} / {clock($video.duration)}</span></span>
            <input type="range" aria-label="Перемотка видео" min="0" max={$video.duration || 1} step="0.1" value={time} disabled={!$video.duration} on:input={(e) => (dragged = Number(e.currentTarget.value))} on:change={seek} />
        </div>
        <button class:on={!$video.muted} aria-label="Звук видео" aria-pressed={!$video.muted} on:click={() => control("toggle_media_mute")}>
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" /><path d={$video.muted ? "M16 9.5l5 5M21 9.5l-5 5" : "M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"} /></svg>
        </button>
        <button class:on={$video.loop} aria-label="Повтор видео" aria-pressed={$video.loop} on:click={() => control("toggle_media_loop")}>
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l3 3-3 3M4 12V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 12v3a3 3 0 0 1-3 3H4" /></svg>
        </button>
    </section>
{/if}

<style>
    .video {
        display: flex;
        align-items: center;
        gap: 2px;
        flex-shrink: 0;
        padding: 4px;
        border-radius: 16px;
        background: var(--surface);
        box-shadow: 0 0 0 1px var(--line);
    }
    button {
        width: 44px;
        height: 44px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        border: none;
        border-radius: 12px;
        background: none;
        color: var(--text);
    }
    button[aria-pressed="false"] {
        color: var(--muted);
    }
    button.on {
        color: var(--accent);
    }
    .middle {
        flex: 1;
        min-width: 0;
        padding: 0 4px;
    }
    .top {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
        font-weight: 600;
    }
    .name {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .time {
        flex-shrink: 0;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
    }
    input {
        display: block;
        width: 100%;
        height: 26px;
        margin: 0;
        accent-color: var(--accent);
    }
</style>
