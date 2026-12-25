<!-- NT Show: everything besides the previews, one function at a time so the right column stays calm -->

<script lang="ts">
    import { activeTimers, outputs, playingAudio, rtmpStatus, runningActions, special, stageMessage } from "../../../stores"
    import { startResizing, stopResizing } from "../../../utils/cursor"
    import { translateText } from "../../../utils/language"
    import { getAccess } from "../../../utils/profile"
    import Icon from "../../helpers/Icon.svelte"
    import { getUnhealthyDestinations } from "../../helpers/rtmpDestinations"
    import { isBlackout } from "../../light/light"
    import PanelSection from "../../main/PanelSection.svelte"
    import ShowTools from "../../show/ShowTools.svelte"
    import IcecastStatus from "./IcecastStatus.svelte"
    import Lights from "./Lights.svelte"
    import Macros from "./Macros.svelte"
    import Music from "./Music.svelte"
    import { getStreamData, getStreamOutput } from "./outputState"
    import { DEFAULT_PANEL_HEIGHT, getOpenTab, getQuickTabs, limitPanelHeight, musicKey, type QuickTabId } from "./quickPanel"
    import SpotifyController from "./SpotifyController.svelte"
    import { spotifyState } from "./SpotifyManager"
    import StageMessages from "./StageMessages.svelte"
    import StreamStatus from "./StreamStatus.svelte"
    import TimersMessages from "./TimersMessages.svelte"

    /** a song is open and its tools have no other place */
    export let hasShowTools = false

    const noActions = getAccess("actions").global === "none"
    const noStage = getAccess("stage").global === "none"

    $: tabs = getQuickTabs({ stage_message: noStage, lights: noActions, macros: noActions, tools: !hasShowTools })
    $: active = getOpenTab(tabs, $special.ntQuickTab)

    function open(e: MouseEvent, id: QuickTabId) {
        // the space key should change slide, not press the button again
        ;(e.currentTarget as HTMLElement | null)?.blur()
        special.update((a) => ({ ...a, ntQuickTab: id }))
    }

    // something is on in a function that is not open
    $: streamOutput = getStreamOutput($outputs)
    $: isStreaming = !!getStreamData(streamOutput)?.streaming
    $: isUnhealthy = isStreaming && !!streamOutput?.rtmp && getUnhealthyDestinations(streamOutput.rtmpData, $rtmpStatus[streamOutput.id]).length > 0
    $: isOn = {
        stage_message: !!$stageMessage,
        lights: $isBlackout,
        macros: $runningActions.length > 0,
        music: (!!$musicKey && $playingAudio[$musicKey]?.paused === false) || !!$spotifyState?.isPlaying,
        timers: $activeTimers.some((a) => !a.paused),
        stream: isStreaming,
        tools: false
    } as Record<QuickTabId, boolean>

    // HEIGHT

    let panel: HTMLElement | undefined
    let dragHeight: number | null = null
    $: height = dragHeight ?? limitPanelHeight($special.ntQuickHeight)

    function startDrag(e: PointerEvent) {
        if (e.button !== 0) return
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        startResizing("ns-resize")
        dragHeight = height
    }
    function drag(e: PointerEvent) {
        const column = panel?.parentElement?.getBoundingClientRect()
        if (dragHeight === null || !column?.height) return
        dragHeight = limitPanelHeight((column.bottom - e.clientY) / column.height)
    }
    function stopDrag() {
        if (dragHeight === null) return
        stopResizing()
        setHeight(dragHeight)
        dragHeight = null
    }
    function setHeight(value: number) {
        special.update((a) => ({ ...a, ntQuickHeight: value }))
    }
</script>

<div class="quick" bind:this={panel} style="height: {height * 100}%;">
    <!-- svelte-ignore a11y-no-static-element-interactions -->
    <div class="handle" on:pointerdown={startDrag} on:pointermove={drag} on:pointerup={stopDrag} on:lostpointercapture={stopDrag} on:dblclick={() => setHeight(DEFAULT_PANEL_HEIGHT)} />

    <div class="tabs" role="tablist">
        {#each tabs as tab (tab.id)}
            <button id="quick_{tab.id}" role="tab" class:active={active === tab.id} aria-selected={active === tab.id} aria-label={translateText(tab.title)} data-title={translateText(tab.title)} on:click={(e) => open(e, tab.id)}>
                <Icon id={tab.icon} size={1.2} white />
                {#if isOn[tab.id]}<span class="dot" class:live={tab.id === "stream"} class:warn={tab.id === "stream" && isUnhealthy}></span>{/if}
            </button>
        {/each}
    </div>

    <!-- all of them stay loaded: a message that is being written and the Spotify connection are not lost -->
    <div class="content" class:hidden={active !== "stage_message"}><StageMessages /></div>
    <div class="content" class:hidden={active !== "lights"}><Lights /></div>
    <div class="content" class:hidden={active !== "macros"}><Macros /></div>
    <div class="content" class:hidden={active !== "music"}>
        <Music key={$musicKey} playing={$playingAudio[$musicKey]} />
        <SpotifyController />
    </div>
    <div class="content" class:hidden={active !== "timers"}><TimersMessages /></div>
    <div class="content" class:hidden={active !== "stream"}>
        <PanelSection title="nt.stream_ndi">
            <StreamStatus />
            <IcecastStatus />
        </PanelSection>
    </div>
    {#if active === "tools"}
        <div class="tools"><ShowTools /></div>
    {/if}
</div>

<style>
    .quick {
        position: relative;
        flex-shrink: 0;
        min-height: 150px;

        display: flex;
        flex-direction: column;

        background-color: var(--primary);
        border-top: 1px solid var(--border);
    }

    .handle {
        position: absolute;
        top: -4px;
        left: 0;
        right: 0;
        height: 8px;
        z-index: 4;
        cursor: ns-resize;
        touch-action: none;
    }
    .handle:hover {
        background: linear-gradient(transparent 3px, var(--secondary) 3px 5px, transparent 5px);
    }

    .tabs {
        display: flex;
        gap: 2px;
        flex-shrink: 0;
        padding: 6px 10px;
    }
    .tabs button {
        position: relative;
        flex: 1;
        min-width: 0;
        height: 32px;

        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;

        color: inherit;
        background: none;
        border: none;
        border-radius: 6px;
        cursor: pointer;
    }
    .tabs button > :global(svg) {
        opacity: 0.6;
    }
    .tabs button:hover {
        background-color: var(--hover);
    }
    .tabs button.active {
        background-color: var(--focus);
    }
    .tabs button:hover > :global(svg),
    .tabs button.active > :global(svg) {
        opacity: 1;
    }

    .dot {
        position: absolute;
        top: 5px;
        left: calc(50% + 8px);
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background-color: var(--secondary);
    }
    .dot.live {
        background-color: var(--live);
    }
    .dot.warn {
        background-color: #ffb16d;
    }

    .content {
        flex: 1;
        min-height: 0;
        padding: 2px 14px 10px;
        overflow-y: auto;
    }
    .content.hidden {
        display: none;
    }

    .tools {
        position: relative;
        flex: 1;
        min-height: 0;
        overflow: hidden;
    }
</style>
