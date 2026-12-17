<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import Center from "../../../common/components/Center.svelte"
    import Dropdown from "../../../common/components/Dropdown.svelte"
    import Icon from "../../../common/components/Icon.svelte"
    import { translate } from "../../util/helpers"
    import { GetLayout } from "../../util/output"
    import { send } from "../../util/socket"
    import { _set, active, activeShow, dictionary, isCleared, outLayout, outputMode, outShow, outSlide } from "../../util/stores"
    import Lyrics from "../pages/Lyrics.svelte"
    import ShowContent from "../pages/ShowContent.svelte"
    import Slides from "../show/Slides.svelte"
    import LivePreview from "./LivePreview.svelte"
    import PhoneHeader from "./PhoneHeader.svelte"

    onMount(() => {
        send("API:get_cleared")
        send("GET_OVERLAYS")
    })

    $: live = !$isCleared.slide || !$isCleared.background || !$isCleared.overlays

    $: isShow = ($active.type || "show") === "show"
    $: isLoading = !!$active.id && $activeShow?.id !== $active.id

    $: activeLayout = $activeShow?.settings?.activeLayout || Object.keys($activeShow?.layouts || {})[0] || ""
    $: layouts = Object.entries($activeShow?.layouts || {}).map(([id, a]) => ({ id, name: a.name }))
    $: slideCount = $activeShow ? GetLayout($activeShow, activeLayout).length : 0

    // scripture is sent as a temporary show without an id
    $: isActiveLive = !!$outShow && $outShow.id === $activeShow?.id
    $: slideIndex = isActiveLive ? ($outSlide ?? -1) : -1
    $: showLyrics = $outputMode === "lyrics" && !!$outShow

    // another song than the opened one is live
    $: otherLive = isShow && $outShow && !$isCleared.slide && !isActiveLive ? $outShow : null

    $: title = (isShow ? $activeShow?.name : $active.name) || otherLive?.name || translate("nt.remote_control", $dictionary)
    $: date = getDate($dictionary)

    function getDate(_updater: any) {
        return new Date().toLocaleDateString(document.documentElement.lang || undefined, { weekday: "long", day: "numeric", month: "long" })
    }

    function playSlide(index: number) {
        if (!$activeShow) return

        const showId = $activeShow.id
        const layoutId = $activeShow.settings.activeLayout

        // a live slide is only clicked again to show its next line
        if (isActiveLive && $outLayout === layoutId && index === slideIndex) {
            const slide = $activeShow.slides[GetLayout($activeShow, layoutId)[index]?.id]
            if (slide?.items?.find((item) => item.lineReveal || item.clickReveal)) send("API:next_slide")
            return
        }

        send("API:index_select_slide", { showId, layoutId, index })
        _set("outShow", $activeShow)
        send("API:get_cleared")
    }

    function navigate(action: "previous_slide" | "next_slide") {
        // no slide is live: start the song that is open here, the app may have another one selected
        if (action === "next_slide" && isShow && slideCount && $isCleared.slide) {
            playSlide(0)
            return
        }

        // after the last slide the app may go on to the next song: open that one here too
        followFrom = isShow && isActiveLive ? $activeShow?.id || "" : ""
        clearTimeout(followTimeout)
        followTimeout = setTimeout(() => (followFrom = ""), 2000)

        send("API:" + action)
    }

    let followFrom = ""
    let followTimeout: ReturnType<typeof setTimeout> | undefined
    onDestroy(() => clearTimeout(followTimeout))

    $: if (followFrom && otherLive?.id && otherLive.id !== followFrom) {
        followFrom = ""
        openLive()
    }

    function openLive() {
        if (!otherLive?.id) return
        _set("active", { id: otherLive.id, type: "show" })
        send("SHOW", otherLive.id)
    }

    // CLEAR

    let layersOpened = false
    $: if (!live && $isCleared.audio) layersOpened = false

    $: layers = [
        { id: "slide", name: translate("nt.clear_slide", $dictionary), cleared: $isCleared.slide },
        { id: "background", name: translate("nt.clear_media", $dictionary), cleared: $isCleared.background },
        { id: "overlays", name: translate("nt.clear_overlay", $dictionary), cleared: $isCleared.overlays },
        { id: "audio", name: translate("nt.clear_audio", $dictionary), cleared: $isCleared.audio }
    ]

    function clear(id: string) {
        send("API:clear_" + id)
        send("API:get_cleared")
    }

    let scrollElem: HTMLElement | undefined
</script>

