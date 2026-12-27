<!-- NT Show: the videos of the open playlist, click to play -->

<script lang="ts">
    import { activeProject, media, outLocked, outputs, projects, shows, showsCache, styles } from "../../stores"
    import { translateText } from "../../utils/language"
    import { doesMediaExist, encodeFilePath, getFileName, getMediaLayerType, getMediaStyle, getVideoDuration, loadThumbnail, locateMediaFile, removeExtension } from "../helpers/media"
    import { getFirstActiveOutput, setOutput } from "../helpers/output"
    import { loadShows } from "../helpers/setShow"
    import { joinTime, secondsToTime } from "../helpers/time"
    import PanelSection from "../main/PanelSection.svelte"
    import { clearSlide } from "../output/clear"
    import { getPlacedRepeat } from "../media/video/videoRepeatData"

    type QueueVideo = { path: string; name: string; from: string; loop?: boolean; repeat: boolean | null; muted?: boolean; isBackground: boolean }

    $: projectItems = $projects[$activeProject || ""]?.shows || []

    // videos inside songs and presentations are listed too, so their shows have to be loaded
    $: showIds = projectItems.filter((a) => (a.type || "show") === "show" && $shows[a.id]).map((a) => a.id)
    $: loadShows(showIds)

    $: queue = getVideos(projectItems, $showsCache)
    function getVideos(items: typeof projectItems, cache: typeof $showsCache) {
        const videos = new Map<string, QueueVideo>()

        items.forEach((item) => {
            if (item.type === "video") {
                if (!videos.has(item.id)) videos.set(item.id, { path: item.id, name: item.name || removeExtension(getFileName(item.id)), from: "", loop: item.loop, repeat: getPlacedRepeat(item, true), muted: item.muted, isBackground: false })
                return
            }
            if (item.type && item.type !== "show") return

            const show = cache[item.id]
            Object.values(show?.media || {}).forEach((a) => {
                if (a.type !== "video" || !a.path || videos.has(a.path)) return
                videos.set(a.path, { path: a.path, name: removeExtension(getFileName(a.path)), from: show.name, loop: a.loop !== false, repeat: getPlacedRepeat(a), muted: a.muted !== false, isBackground: true })
            })
        })

        return [...videos.values()]
    }

    // file state, thumbnail and length
    let details: { [path: string]: { exists: boolean; thumbnail: string; duration: number } } = {}
    $: queue.forEach(({ path }) => loadDetails(path))
    const loading = new Set<string>()
    async function loadDetails(path: string) {
        if (loading.has(path)) return
        loading.add(path)

        const file = (await locateMediaFile(path))?.path || path
        const exists = await doesMediaExist(file)
        const thumbnail = exists ? await loadThumbnail(file) : ""
        const duration = exists ? await getVideoDuration(file) : 0
        details = { ...details, [path]: { exists, thumbnail, duration } }
    }

    $: playing = Object.values($outputs).flatMap((a) => (a.enabled && a.out?.background ? [a.out.background.path || a.out.background.id || ""] : []))

    function play(video: QueueVideo) {
        if ($outLocked) return

        const data = $media[video.path]
        const type = getMediaLayerType(video.path, data || null)
        const isBackground = type ? type === "background" : video.isBackground
        const loop = video.loop ?? isBackground
        const isStandalone = type === "foreground" || (!isBackground && !loop)
        if (isStandalone) clearSlide(true)

        const style = getMediaStyle(data, $styles[getFirstActiveOutput()?.style || ""])
        setOutput("background", { type: "video", path: video.path, name: video.name, loop, repeat: video.repeat, muted: video.muted ?? isBackground, ...style, fit: data?.fit || "", isStandalone })
    }
</script>

<PanelSection title="nt.video_queue">
    {#if queue.length}
        <div class="grid">
            {#each queue as video (video.path)}
                {@const file = details[video.path]}
                {@const isPlaying = playing.includes(video.path)}

                <button class:isPlaying disabled={$outLocked || file?.exists === false} data-title={video.path} on:click={() => play(video)}>
                    <span class="thumbnail"
                        >{#if file?.thumbnail}<img src={encodeFilePath(file.thumbnail)} alt="" draggable="false" />{/if}</span
                    >
                    <span class="name">{video.name}</span>
                    <span class="details">
                        <span>{file?.duration ? joinTime(secondsToTime(Math.floor(file.duration))) : "–"}</span>
                        {#if video.from}<span class="from">{video.from}</span>{/if}
                        {#if file}
                            <span class="state" class:live={isPlaying} class:missing={!file.exists}>{translateText(!file.exists ? "nt.video_missing" : isPlaying ? "nt.output_live" : "nt.video_ready")}</span>
                        {/if}
                    </span>
                </button>
            {/each}
        </div>
    {:else}
        <p class="empty">{translateText($activeProject ? "nt.no_videos" : "nt.no_playlist_open")}</p>
    {/if}
</PanelSection>

<style>
    .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
        gap: 12px;
    }

    button {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
        padding: 8px;

        font-family: inherit;
        font-size: inherit;
        text-align: start;

        color: var(--text);
        background-color: var(--primary);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        cursor: pointer;
    }
    button:hover:not(:disabled) {
        background-color: var(--control-hover);
    }
    button:disabled {
        cursor: default;
        opacity: 0.6;
    }
    button.isPlaying {
        border-color: var(--live);
    }

    .thumbnail {
        display: flex;
        width: 100%;
        aspect-ratio: 16 / 9;
        background-color: black;
        border-radius: var(--radius);
        overflow: hidden;
    }
    img {
        width: 100%;
        height: 100%;
        object-fit: cover;
    }

    .name,
    .from {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .name {
        width: 100%;
        font-weight: 500;
    }
    .details {
        display: flex;
        gap: 8px;
        width: 100%;
        font-size: 0.85em;
        color: var(--text-muted);
    }
    .from {
        flex: 1;
    }
    .state {
        margin-inline-start: auto;
        white-space: nowrap;
        color: #5fd38a;
    }
    .state.live,
    .state.missing {
        color: #ff6b61;
    }

    .empty {
        color: var(--text-muted);
    }
</style>
