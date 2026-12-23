<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { layoutRefs, nextIndex, textOn } from "../lib/groups"
    import { haptic } from "../lib/native"
    import { cleared, clearLayer, clearScreen, isLive, mediaCache, next, openShow, outBackground, outShow, outShowId, outSlide, previous, showSlide } from "../lib/remote"
    import { around, goTo, goToItem } from "../lib/neighbours"
    import { remoteSettings, threeSlides } from "../lib/settings"
    import NeighbourSlide from "./NeighbourSlide.svelte"
    import SlideRender from "./SlideRender.svelte"

    const dispatch = createEventDispatcher<{ service: void; edit: { slideId: string }; settings: void; macros: void }>()

    $: blocks = $remoteSettings.blocks
    $: buttons = $remoteSettings.buttons
    $: mainButtons = buttons.previous || buttons.next || buttons.clear
    $: moreButtons = buttons.item_previous || buttons.item_next || buttons.clear_background || buttons.clear_overlays || buttons.clear_all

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
        const path = outBg || media?.path || media?.id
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
    // the first tap takes the words away, the second one the picture or video behind them
    $: onlyBackground = (!!$cleared.slide || $outSlide === null) && !!$outBackground && !$cleared.background
    function clear() {
        if (onlyBackground) return clearOne("background")
        haptic()
        clearScreen()
    }
    function clearOne(layer: "background" | "overlays" | "all") {
        haptic()
        clearLayer(layer)
    }
    function openThreeSlides() {
        haptic()
        $threeSlides = true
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
        <span class="tools">
            <button aria-label="Только три слайда" on:click={openThreeSlides}>
                <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="5" height="14" rx="1.3" /><rect x="9.5" y="5" width="5" height="14" rx="1.3" /><rect x="16.5" y="5" width="5" height="14" rx="1.3" /></svg>
            </button>
            <button aria-label="Настройка пульта" on:click={() => dispatch("settings")}>
                <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.6" /><circle cx="8" cy="17" r="2.6" /></svg>
            </button>
            <button aria-label="Макросы и экраны" on:click={() => dispatch("macros")}>
                <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3L5 13.5h6L10 21l9-11h-6.5z" /></svg>
            </button>
        </span>
    </header>

    <main class:nolist={!blocks.list}>
        {#if blocks.live}
            <div class="stage">
                <div class="live" class:on={!!screenRef}>
                    <SlideRender show={$outShow} slideId={screenRef?.id || ""} background={screenRef?.background || ""} hideText={!screenRef} onScreen />
                    {#if screenRef}<span class="badge">ЭФИР</span>{/if}
                    {#if refs.length}
                        <button class="pencil" aria-label="Править текст" on:click={edit}>
                            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
                        </button>
                    {/if}
                </div>
            </div>
        {/if}
        {#if blocks.neighbours}
            <div class="neighbours">
                <NeighbourSlide role="previous" slide={$around.previous} on:click={() => goTo($around.previous, $around, "previous")} />
                <NeighbourSlide role="next" slide={$around.next} on:click={() => goTo($around.next, $around, "next")} />
            </div>
        {/if}
        {#if blocks.list}
            <div class="grid">
                {#each refs as ref (ref.index)}
                    <button class="slide" class:current={ref.index === liveIndex} class:disabled={ref.disabled} on:click={() => tap(ref.index)}>
                        <span class="art"><SlideRender show={$openShow} slideId={ref.id} background={ref.background || ""} textSize={9.5} /></span>
                        <span class="plate" style="background:{ref.color};color:{textOn(ref.color)}">{ref.group}</span>
                    </button>
                {/each}
            </div>
        {/if}
    </main>

    <div class="controls">
        {#if moreButtons}
            <div class="more">
                {#if buttons.item_previous}<button disabled={!$around.previousItem} on:click={() => goToItem($around.previousItem)}>‹ Песня</button>{/if}
                {#if buttons.item_next}<button disabled={!$around.nextItem} on:click={() => goToItem($around.nextItem)}>Песня ›</button>{/if}
                {#if buttons.clear_background}<button disabled={$cleared.background} on:click={() => clearOne("background")}>Убрать фон</button>{/if}
                {#if buttons.clear_overlays}<button disabled={$cleared.overlays} on:click={() => clearOne("overlays")}>Убрать оверлеи</button>{/if}
                {#if buttons.clear_all}<button disabled={$cleared.all} on:click={() => clearOne("all")}>Убрать всё</button>{/if}
            </div>
        {/if}
        {#if mainButtons}
            <div class="main">
                {#if buttons.previous}
                    <button class="small" aria-label="Назад" on:click={goBack}>
                        <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ededee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
                    </button>
                {/if}
                {#if buttons.next}
                    <button class="next" class:end={!upcoming} style={upcoming ? `background:${upcoming.color};color:${textOn(upcoming.color)}` : ""} on:click={goNext}>
                        <span class="label">Далее</span>
                        <span class="what">{upcoming ? upcoming.group : "Конец"}</span>
                    </button>
                {/if}
                {#if buttons.clear}
                    <button class="small clear" aria-label={onlyBackground ? "Убрать фон" : "Убрать текст"} on:click={clear}>
                        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ededee" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M8 21h8M4 4l16 14" /></svg>
                        <span>{onlyBackground ? "Фон" : "Текст"}</span>
                    </button>
                {/if}
            </div>
        {/if}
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
    .tools {
        display: flex;
        flex-shrink: 0;
        margin: 0 -8px 0 auto;
    }
    .tools button {
        width: 44px;
        height: 44px;
        display: flex;
        align-items: center;
        justify-content: center;
        border: none;
        background: none;
        color: var(--text);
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
    /* the slide list always keeps some room, also in a wide or a short window */
    .stage {
        flex-shrink: 0;
        width: min(100%, 45vh * 16 / 9);
        margin: 0 auto;
    }
    .live {
        position: relative;
        aspect-ratio: 16 / 9;
        border-radius: 16px;
        overflow: hidden;
        background: #000;
        box-shadow:
            0 0 0 1px var(--line),
            0 20px 50px rgba(0, 0, 0, 0.6);
    }
    .live.on {
        box-shadow:
            0 0 0 2.5px var(--live),
            0 20px 50px rgba(0, 0, 0, 0.6);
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
    .neighbours {
        flex-shrink: 0;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
        width: min(100%, 50vh * 16 / 9);
        margin: 0 auto;
    }
    .neighbours > :global(.cell) {
        height: auto;
        aspect-ratio: 16 / 10.8;
    }
    /* without the list the slides take all the room there is */
    .nolist {
        justify-content: center;
    }
    .nolist .stage {
        flex: 3 1 0;
        min-height: 0;
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        container-type: size;
    }
    .nolist .live {
        width: min(100cqw, 100cqh * 16 / 9);
    }
    .nolist .neighbours {
        flex: 2 1 0;
        min-height: 0;
        width: 100%;
    }
    .nolist .neighbours > :global(.cell) {
        height: 100%;
        max-height: calc(50vw * 9 / 16 + 14px);
        aspect-ratio: auto;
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
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px 16px calc(max(28px, calc(var(--sab) - 6px)) + 84px);
    }
    .more {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }
    .more button {
        flex: 1 1 28%;
        min-height: 46px;
        padding: 0 8px;
        border: none;
        border-radius: 14px;
        background: var(--surface);
        color: var(--text);
        font-size: 14px;
        font-weight: 600;
        white-space: nowrap;
    }
    .more button:disabled {
        opacity: 0.4;
    }
    .main {
        display: flex;
        gap: 8px;
    }
    .main button {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 68px;
        border-radius: 20px;
        border: none;
    }
    .small {
        flex: 0 1 76px;
        background: var(--surface);
    }
    .clear {
        flex-direction: column;
        gap: 2px;
        color: var(--muted);
        font-size: 12px;
        font-weight: 600;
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
    /* "Далее" is switched off: the others share its place */
    .main:not(:has(.next)) .small {
        flex: 1;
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
    /* split screen */
    @media (max-height: 560px) {
        header {
            padding: calc(var(--sat) + 2px) 16px 4px;
        }
        .title {
            font-size: 18px;
        }
        .controls {
            padding: 8px 16px calc(max(8px, calc(var(--sab) - 6px)) + 58px);
        }
        .main button {
            height: 50px;
            border-radius: 16px;
        }
        main:not(.nolist) .stage {
            width: min(100%, 26vh * 16 / 9);
        }
        main:not(.nolist) .neighbours {
            width: min(100%, 40vh * 16 / 9);
        }
    }
</style>
