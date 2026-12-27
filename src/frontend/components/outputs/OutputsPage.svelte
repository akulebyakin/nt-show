<!-- NT Show: every screen, the video that is playing and the stream on one page -->

<script lang="ts">
    import { activePage, outputs, settingsTab } from "../../stores"
    import { triggerFunction } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import { canStream, getStreamData, getStreamOutput, toggleStream } from "../output/preview/outputState"
    import LiveVideo from "./LiveVideo.svelte"
    import OutputList from "./OutputList.svelte"
    import StreamCard from "./StreamCard.svelte"
    import VideoQueue from "./VideoQueue.svelte"

    $: streamOutput = getStreamOutput($outputs)
    $: isStreaming = !!getStreamData(streamOutput)?.streaming

    function addOutput() {
        settingsTab.set("display_settings")
        activePage.set("settings")
        // the settings page has to be opened first
        setTimeout(() => triggerFunction("create_output"), 50)
    }
</script>

<div class="page">
    <header>
        <h2>{translateText("nt.outputs_title")}</h2>
        <p>{translateText("nt.outputs_hint")}</p>

        <button on:click={addOutput}>
            <Icon id="add" size={0.9} white />
            {translateText("nt.add_output")}
        </button>
        <button class:live={isStreaming} on:click={() => toggleStream(streamOutput)}>
            <span class="dot"></span>
            {translateText(isStreaming ? "nt.stop_stream" : canStream(streamOutput) ? "nt.start_stream" : "nt.set_up_stream")}
        </button>
    </header>

    <div class="content">
        <div class="videos">
            <LiveVideo />
            <VideoQueue />
        </div>

        <div class="outputs">
            <OutputList />
            {#if streamOutput}
                <StreamCard output={streamOutput} />
            {/if}
        </div>
    </div>
</div>

<style>
    .page {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        background-color: var(--primary-darker);
    }

    header {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 16px;
        background-color: var(--primary);
        border-bottom: 1px solid var(--border);
    }
    h2 {
        font-size: 1.1em;
        font-weight: 600;
        color: var(--text);
        white-space: nowrap;
        overflow: visible;
    }
    header p {
        flex: 1;
        color: var(--text-muted);
    }

    button {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 14px;

        font-family: inherit;
        font-size: inherit;
        white-space: nowrap;

        color: var(--text);
        background-color: var(--control);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        cursor: pointer;
    }
    button:hover {
        background-color: var(--control-hover);
    }
    button.live {
        font-weight: 600;
        color: white;
        background-color: #c9302a;
        border-color: transparent;
    }
    .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background-color: var(--text-muted);
    }
    .live .dot {
        background-color: white;
    }

    .content {
        flex: 1;
        min-height: 0;
        display: flex;
    }
    .videos {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 16px;
        overflow-y: auto;
    }
    .outputs {
        width: clamp(320px, 36%, 520px);
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 16px;
        overflow-y: auto;
        background-color: var(--primary);
        border-inline-start: 1px solid var(--border);
    }
</style>
