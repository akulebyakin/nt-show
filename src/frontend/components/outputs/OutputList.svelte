<!-- NT Show: every output with its picture, where it goes and what it shows -->

<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import { OUTPUT } from "../../../types/Channels"
    import { Main } from "../../../types/IPC/Main"
    import type { Output } from "../../../types/Output"
    import { requestMain } from "../../IPC/main"
    import { activeRecording, ndiData, outputs, outputState, rtmpStatus, stageShows } from "../../stores"
    import { translateText } from "../../utils/language"
    import { send } from "../../utils/request"
    import { startOutputRecording, stopMediaRecorder } from "../drawer/live/recorder"
    import { keysToID, sortByName, sortObject } from "../helpers/array"
    import Icon from "../helpers/Icon.svelte"
    import { getOutputResolution } from "../helpers/output"
    import PanelSection from "../main/PanelSection.svelte"
    import { getStreamOutput, isOutputShown, openOutputSettings } from "../output/preview/outputState"
    import PreviewOutput from "../output/preview/PreviewOutput.svelte"
    import { formatDuration } from "./duration"
    import type { ConnectedDisplay } from "./screenModeData"
    import { addStageScreen } from "./screenModes"
    import ScreenSetup from "./ScreenSetup.svelte"

    type OutputWithId = Output & { id: string }

    $: list = sortObject(sortByName(keysToID($outputs)), "stageOutput") as OutputWithId[]
    // these decide if an output can be seen
    $: shownIds = [list.filter((a) => a.enabled && isOutputShown(a)).map((a) => a.id), $outputState, $ndiData][0] as string[]

    // connected displays, checked again while the page is open because a cable can be plugged in at any time
    let displays: ConnectedDisplay[] = []
    async function loadDisplays() {
        const connected = ((await requestMain(Main.GET_DISPLAYS)) || []) as ConnectedDisplay[]
        const sorted = connected.sort((a, b) => a.bounds.x - b.bounds.x)
        // the same list again would close an open dropdown
        if (JSON.stringify(sorted) !== JSON.stringify(displays)) displays = sorted
    }
    onMount(loadDisplays)
    const displayInterval = setInterval(loadDisplays, 5000)
    onDestroy(() => clearInterval(displayInterval))

    $: hasStage = list.some((a) => a.stageOutput)

    function getDescription(output: OutputWithId) {
        const resolution = getOutputResolution(output.id, $outputs, true)
        return [
            output.invisible ? "" : translateText("nt.output_window"),
            output.blackmagic ? "Blackmagic" : "",
            output.ndi ? `NDI «${output.ndiData?.name || `NT Show NDI - ${output.name}`}»` : "",
            output.omt ? "OMT" : "",
            output.rtmp ? "RTMP" : "",
            output.webrtc ? "WebRTC" : "",
            output.stageOutput ? `${translateText("nt.stage_layout")} «${$stageShows[output.stageOutput]?.name || "—"}»` : "",
            resolution?.width ? `${resolution.width}×${resolution.height}` : "",
            output.transparent ? translateText("nt.output_transparent") : ""
        ]
            .filter(Boolean)
            .join(" · ")
    }

    // RECORDING: the stream output if there is one, so the file looks like the stream

    $: recordings = $activeRecording?.outputs || {}
    $: recordedId = Object.keys(recordings)[0] || ""
    $: recordOutput = (recordedId && list.find((a) => a.id === recordedId)) || getStreamOutput($outputs) || list.find((a) => a.enabled && !a.stageOutput)
    $: isRecording = !!recordedId
    $: hasStarted = $rtmpStatus[recordedId]?.recording?.state === "live"

    let now = Date.now()
    const interval = setInterval(() => (now = Date.now()), 1000)
    onDestroy(() => clearInterval(interval))

    function toggleRecording() {
        if (isRecording) stopMediaRecorder(recordedId)
        else if (recordOutput) startOutputRecording(recordOutput.id)
    }
</script>

