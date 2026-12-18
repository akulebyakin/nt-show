<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { layoutRefs, nextIndex } from "../lib/groups"
    import { haptic } from "../lib/native"
    import { cleared, clearScreen, isLive, mediaCache, next, openShow, outBackground, outShow, outShowId, outSlide, previous, showSlide } from "../lib/remote"
    import SlideRender from "./SlideRender.svelte"

    const dispatch = createEventDispatcher<{ service: void; edit: { slideId: string } }>()

    $: refs = layoutRefs($openShow)
    $: outRefs = layoutRefs($outShow)
    $: screenRef = !$cleared.slide && $outSlide !== null ? outRefs[$outSlide] || null : null
    $: liveIndex = $isLive ? $outSlide : null

    // what "Далее" will show: the next slide of the song on screen, or the first slide of the open song
    $: upcoming = getUpcoming(refs, liveIndex)
    function getUpcoming(list: typeof refs, live: number | null) {
        if (live === null) return list.find((r) => !r.disabled) || null
        const i = nextIndex(list, live)
        return i === null ? null : list[i]
    }

    $: screenBg = getScreenBg($outShow, screenRef?.background, $outBackground, $mediaCache)
    function getScreenBg(show: any, bgId: string | undefined, outBg: string, cache: any) {
        const media = bgId ? show?.media?.[bgId] : null
        const path = media?.path || media?.id || outBg
        return path ? cache[path] || "" : ""
    }

    function tap(index: number) {
        haptic()
        showSlide(index)
    }
    function goNext() {
        haptic()
        next()
    }
    function goBack() {
        haptic()
        previous()
    }
    function clear() {
        haptic()
        clearScreen()
    }
    function edit() {
        const ref = screenRef && $outShowId === $openShow?.id ? screenRef : refs[liveIndex ?? 0]
        if (ref) dispatch("edit", { slideId: ref.id })
    }
</script>

<div class="screen">
    <div aria-hidden="true" class="glow" style={screenBg ? `background-image:url(${screenBg})` : ""}></div>
    <header>
        <button class="title" on:click={() => dispatch("service")}>
            <span>{$openShow?.name || "Служение"}</span>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8d8d93" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6" /></svg>
        </button>
        {#if $openShow?.meta?.key}<span class="key">{$openShow.meta.key}</span>{/if}
    </header>

    <main>
        <div class="live" class:on={!!screenRef}>
            <SlideRender show={$outShow} slideId={screenRef?.id || ""} background={screenRef?.background || ""} hideText={!screenRef} />
            {#if screenRef}<span class="badge">ЭФИР</span>{/if}
            {#if refs.length}
                <button class="pencil" aria-label="Править текст" on:click={edit}>
                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
                </button>
            {/if}
        </div>

        <div class="grid">
            {#each refs as ref (ref.index)}
                <button class="slide" class:current={ref.index === liveIndex} class:disabled={ref.disabled} on:click={() => tap(ref.index)}>
                    <span class="art"><SlideRender show={$openShow} slideId={ref.id} background={ref.background || ""} textSize={9.5} /></span>
                    <span class="plate" style="background:{ref.color}">{ref.group}</span>
                </button>
            {/each}
        </div>
    </main>

    <div class="controls">
        <button class="small" aria-label="Назад" on:click={goBack}>
            <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ededee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <button class="next" class:end={!upcoming} style={upcoming ? `background:${upcoming.color}` : ""} on:click={goNext}>
            <span class="label">Далее</span>
            <span class="what">{upcoming ? upcoming.group : "Конец"}</span>
        </button>
        <button class="small" aria-label="Убрать с экрана" on:click={clear}>
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ededee" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M8 21h8M4 4l16 14" /></svg>
        </button>
    </div>
</div>

<style>
    .screen {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    .glow {
        position: absolute;
        left: -40px;
        right: -40px;
        top: -60px;
        height: 420px;
        background: var(--slide-bg);
        background-size: cover;
        background-position: center;
        filter: blur(50px);
        opacity: 0.6;
        pointer-events: none;
    }
    header {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: calc(var(--sat) + 13px) 16px 14px;
    }
    .title {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        min-height: 44px;
        padding: 0;
        border: none;
        background: none;
        color: var(--text);
        font-size: 22px;
        font-weight: 800;
        letter-spacing: -0.5px;
        text-align: left;
    }
    .title span {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .title svg {
        flex-shrink: 0;
    }
    .key {
        font-size: 15px;
        font-weight: 700;
        color: #5b9bff;
    }
    main {
        position: relative;
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 0 16px;
    }
    .live {
        position: relative;
        flex-shrink: 0;
        aspect-ratio: 16 / 9;
        border-radius: 16px;
        overflow: hidden;
        background: #000;
        box-shadow: 0 0 0 1px var(--line), 0 20px 50px rgba(0, 0, 0, 0.6);
    }
    .live.on {
        box-shadow: 0 0 0 2.5px var(--live), 0 20px 50px rgba(0, 0, 0, 0.6);
    }
    .badge {
        position: absolute;
        top: 10px;
        left: 10px;
        padding: 3px 8px;
        border-radius: 6px;
        background: var(--live);
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.5px;
        color: #fff;
    }
    .pencil {
        position: absolute;
        top: 2px;
        right: 2px;
        width: 44px;
        height: 44px;
        display: flex;
        align-items: center;
        justify-content: center;
        border: none;
        background: none;
        color: rgba(255, 255, 255, 0.85);
    }
    .grid {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        grid-auto-rows: max-content;
        align-content: start;
        gap: 8px;
        margin: 0 -16px;
        padding: 2px 16px 10px;
        -webkit-overflow-scrolling: touch;
    }
    .grid::-webkit-scrollbar {
        display: none;
    }
    .slide {
        position: relative;
        padding: 0;
        border: none;
        border-radius: 8px;
        overflow: hidden;
        aspect-ratio: 16 / 10;
        background: var(--slide-bg);
        color: #fff;
        box-shadow: 0 0 0 1px var(--line);
    }
    .slide.current {
        box-shadow: 0 0 0 2px var(--live);
    }
    .slide.disabled {
        opacity: 0.35;
    }
    .art {
        position: absolute;
        inset: 0;
    }
    .art :global(.text) {
        bottom: 20px;
    }
    .plate {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        padding: 3px 7px;
        font-size: 10.5px;
        font-weight: 700;
        color: var(--bg);
        text-align: left;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .controls {
        display: flex;
        gap: 8px;
        padding: 12px 16px calc(max(28px, calc(var(--sab) - 6px)) + 84px);
    }
    .controls button {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 68px;
        border-radius: 20px;
        border: none;
    }
    .small {
        width: 76px;
        background: var(--surface);
    }
    .next {
        flex: 1;
        flex-direction: column;
        gap: 2px;
        background: var(--accent);
        color: var(--bg);
        transition: background 0.2s;
    }
    .next.end {
        background: var(--surface);
        color: var(--muted);
    }
    .label {
        font-size: 19px;
        font-weight: 800;
    }
    .what {
        font-size: 12px;
        font-weight: 600;
        opacity: 0.75;
    }
</style>
