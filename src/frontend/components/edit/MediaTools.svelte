<script lang="ts">
    import type { TabsObj } from "../../../types/Tabs"
    import type { MediaStyle } from "../../../types/Main"
    import { activeEdit, activeProject, activeShow, media, outputs, projects, projectTemplates, showsCache, styles } from "../../stores"
    import { clone } from "../helpers/array"
    import { getExtension, getMediaType } from "../helpers/media"
    import { setOutput } from "../helpers/output"
    import { getEditedPlace, getOwnSettings, keepPlacedSettings, setOwnSettings } from "../helpers/placedMedia"
    import { resolveSettings } from "../helpers/placedMediaData"
    import T from "../helpers/T.svelte"
    import { removeStore, updateStore } from "../helpers/update"
    import FloatingInputs from "../input/FloatingInputs.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Tabs from "../main/Tabs.svelte"
    import { openInspector } from "../media/inspector/inspectorData"
    import { VideoPlayer } from "../media/video/videoPlayer"
    import { addFilterString } from "./scripts/textStyle"
    import EditValues from "./tools/EditValues.svelte"
    import { setBoxInputValue } from "./values/boxes"
    import { filterSections, mediaBoxes } from "./values/media"

    let tabs: TabsObj = {
        media: { name: "items.media", icon: "image" },
        filters: { name: "edit.filters", icon: "filter" }
        // options: { name: "", icon: "options" },
    }
    let active: string = Object.keys(tabs)[0]

    // update values
    // the preview on the show page has these settings too
    export let isPreview = false
    $: mediaId = (!isPreview && $activeEdit.id) || $activeShow?.id || ""

    // a background that is already added has its own settings
    $: placed = $projects && $projectTemplates && $activeProject !== undefined ? getEditedPlace($activeEdit, $activeShow, mediaId) : null
    $: placedSettings = placed && $showsCache && $styles ? resolveSettings($media[mediaId], getOwnSettings(placed)) : null
    let currentMedia: MediaStyle = {}
    $: currentMedia = placedSettings || $media[mediaId] || {}

    $: mediaType = !isPreview && $activeEdit.type === "camera" ? "camera" : getMediaType(getExtension(mediaId))

    $: mediaSections = clone(mediaBoxes[mediaType]?.sections || {})

    $: isVideo = mediaType === "video"
    $: if (mediaId && isVideo) getVideoDuration()
    function getVideoDuration() {
        VideoPlayer.getDuration(mediaId).then(loaded)

        function loaded(videoDuration: number) {
            if (!videoDuration) return

            const maxSoftLoop = Math.floor(videoDuration / 2)

            setBoxInputValue(mediaSections, "video", "toTime", "value", currentMedia?.toTime || videoDuration)
            setBoxInputValue(mediaSections, "video", "toTime", "default", videoDuration)
            setBoxInputValue(mediaSections, "video", "fromTime", "values", { max: videoDuration })
            setBoxInputValue(mediaSections, "video", "toTime", "values", { max: videoDuration })
            setBoxInputValue(mediaSections, "video", "softLoop", "values", { max: Math.min(50, maxSoftLoop), sliderValues: { max: Math.min(10, maxSoftLoop), step: 0.5 } })
            mediaSections = mediaSections
        }
    }

    function updateMatchingOutputs(modifyFunction: (bg: any) => void) {
        Object.entries($outputs).forEach(([outId, out]) => {
            const bg = out?.out?.background
            if (!bg || (bg.path || bg.id) !== mediaId) return
            // started from a slide or a playlist: not changed from the library
            if (bg.settings) return

            const newBg = clone(bg)
            modifyFunction(newBg)
            setOutput("background", { ...newBg, keepTime: true }, false, outId)
        })
    }

    function reset() {
        let deleteKeys: string[] = ["flipped", "flippedY", "blend", "fit", "speed", "volume", "pitch", "softLoop", "fromTime", "toTime", "videoType", "cropping"]

        // reset
        if (active === "filters") deleteKeys = ["filter"]
        else if (active !== "media") return

        if (placed) {
            const settings = clone(currentMedia)
            deleteKeys.forEach((key) => delete settings[key])
            setOwnSettings(placed, settings)
        } else {
            if (mediaType !== "camera") keepPlacedSettings([mediaId])
            deleteKeys.forEach((key) => removeStore("media", { keys: [mediaId, key] }))

            updateLibraryVideo()
            updateMatchingOutputs((bg) => deleteKeys.forEach((key) => delete bg[key]))
        }

        mediaSections = clone(mediaBoxes[mediaType]?.sections || {})
    }

    function updateLibraryVideo() {
        const playing = VideoPlayer.getPlaying(mediaId)
        if (playing && !playing.settings) VideoPlayer.applySettings(mediaId)
    }

    export function valueChanged(input: any) {
        if (!mediaId) return

        let value = input.value?.id !== undefined ? input.value.id : input.value
        if (input.id === "filter") value = addFilterString(currentMedia?.filter || "", [input.key, value])

        if (placed) {
            const settings: any = clone(currentMedia)
            const [key, subKey] = input.id.split(".")
            settings[key] = subKey ? { ...settings[key], [subKey]: value } : value
            setOwnSettings(placed, settings)
            return
        }

        if (mediaType !== "camera") keepPlacedSettings([mediaId])
        updateStore("media", { keys: [mediaId, ...input.id.split(".")], value })

        updateLibraryVideo()

        // update output filters / cropping
        updateMatchingOutputs((bg) => {
            const parts = input.id.split(".")
            if (parts.length > 1) {
                if (typeof bg[parts[0]] !== "object" || bg[parts[0]] === null) bg[parts[0]] = {}
                bg[parts[0]][parts[1]] = value
            } else {
                bg[input.id] = value
            }
        })
    }

    function valueChanged2(e: any) {
        const input = e.detail

        input.value = input.values.value
        input.input = input.type

        valueChanged(input)
    }
</script>

<div class="main border editTools">
    <Tabs {tabs} bind:active />

    <div class="content">
        {#if mediaType !== "camera"}
            <p class="note"><T id={placed ? "nt.background_settings_here" : "nt.background_settings_new"} /></p>
        {/if}

        {#if active === "media"}
            <EditValues sections={mediaSections} item={currentMedia} on:change={valueChanged2} />
        {:else if active === "filters"}
            <EditValues sections={clone(filterSections)} item={currentMedia} on:change={valueChanged2} />
        {/if}
    </div>

    <FloatingInputs>
        {#if mediaType === "video" || mediaType === "image"}
            <MaterialButton icon="options" title="popup.media_inspector" on:click={() => openInspector([{ path: mediaId, type: mediaType === "video" ? "video" : "image", placed }])} />
        {/if}
        <MaterialButton icon="reset" title="actions.reset" on:click={reset} />
    </FloatingInputs>
</div>

<style>
    .main {
        display: flex;
        flex-direction: column;
        overflow: hidden;
        height: 100%;
    }

    .content {
        height: 100%;
        overflow-y: auto;
        overflow-x: hidden;

        padding-bottom: 50px;
    }

    .note {
        padding: 10px 12px;
        font-size: 0.85em;
        opacity: 0.7;
        white-space: normal;
    }
</style>