<PanelSection title="nt.outputs">
    <button slot="actions" class="identify" on:click={() => send(OUTPUT, ["IDENTIFY_SCREENS"], displays)}>{translateText("nt.identify_displays")}</button>

    <div class="list">
        {#each list as output (output.id)}
            <div class="output card" class:off={!output.enabled}>
                <button class="head" data-title={translateText("nt.set_up")} on:click={() => openOutputSettings(output.id)}>
                    <span class="picture">
                        {#if output.enabled}<PreviewOutput outputId={output.id} disableTransitions />{/if}
                    </span>
                    <span class="text">
                        <span class="name"><span class="dot" class:ok={shownIds.includes(output.id)}></span>{output.name || translateText("main.unnamed")}</span>
                        <span class="description">{output.enabled ? getDescription(output) : translateText("nt.output_disabled")}</span>
                    </span>
                    <Icon id="settings" size={0.9} white />
                </button>
                {#if output.enabled}<ScreenSetup {output} {displays} />{/if}
            </div>
        {/each}

        {#if !hasStage}
            <button class="output" on:click={() => addStageScreen(displays)}>
                <span class="picture record"><Icon id="stage" size={1.6} white /></span>
                <span class="text">
                    <span class="name">{translateText("nt.add_stage")}</span>
                    <span class="description">{translateText("nt.add_stage_hint")}</span>
                </span>
            </button>
        {/if}

        {#if recordOutput}
            <button class="output" on:click={toggleRecording}>
                <span class="picture record" class:isRecording><Icon id={isRecording ? "stop" : "record"} size={1.6} white /></span>
                <span class="text">
                    <span class="name">
                        <span class="dot" class:live={isRecording}></span>{translateText("nt.recording")}
                        {#if isRecording}<span class="time">{hasStarted ? formatDuration(now - (recordings[recordedId]?.startedAt || now)) : "…"}</span>{/if}
                    </span>
                    <span class="description">MP4 · {translateText("nt.recording_source")} «{recordOutput.name}»</span>
                    <span class="layers">{translateText(isRecording ? "nt.recording_stop" : "nt.recording_start")}</span>
                </span>
            </button>
        {/if}
    </div>
</PanelSection>

<style>
    .list {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .output {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px;

        font-family: inherit;
        font-size: inherit;
        text-align: start;

        color: var(--text);
        background-color: var(--transparent);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        cursor: pointer;
    }
    .output.card {
        flex-direction: column;
        align-items: stretch;
        cursor: default;
    }
    .head {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 0;

        font-family: inherit;
        font-size: inherit;
        text-align: start;

        color: inherit;
        background: none;
        border: none;
        cursor: pointer;
    }
    .head:hover .name {
        text-decoration: underline;
    }
    .identify {
        padding: 4px 8px;
        font-family: inherit;
        font-size: 0.92em;
        color: var(--text-muted);
        background: none;
        border: none;
        border-radius: var(--radius);
        cursor: pointer;
    }
    .identify:hover {
        color: var(--text);
        background-color: var(--control-hover);
    }
    .output:not(.card):hover {
        background-color: var(--control-hover);
    }
    .output.off {
        opacity: 0.6;
    }

    .picture {
        display: flex;
        align-items: center;
        justify-content: center;
        flex: none;
        width: 112px;
        height: 63px;

        background-color: black;
        border-radius: 4px;
        overflow: hidden;
        pointer-events: none;
    }
    .picture.record {
        background-color: var(--control);
    }
    .picture.isRecording {
        background-color: #c9302a;
    }

    .text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .name {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 600;
    }
    .time {
        margin-inline-start: auto;
        color: #ff6b61;
        font-variant-numeric: tabular-nums;
    }
    .description {
        font-size: 0.92em;
        color: var(--text-muted);
    }
    .layers {
        font-size: 0.85em;
        opacity: 0.8;
    }

    .dot {
        flex: none;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background-color: #8e8e97;
    }
    .dot.ok {
        background-color: #34c46a;
    }
    .dot.live {
        background-color: var(--live);
    }
</style>
