<script lang="ts">
    import { onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import type { MediaStyle } from "../../../../types/Main"
    import { requestMain, sendMain } from "../../../IPC/main"
    import { media, projects, projectTemplates, showsCache } from "../../../stores"
    import { formatBytes } from "../../helpers/bytes"
    import { encodeFilePath, getExtension, getFileName, getMediaInfo } from "../../helpers/media"
    import T from "../../helpers/T.svelte"
    import { dateToString } from "../../helpers/time"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import { changeLibrary, getPlacedName, setPlacedName, type InspectorFile } from "./inspectorData"
    import { formatTime } from "./inspectorTime"

    export let file: InspectorFile
    export let settings: MediaStyle
    export let duration = 0
    export let fps = 0
    export let size = { width: 0, height: 0 }

    let stat: any = {}
    let codecs = ""
    onMount(async () => {
        if (file.path.startsWith("http")) return
        requestMain(Main.FILE_INFO, file.path, (data) => (stat = data?.stat || {}))
        if (file.type === "video") codecs = ((await getMediaInfo(file.path))?.codecs || []).join(", ")
    })

    $: canRename = file.placed?.type === "project" || file.placed?.type === "show"
    $: speed = Number(file.type === "audio" ? settings.tempo : settings.speed) || 1
    $: playedLength = ((settings.toTime || duration) - (settings.fromTime || 0)) / speed

    $: rows = [
        { label: "info.extension", value: getExtension(file.path).toUpperCase() },
        ...(size.width ? [{ label: "inspector.resolution", value: `${size.width} × ${size.height}` }] : []),
        ...(file.type === "video" ? [{ label: "inspector.fps", value: fps || "" }] : []),
        ...(duration ? [{ label: "inspector.length", value: formatTime(duration) }] : []),
        ...(duration && Math.abs(playedLength - duration) > 0.01 ? [{ label: "inspector.played_length", value: formatTime(playedLength) }] : []),
        ...(codecs ? [{ label: "info.codecs", value: codecs }] : []),
        { label: "info.size", value: stat.size ? formatBytes(stat.size) : "" },
        { label: "info.created", value: stat.birthtimeMs ? dateToString(stat.birthtimeMs) : "" },
        { label: "info.modified", value: stat.mtimeMs ? dateToString(stat.mtimeMs) : "" }
    ]

    // THUMBNAIL

    const THUMBNAIL_WIDTH = 320
    $: thumbnail = $media[file.path]?.thumbnail || ""

    export let getVideo: () => HTMLVideoElement | null = () => document.querySelector<HTMLVideoElement>(".inspector .screen video")
    function setThumbnail() {
        const video = getVideo()
        if (!video?.videoWidth) return

        const canvas = document.createElement("canvas")
        canvas.width = THUMBNAIL_WIDTH
        canvas.height = Math.round((THUMBNAIL_WIDTH * video.videoHeight) / video.videoWidth)
        canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height)
        changeLibrary(file.path, { thumbnail: canvas.toDataURL("image/jpeg", 0.75) })
    }
</script>

{#if canRename}
    <MaterialTextInput label="inputs.name" value={getPlacedName(file, [$projects, $projectTemplates, $showsCache])} placeholder={getFileName(file.path)} on:change={(e) => setPlacedName(file, e.detail)} />
{/if}

<div class="path">
    <p>{file.path}</p>
    {#if !file.path.startsWith("http")}
        <MaterialButton icon="folder" title="inspector.show_in_folder" on:click={() => sendMain(Main.OPEN_FOLDER_PATH, file.path)} />
    {/if}
</div>

<div class="table">
    {#each rows as row}
        <p>
            <span class="label"><T id={row.label} /></span>
            <span>{row.value || "—"}</span>
        </p>
    {/each}
</div>

{#if file.type === "video"}
    <h3><T id="inspector.thumbnail" /></h3>
    <div class="thumbnail">
        {#if thumbnail}<img src={thumbnail.startsWith("data:") ? thumbnail : encodeFilePath(thumbnail)} alt="" />{/if}
        <div>
            <MaterialButton variant="outlined" icon="image" on:click={setThumbnail}><T id="inspector.set_thumbnail" /></MaterialButton>
            {#if thumbnail}<MaterialButton icon="reset" on:click={() => changeLibrary(file.path, { thumbnail: undefined })} white><T id="actions.reset" /></MaterialButton>{/if}
        </div>
    </div>
{/if}

<style>
    .path {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 0;
        font-size: 0.85em;
        color: var(--text-muted);
    }
    .path p {
        white-space: normal;
        overflow-wrap: anywhere;
        user-select: text;
    }

    .table p {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        padding: 5px 0;
        border-bottom: 1px solid var(--primary-lighter);
        font-size: 0.9em;
    }
    .label {
        color: var(--text-muted);
    }

    h3 {
        margin: 14px 0 6px;
        font-size: 0.85em;
        color: var(--text-muted);
    }
    .thumbnail {
        display: flex;
        align-items: center;
        gap: 12px;
    }
    .thumbnail img {
        width: 150px;
        border-radius: var(--radius);
    }
</style>
