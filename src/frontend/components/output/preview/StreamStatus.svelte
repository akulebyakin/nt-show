<!-- NT Show: state of the stream and the NDI output, click to control or set up -->

<script lang="ts">
    import { activePage, currentOutputSettings, ndiData, outputs, rtmpStatus, settingsTab } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { keysToID } from "../../helpers/array"
    import { startRtmpStreaming, startStreaming, stopRtmpStreaming, stopStreaming } from "../../helpers/output"
    import { getUnhealthyDestinations, hasStreamableDestination } from "../../helpers/rtmpDestinations"

    $: enabledOutputs = keysToID($outputs).filter((a) => a.enabled)

    $: streamOutput = enabledOutputs.find((a) => a.rtmp || a.webrtc)
    $: canStream = !!streamOutput && (streamOutput.rtmp ? hasStreamableDestination(streamOutput.rtmpData) : !!streamOutput.webrtcData?.url)
    $: isStreaming = !!(streamOutput?.rtmp ? streamOutput.rtmpData?.streaming : streamOutput?.webrtcData?.streaming)
    $: isUnhealthy = isStreaming && !!streamOutput?.rtmp && getUnhealthyDestinations(streamOutput.rtmpData, $rtmpStatus[streamOutput.id]).length > 0

    $: ndiOutput = enabledOutputs.find((a) => a.ndi)
    $: ndiConnections = ndiOutput ? $ndiData[ndiOutput.id]?.connections || 0 : 0

    function clickStream() {
        if (!streamOutput || !canStream) return openSettings(streamOutput?.id)

        // both stop functions ask for a confirmation
        if (streamOutput.rtmp) isStreaming ? stopRtmpStreaming(streamOutput.id, true) : startRtmpStreaming(streamOutput.id)
        else isStreaming ? stopStreaming(streamOutput.id, true) : startStreaming(streamOutput.id)
    }

    function openSettings(outputId = "") {
        if (outputId) currentOutputSettings.set(outputId)
        settingsTab.set("display_settings")
        activePage.set("settings")
    }
</script>

<div class="status">
    <button data-title={translateText(canStream ? (isStreaming ? "output.stop_streaming" : "output.start_streaming") : "nt.set_up")} on:click={clickStream}>
        <span class="dot" class:live={isStreaming && !isUnhealthy} class:warn={isUnhealthy}></span>
        <span class="label">{translateText("nt.stream")}</span>
        <span class="state">{translateText(isStreaming ? "nt.on" : canStream ? "nt.ready" : "nt.off")}</span>
    </button>
    <button data-title={translateText("nt.set_up")} on:click={() => openSettings(ndiOutput?.id)}>
        <span class="dot" class:ok={ndiConnections > 0}></span>
        <span class="label">NDI</span>
        <span class="state">{ndiConnections || translateText(ndiOutput ? "nt.ready" : "nt.off")}</span>
    </button>
</div>

<style>
    .status {
        display: flex;
        gap: 8px;
        flex-shrink: 0;
    }

    button {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px 10px;

        font: inherit;
        font-size: 13px;
        color: inherit;
        background-color: var(--control);
        border: none;
        border-radius: 6px;
        cursor: pointer;
    }
    button:hover {
        background-color: var(--control-hover);
    }

    .dot {
        flex-shrink: 0;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background-color: #5c5c66;
    }
    .dot.live {
        background-color: var(--live);
    }
    .dot.warn {
        background-color: #ffb16d;
    }
    .dot.ok {
        background-color: #34c46a;
    }

    .label {
        flex: 1;
        text-align: start;
    }
    .state {
        font-size: 11px;
        color: var(--text-muted);
        white-space: nowrap;
    }
</style>
