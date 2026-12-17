<!-- NT Show: the output that plays a video, with its controls -->

<script lang="ts">
    import { media, outputs, playingVideos, showsCache, videoMarkers } from "../../stores"
    import { translateText } from "../../utils/language"
    import { keysToID } from "../helpers/array"
    import { getFileName, getMediaInfo, removeExtension } from "../helpers/media"
    import { _show } from "../helpers/shows"
    import { joinTime, secondsToTime } from "../helpers/time"
    import Slider from "../inputs/Slider.svelte"
    import PanelSection from "../main/PanelSection.svelte"
    import { VideoPlayer } from "../media/video/videoPlayer"
    import { isOutputShown } from "../output/preview/outputState"
    import PreviewOutput from "../output/preview/PreviewOutput.svelte"
    import MediaControls from "../output/tools/MediaControls.svelte"

    // the output with a video, or else the first one so it is clear what is shown
    $: mainOutputs = keysToID($outputs).filter((a) => a.enabled && !a.stageOutput)
    $: output = mainOutputs.find((a) => isVideo(a.out?.background)) || mainOutputs.find((a) => a.active) || mainOutputs[0]
    $: background = isVideo(output?.out?.background) ? output?.out?.background : null
    $: path = background?.path || background?.id || ""

    function isVideo(background: any) {
        return background?.type === "video" || background?.type === "player"
    }

    $: name = background?.name || (background?.path ? removeExtension(getFileName(path)) : "")
    $: isShown = !!background && isOutputShown(output)

    const CODECS = { avc1: "H.264", avc3: "H.264", hvc1: "HEVC", hev1: "HEVC", vp8: "VP8", vp09: "VP9", vp9: "VP9", av01: "AV1", apch: "ProRes 422 HQ", apcn: "ProRes 422", ap4h: "ProRes 4444" }
    $: if (path && background?.type === "video") getMediaInfo(path)
    $: codec = ($media[path]?.info?.codecs || []).map((a) => CODECS[a.split(".")[0]]).find(Boolean) || ""

    $: markers = $videoMarkers[path] || []

    $: goesToNext = background && $showsCache && slideGoesToNext(output?.out?.slide)
    function slideGoesToNext(slide: any) {
        if (!slide?.id || slide.id === "temp") return false
        return !!_show(slide.id).layouts([slide.layout]).ref()[0]?.[slide.index ?? -1]?.data?.actions?.nextAfterMedia
    }

    $: volume = path && $media && $playingVideos ? Math.round(VideoPlayer.getVolume(path) * 100) : 100
    function setVolume(e: any) {
        const value = Number(e.target.value) / 100
        media.update((a) => ({ ...a, [path]: { ...a[path], volume: value } }))
        playingVideos.update((a) => {
            a.forEach((v) => v.path === path && delete v.volume)
            return a
        })
        VideoPlayer.updateVolume(path)
    }
</script>

<PanelSection title="nt.live_video">
    {#if output}
        <div class="screen" class:isShown>
            <PreviewOutput outputId={output.id} />
            {#if isShown}<span class="badge">LIVE</span>{/if}
            {#if background}
                <MediaControls currentOutput={output} outputId={output.id} big />
            {/if}
        </div>
    {/if}

    {#if background}
        <div class="info">
            <p class="name">{name || "—"}{codec ? ` · ${codec}` : ""}</p>

            {#each markers as marker}
                <button class="marker" on:click={() => VideoPlayer.seekTo(path, output.id, marker.time)}>{marker.name} · {joinTime(secondsToTime(Math.floor(marker.time)))}</button>
            {/each}

            {#if goesToNext}<span class="chip">{translateText("nt.then_next_slide")}</span>{/if}

            {#if background.type === "video"}
                <label class="chip">
                    {translateText("media.volume")}
                    <span class="volume"><Slider value={volume} min={0} max={100} step={5} on:input={setVolume} /></span>
                    <span class="value">{volume}%</span>
                </label>
            {/if}
        </div>
    {:else}
        <p class="empty">{translateText("nt.no_live_video")}</p>
    {/if}
</PanelSection>

<style>
    .screen {
        position: relative;
        align-self: center;
        /* keep room for the queue */
        width: min(100%, calc((100vh - 480px) * 16 / 9));
        min-width: 320px;
        margin: 0 auto;

        background-color: black;
        border-radius: 8px;
        overflow: hidden;
        outline: 1px solid var(--border);
    }
    .screen.isShown {
        outline: 2px solid var(--live);
    }
    .badge {
        position: absolute;
        left: 12px;
        top: 12px;
        z-index: 2;
        padding: 3px 8px;

        font-size: 0.8em;
        font-weight: 700;
        color: white;
        background-color: var(--live);
        border-radius: 4px;
    }

    .info {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        padding-top: 10px;
    }
    .name {
        flex: 1;
        min-width: 120px;
        font-weight: 600;
    }

    .chip,
    .marker {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 5px 10px;

        font-family: inherit;
        font-size: 0.9em;
        white-space: nowrap;

        color: var(--text);
        background-color: var(--control);
        border: none;
        border-radius: 6px;
    }
    .marker {
        color: #ffd166;
        cursor: pointer;
    }
    .marker:hover {
        background-color: var(--control-hover);
    }
    .volume {
        display: flex;
        width: 80px;
    }
    .value {
        width: 4ch;
        text-align: end;
        font-variant-numeric: tabular-nums;
    }

    .empty {
        padding-top: 10px;
        color: var(--text-muted);
        text-align: center;
    }
</style>
