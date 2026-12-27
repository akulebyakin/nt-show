<!-- NT Show: state of the stream and the NDI output, click to control or set up -->

<script lang="ts">
    import { ndiData, outputs, rtmpStatus } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { keysToID } from "../../helpers/array"
    import { getUnhealthyDestinations } from "../../helpers/rtmpDestinations"
    import { canStream, getStreamData, getStreamOutput, openOutputSettings, toggleStream } from "./outputState"

    $: streamOutput = getStreamOutput($outputs)
    $: isReady = canStream(streamOutput)
    $: isStreaming = !!getStreamData(streamOutput)?.streaming
    $: isUnhealthy = isStreaming && !!streamOutput?.rtmp && getUnhealthyDestinations(streamOutput.rtmpData, $rtmpStatus[streamOutput.id]).length > 0

    $: ndiOutput = keysToID($outputs).find((a) => a.enabled && a.ndi)
    $: ndiConnections = ndiOutput ? $ndiData[ndiOutput.id]?.connections || 0 : 0
</script>

<div class="status">
    <button data-title={translateText(isReady ? (isStreaming ? "output.stop_streaming" : "output.start_streaming") : "nt.set_up")} on:click={() => toggleStream(streamOutput)}>
        <span class="dot" class:live={isStreaming && !isUnhealthy} class:warn={isUnhealthy}></span>
        <span class="label">{translateText("nt.stream")}</span>
        <span class="state">{translateText(isStreaming ? "nt.on" : isReady ? "nt.ready" : "nt.off")}</span>
    </button>
    <button data-title={translateText("nt.set_up")} on:click={() => openOutputSettings(ndiOutput?.id)}>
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
        border-radius: var(--radius);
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
