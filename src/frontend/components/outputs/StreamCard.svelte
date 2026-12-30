<!-- NT Show: numbers of the stream -->

<script lang="ts">
    import { onDestroy } from "svelte"
    import { Main } from "../../../types/IPC/Main"
    import type { Output } from "../../../types/Output"
    import { requestMain } from "../../IPC/main"
    import { language, rtmpStatus, streamStats } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getPlatformName } from "../helpers/rtmpDestinations"
    import { getStreamData, openOutputSettings } from "../output/preview/outputState"
    import { formatDuration } from "./duration"

    export let output: Output & { id: string }

    $: data = getStreamData(output)
    $: isStreaming = !!data?.streaming
    $: stats = isStreaming ? $streamStats[output.id] : null

    // what is measured while streaming, or else what is set up
    $: bitrate = isStreaming ? stats?.bitrate : Number(data?.bitrate || 4000)
    $: fps = isStreaming ? stats?.fps : Number(data?.fps || 30)

    $: destinations = (output.rtmpData?.destinations || []).filter((a) => a.enabled && a.url)
    $: names = output.rtmp ? [...new Set(destinations.map((a) => getPlatformName(a.url)).filter(Boolean))].join(", ") : getPlatformName(output.webrtcData?.url)
    $: problems = isStreaming ? destinations.map((a) => ({ name: getPlatformName(a.url), ...$rtmpStatus[output.id]?.[a.id] })).filter((a) => a.error || a.restarts) : []

    $: isConnected = !output.rtmp || destinations.some((a) => $rtmpStatus[output.id]?.[a.id]?.state === "live")

    let encoders: { id: string; label: string }[] = []
    let recommended = ""
    $: if (output.rtmp) loadEncoders()
    async function loadEncoders() {
        if (encoders.length) return
        const detection = await requestMain(Main.ENCODER_DETECT, { force: false })
        encoders = detection?.encoders || []
        recommended = detection?.recommended || ""
    }
    $: encoderId = output.rtmpData?.encoder || "auto"
    $: encoder = encoders.find((a) => a.id === (encoderId === "auto" ? recommended : encoderId))?.label.replace(/ \(.*\)$/, "") || "–"

    let now = Date.now()
    const interval = setInterval(() => (now = Date.now()), 1000)
    onDestroy(() => clearInterval(interval))
</script>

<button class="card" data-title={translateText("nt.set_up")} on:click={() => openOutputSettings(output.id)}>
    <span class="title">
        {translateText("nt.stream_title")}
        {output.rtmp ? "RTMP" : "WebRTC"}
        <span class="state" class:isStreaming={isStreaming && isConnected}>{!isStreaming ? translateText("nt.off") : isConnected ? `● ${formatDuration(now - (data?.startedAt || now))}` : translateText("nt.cloud_connecting")}</span>
    </span>

    <span class="numbers">
        <span><span class="label">{translateText("nt.bitrate")}</span>{bitrate === undefined ? "–" : `${bitrate.toLocaleString($language)} ${translateText("nt.kbps")}`}</span>
        <span><span class="label">{translateText("nt.frames")}</span>{fps === undefined ? "–" : `${fps} ${translateText("nt.fps")}`}</span>
        {#if output.rtmp}<span><span class="label">{translateText("nt.codec")}</span>{encoder}</span>{/if}
        <span><span class="label">{translateText("nt.destination")}</span>{names || translateText("main.none")}</span>
    </span>

    {#each problems as problem}
        <span class="problem" class:error={problem.error}>{problem.name}: {problem.error || `${translateText("nt.reconnects")} ${problem.restarts}${problem.lastIssue ? ` (${problem.lastIssue})` : ""}`}</span>
    {/each}
</button>

<style>
    .card {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px;

        font-family: inherit;
        font-size: inherit;
        text-align: start;

        color: var(--text);
        background-color: var(--transparent);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        cursor: pointer;
    }
    .card:hover {
        background-color: var(--control-hover);
    }

    .title {
        display: flex;
        gap: 5px;
        font-weight: 600;
    }
    .state {
        margin-inline-start: auto;
        font-weight: normal;
        color: var(--text-muted);
        font-variant-numeric: tabular-nums;
    }
    .state.isStreaming {
        font-weight: 600;
        color: #ff6b61;
    }

    .numbers {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(90px, 1fr));
        gap: 8px;
        font-size: 0.92em;
        font-weight: 600;
    }
    .numbers > span {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
    }
    .label {
        font-weight: normal;
        color: var(--text-muted);
    }

    .problem {
        font-size: 0.9em;
        color: #e0bc50;
    }
    .problem.error {
        color: #ff8080;
    }
</style>
