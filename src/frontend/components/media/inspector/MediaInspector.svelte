<!-- NT Show: everything about one video, picture or sound in one window, like the inspector in ProPresenter -->

<script lang="ts">
    import { onDestroy } from "svelte"
    import type { MediaStyle } from "../../../../types/Main"
    import type { TabsObj } from "../../../../types/Tabs"
    import { media, popupData, projects, projectTemplates, showsCache, styles, videoMarkers } from "../../../stores"
    import T from "../../helpers/T.svelte"
    import { getFileName } from "../../helpers/media"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import Tabs from "../../main/Tabs.svelte"
    import { changeSettings, getPlacedName, getSettings, type InspectorFile } from "./inspectorData"
    import InspectorEffects from "./InspectorEffects.svelte"
    import InspectorInfo from "./InspectorInfo.svelte"
    import InspectorMarkers from "./InspectorMarkers.svelte"
    import InspectorPreview from "./InspectorPreview.svelte"
    import InspectorProperties from "./InspectorProperties.svelte"
    import InspectorSound from "./InspectorSound.svelte"
    import InspectorTransition from "./InspectorTransition.svelte"

    const files: InspectorFile[] = $popupData.files || []
    onDestroy(() => popupData.set({}))

    let index = 0
    $: file = files[index]
    $: fileOptions = files.map((a, i) => ({ value: i.toString(), label: getPlacedName(a) || getFileName(a.path) }))

    let settings: MediaStyle = {}
    $: if (file) settings = getSettings(file, [$media, $projects, $projectTemplates, $showsCache, $styles])

    function change(changes: Partial<MediaStyle>) {
        changeSettings(file, changes)
    }

    // PLAYHEAD

    let time = 0
    let duration = 0
    let fps = 0
    let element: HTMLVideoElement | HTMLAudioElement | null = null
    let size = { width: 0, height: 0 }

    function seek(newTime: number) {
        if (element) element.currentTime = Math.min(duration, Math.max(0, newTime))
    }

    // TABS

    let active = "properties"
    $: isTimed = file?.type !== "image"
    let tabs: TabsObj = {}
    $: tabs = {
        info: { name: "inspector.info", icon: "info" },
        properties: { name: "inspector.properties", icon: "options" },
        ...(file?.type !== "audio" ? { transition: { name: "popup.transition", icon: "transition" }, effects: { name: "edit.filters", icon: "filter" } } : {}),
        ...(isTimed ? { sound: { name: "inspector.sound", icon: "volume" }, markers: { name: "inspector.markers", icon: "timeMarker" } } : {})
    }
    $: if (!tabs[active]) active = "properties"
</script>

{#if file}
    <div class="inspector">
        <div class="preview">
            {#if files.length > 1}
                <MaterialDropdown label="inspector.file" options={fileOptions} value={index.toString()} on:change={(e) => (index = Number(e.detail))} />
            {/if}

            {#key index}
                <InspectorPreview {file} {settings} markers={$videoMarkers[file.path] || []} bind:time bind:duration bind:fps bind:element bind:size on:change={(e) => change(e.detail)} />
            {/key}

            <p class="note"><T id={file.type === "audio" ? "inspector.note_audio" : file.placed ? "nt.background_settings_here" : "nt.background_settings_new"} /></p>
        </div>

        <div class="settings">
            <Tabs {tabs} bind:active />

            {#key index}
                <div class="content">
                    {#if active === "info"}
                        <InspectorInfo {file} {duration} {fps} {size} {settings} />
                    {:else if active === "transition"}
                        <InspectorTransition {settings} on:change={(e) => change(e.detail)} />
                    {:else if active === "effects"}
                        <InspectorEffects {settings} on:change={(e) => change(e.detail)} />
                    {:else if active === "sound"}
                        <InspectorSound {file} {settings} on:change={(e) => change(e.detail)} />
                    {:else if active === "markers"}
                        <InspectorMarkers path={file.path} {time} {duration} on:seek={(e) => seek(e.detail)} />
                    {:else}
                        <InspectorProperties {file} {settings} {duration} on:change={(e) => change(e.detail)} />
                    {/if}
                </div>
            {/key}
        </div>
    </div>
{/if}

<style>
    /* two columns need more room than other popups */
    :global(div.popup.popup:has(.inspector)) {
        padding: 20px;
    }

    .inspector {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: 16px;
        width: min(1180px, 88vw);
        height: min(680px, 72vh);
    }

    .preview {
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-height: 0;
        overflow-x: hidden;
        overflow-y: auto;
    }

    .settings {
        display: flex;
        flex-direction: column;
        min-height: 0;
        background-color: var(--primary-darker);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        overflow: hidden;
    }
    /* six tabs in one row, also in Russian */
    .settings :global(.tabs button) {
        gap: 5px;
        padding-inline: 4px;
        font-size: 0.8em;
    }
    .content {
        flex: 1;
        padding: 10px;
        overflow-x: hidden;
        overflow-y: auto;
    }

    .note {
        font-size: 0.8em;
        color: var(--text-muted);
        white-space: normal;
    }
</style>