<div class="remote">
    <div class="top">
        <PhoneHeader {title} subtitle={date}>
            <span class="pill" class:live>{translate(live ? "nt.remote_live" : "nt.remote_off", $dictionary)}</span>
        </PhoneHeader>

        <div class="output"><LivePreview {live} on:navigate={(e) => navigate(e.detail)} /></div>

        {#if otherLive}
            <button class="other" disabled={!otherLive.id} on:click={openLive}>
                {translate("nt.output_live", $dictionary)}: <b>{otherLive.name || translate("tabs.scripture", $dictionary)}</b>
            </button>
        {/if}
    </div>

    <div class="list">
        {#if !isShow}
            <ShowContent />
        {:else if isLoading}
            <Center faded>{translate("remote.loading", $dictionary)}</Center>
        {:else if !$activeShow}
            <Center faded>{translate("empty.show", $dictionary)}</Center>
        {:else}
            <div class="label">
                <span class="name">{translate("nt.remote_slides", $dictionary)}</span>
                {#if slideCount}<span>{slideIndex < 0 ? "" : `${slideIndex + 1} / `}{slideCount}</span>{/if}

                <span class="space"></span>

                {#if layouts.length > 1}
                    <Dropdown value={layouts.find((a) => a.id === activeLayout)?.name || "—"} options={layouts} on:click={(e) => send("API:change_layout", { showId: $activeShow?.id, layoutId: e.detail?.id })} />
                {/if}
                {#if $outShow}
                    <button class="mode" on:click={() => _set("outputMode", showLyrics ? "slide" : "lyrics")}>{translate(showLyrics ? "nt.remote_as_slides" : "nt.remote_as_text", $dictionary)}</button>
                {/if}
            </div>

            {#if showLyrics}
                <Lyrics />
            {:else}
                <div bind:this={scrollElem} class="scroll">
                    <Slides phone {dictionary} {scrollElem} on:click={(e) => playSlide(e.detail)} outSlide={slideIndex} />
                </div>
            {/if}
        {/if}
    </div>

    <div class="bottom">
        {#if layersOpened}
            <div class="layers">
                {#each layers as layer}
                    <button disabled={layer.cleared} on:click={() => clear(layer.id)}>{layer.name}</button>
                {/each}
            </div>
        {/if}

        <div class="buttons">
            <div class="clear">
                <button id="clearAll" disabled={$isCleared.all} aria-label={translate("clear.all", $dictionary)} title={translate("clear.all", $dictionary)} on:click={() => clear("all")}>
                    <Icon id="clear" size={1.3} white />
                </button>
                <button id="clearLayers" class="more" class:opened={layersOpened} disabled={$isCleared.all} aria-expanded={layersOpened} aria-label={translate("nt.remote_layers", $dictionary)} title={translate("nt.remote_layers", $dictionary)} on:click={() => (layersOpened = !layersOpened)}>
                    <Icon id="expand" size={1} white />
                </button>
            </div>

            <button id="previous" class="previous" on:click={() => navigate("previous_slide")}>‹ {translate("nt.remote_previous", $dictionary)}</button>
            <button id="next" class="next" on:click={() => navigate("next_slide")}>{translate("nt.remote_next", $dictionary)} ›</button>
        </div>
    </div>
</div>

<style>
    .remote {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    button {
        border: none;
        font: inherit;
        color: var(--text);
    }
    button:disabled {
        opacity: 0.4;
    }

    .pill {
        flex-shrink: 0;
        padding: 5px 10px;
        border-radius: 20px;
        background-color: var(--phone-control);
        color: var(--phone-muted);
        font-size: 12px;
        font-weight: 600;
    }
    .pill.live {
        background-color: #3a1416;
        color: #ff6b61;
    }
    .pill.live::before {
        content: "● ";
    }

    .output {
        margin: 0 auto;
        padding: 0 16px;
        /* leave space for the slides on short screens */
        width: min(100%, 45vh * 16 / 9);
    }

    .other {
        display: block;
        width: calc(100% - 32px);
        margin: 10px 16px 0;
        padding: 9px 12px;
        border-radius: 8px;
        background-color: #3a1416;
        color: #ffb3ad;
        font-size: 13px;
        text-align: start;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .other:disabled {
        opacity: 1;
    }

    .list {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        overflow: hidden;
    }

    .label {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 40px;
        padding: 4px 16px 0;
        font-size: 11px;
        color: var(--phone-muted);
        font-variant-numeric: tabular-nums;
    }
    .label .name {
        letter-spacing: 0.06em;
        text-transform: uppercase;
    }
    .label .space {
        flex: 1;
    }
    .label .mode {
        min-height: 32px;
        padding: 0 0 0 8px;
        background: none;
        color: #8fb4ff;
        font-size: 13px;
    }

    .scroll {
        flex: 1;
        min-height: 0;
        overflow: hidden auto;
        scroll-behavior: smooth;
    }

    .bottom {
        padding: 10px 16px;
    }

    .layers {
        display: flex;
        gap: 6px;
        margin-bottom: 8px;
    }
    .layers button {
        flex: 1;
        min-width: 0;
        min-height: 44px;
        padding: 0 4px;
        border-radius: 10px;
        background-color: #3a1416;
        color: #ffb3ad;
        font-size: 13px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .buttons {
        display: flex;
        gap: 10px;
    }
    .buttons button {
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: 0;
        height: 52px;
        border-radius: 12px;
        background-color: var(--phone-control);
        font-size: 16px;
        font-weight: 600;
        white-space: nowrap;
        touch-action: manipulation;
    }
    .buttons button:not(:disabled):active {
        filter: brightness(1.25);
    }

    .buttons .previous {
        flex: 1;
    }
    .buttons .next {
        flex: 2;
        background-color: var(--secondary);
        color: var(--secondary-text);
    }

    .clear {
        display: flex;
        gap: 1px;
    }
    .clear button {
        width: 46px;
        border-radius: 12px 0 0 12px;
    }
    .clear button:not(:disabled) {
        background-color: #5a1d1f;
    }
    .clear .more {
        width: 28px;
        border-radius: 0 12px 12px 0;
    }
    .clear .more :global(svg) {
        transform: rotate(180deg);
        transition: transform 0.2s;
    }
    .clear .more.opened :global(svg) {
        transform: none;
    }

    /* phone on its side: output and buttons to the left, slides to the right */
    @media (orientation: landscape) and (max-height: 600px) {
        .remote {
            display: grid;
            grid-template: "top list" 1fr "bottom list" auto / minmax(0, 1fr) minmax(0, 1fr);
        }
        .top {
            grid-area: top;
            min-height: 0;
            overflow: hidden auto;
        }
        .list {
            grid-area: list;
        }
        .bottom {
            grid-area: bottom;
        }
    }
</style>
