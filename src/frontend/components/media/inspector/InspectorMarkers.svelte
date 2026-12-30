<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { MediaMarker } from "../../../../types/Show"
    import { actions, videoMarkers } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { keysToID, sortByName } from "../../helpers/array"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialNumberInput from "../../inputs/MaterialNumberInput.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import { MARKER_COLORS, setMarkers } from "./inspectorData"

    export let path: string
    export let time = 0
    export let duration = 0

    const dispatch = createEventDispatcher()

    $: markers = $videoMarkers[path] || []
    $: actionOptions = sortByName(keysToID($actions)).map((a: any) => ({ value: a.id, label: a.name || translateText("main.unnamed") }))

    const round = (value: number) => Math.round(value * 100) / 100

    function add(copy: Partial<MediaMarker> = {}) {
        setMarkers(path, [...markers, { name: "", color: MARKER_COLORS[markers.length % MARKER_COLORS.length], ...copy, time: round(time) }])
    }
    function update(index: number, changes: Partial<MediaMarker>) {
        setMarkers(
            path,
            markers.map((a, i) => (i === index ? { ...a, ...changes } : a))
        )
    }
    function nextColor(marker: MediaMarker) {
        return MARKER_COLORS[(MARKER_COLORS.indexOf(marker.color || "") + 1) % MARKER_COLORS.length]
    }
</script>

<MaterialButton variant="outlined" icon="add" style="width: 100%;" on:click={() => add()}><T id="inspector.add_marker" /></MaterialButton>

{#if !markers.length}
    <p class="hint"><T id="inspector.markers_tip" /></p>
{/if}

{#each markers as marker, i}
    <div class="marker">
        <div class="row">
            <button class="color" style="background-color: {marker.color || MARKER_COLORS[0]};" aria-label={translateText("inspector.marker_color")} data-title={translateText("inspector.marker_color")} on:click={() => update(i, { color: nextColor(marker) })} />
            <MaterialTextInput label="inputs.name" value={marker.name} on:change={(e) => update(i, { name: e.detail })} />
            <span class="time"><MaterialNumberInput label="inspector.marker_time" value={marker.time} max={duration || null} step={0.1} on:change={(e) => update(i, { time: round(e.detail) })} /></span>
        </div>
        <div class="row">
            <MaterialDropdown label="inspector.marker_action" options={actionOptions} disabled={!actionOptions.length} value={marker.action || ""} allowEmpty on:change={(e) => update(i, { action: e.detail || undefined })} />
            <MaterialButton icon="play" title="inspector.marker_go" on:click={() => dispatch("seek", marker.time)} white />
            <MaterialButton icon="timeMarker" title="inspector.marker_move" on:click={() => update(i, { time: round(time) })} white />
            <MaterialButton icon="duplicate" title="inspector.marker_copy" on:click={() => add(marker)} white />
            <MaterialButton
                icon="delete"
                title="actions.delete"
                on:click={() =>
                    setMarkers(
                        path,
                        markers.filter((_, index) => index !== i)
                    )}
                white
            />
        </div>
    </div>
{/each}

{#if markers.length && !actionOptions.length}
    <p class="hint"><T id="inspector.no_macros" /></p>
{/if}

<style>
    .hint {
        padding: 10px 0;
        font-size: 0.85em;
        color: var(--text-muted);
        white-space: normal;
    }

    .marker {
        display: flex;
        flex-direction: column;
        gap: 5px;
        margin-top: 8px;
        padding: 8px;
        background-color: var(--primary);
        border-radius: var(--radius);
    }
    .row {
        display: flex;
        align-items: center;
        gap: 5px;
    }
    .time {
        flex: 0 0 130px;
    }
    .color {
        flex: 0 0 18px;
        height: 18px;
        padding: 0;
        border: none;
        border-radius: 50%;
        cursor: pointer;
    }
</style>
