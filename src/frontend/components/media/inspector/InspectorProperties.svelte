<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { MediaStyle } from "../../../../types/Main"
    import { media, projects, projectTemplates, showsCache, special } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import { mediaFitOptions } from "../../edit/values/boxes"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialNumberInput from "../../inputs/MaterialNumberInput.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import { getPlayMode, setPlayMode, type InspectorFile, type PlayMode } from "./inspectorData"
    import { END_BEHAVIORS, getRotation, POSITIONS } from "./playback"

    export let file: InspectorFile
    export let settings: MediaStyle
    export let duration = 0

    const dispatch = createEventDispatcher()
    const change = (changes: Partial<MediaStyle>) => dispatch("change", changes)

    const isAudio = file.type === "audio"
    const isVideo = file.type === "video"
    const isImage = file.type === "image"

    const options = (prefix: string, values: string[]) => values.map((value) => ({ value, label: translateText(`inspector.${prefix}_${value || "default"}`) }))

    // PLAYBACK

    $: mode = getPlayMode(file, settings, [$media, $projects, $projectTemplates, $showsCache, $special.backgroundVideoEnd])
    const modes: PlayMode[] = isAudio ? ["stop", "loop", "next"] : ["stop", "loop", "count", "time"]
    // a slide or a style has no place to store this
    $: canChangeMode = !file.placed || file.placed.type === "project" || file.placed.type === "show"

    const speedKey = isAudio ? "tempo" : "speed"
    const number = (value: any, fallback = 0) => (Number.isFinite(Number(value)) && value !== "" && value !== undefined ? Number(value) : fallback)

    $: maxSoftLoop = Math.min(50, Math.floor(duration / 2)) || 50

    // PLACE

    const fits = [{ value: "", label: translateText("themes.default") }, ...mediaFitOptions.map((a) => ({ ...a, label: translateText(a.label) }))]
    const layers = [
        { value: "", label: translateText("example.default") },
        { value: "background", label: translateText("preview.backdrop") },
        { value: "foreground", label: translateText("preview.standalone") }
    ]
    const audioTypes = [
        { value: "", label: translateText("example.default") },
        { value: "music", label: translateText("audio.type_music") },
        { value: "effect", label: translateText("audio.type_effect") }
    ]
    const rotations = [0, 90, 180, 270].map((a) => ({ value: a.toString(), label: `${a}°` }))
    const sides = ["top", "right", "bottom", "left"] as const

    function crop(side: (typeof sides)[number], value: number) {
        change({ cropping: { ...settings.cropping, [side]: value } })
    }
</script>

{#if !isImage}
    <h3><T id="inspector.playback" /></h3>
    {#if canChangeMode}
        <MaterialDropdown label="inspector.mode" options={options("mode", modes)} value={mode} on:change={(e) => setPlayMode(file, e.detail)} />
    {/if}
    {#if mode === "count"}
        <MaterialNumberInput label="inspector.play_count" value={settings.playCount || 2} min={1} max={999} on:change={(e) => change({ playCount: Math.max(1, Math.round(e.detail)) })} />
    {:else if mode === "time"}
        <MaterialNumberInput label="inspector.play_time" value={settings.playTime || 60} min={1} max={86400} on:change={(e) => change({ playTime: Math.max(1, e.detail) })} />
    {/if}
    {#if isVideo && mode !== "stop"}
        <MaterialNumberInput label="media.soft_loop (s)" value={settings.softLoop || 0} max={maxSoftLoop} step={0.5} defaultValue={0} on:change={(e) => change({ softLoop: e.detail || undefined })} />
    {/if}
{/if}

{#if isImage}
    <h3><T id="inspector.playback" /></h3>
    <MaterialNumberInput label="inspector.picture_duration" value={settings.duration || 0} max={86400} defaultValue={0} on:change={(e) => change({ duration: e.detail || undefined })} />
{/if}

{#if (isVideo && mode !== "loop") || (isImage && settings.duration)}
    <MaterialDropdown label="inspector.end" options={options("end", ["", ...END_BEHAVIORS.filter((a) => isVideo || a !== "hold")])} value={settings.endBehavior || ""} defaultValue="" on:change={(e) => change({ endBehavior: e.detail || undefined })} />
{/if}

{#if isVideo}
    <MaterialDropdown label="inspector.retrigger" options={options("retrigger", ["", "always", "never"])} value={settings.retrigger || ""} defaultValue="" on:change={(e) => change({ retrigger: e.detail || undefined })} />
{/if}

{#if !isImage}
    <InputRow>
        <MaterialNumberInput label="inspector.delay" value={settings.delay || 0} max={3600} step={0.5} defaultValue={0} on:change={(e) => change({ delay: e.detail || undefined })} />
        <MaterialNumberInput label="inspector.speed" value={Math.round(number(settings[speedKey], 1) * 100)} min={isAudio ? 50 : 20} max={400} step={5} defaultValue={100} on:change={(e) => change({ [speedKey]: e.detail === 100 ? undefined : e.detail / 100 })} />
    </InputRow>
{/if}

{#if isAudio}
    <MaterialDropdown label="clock.type" options={audioTypes} value={settings.audioType || ""} defaultValue="" on:change={(e) => change({ audioType: e.detail || undefined })} />
{:else}
    <h3><T id="inspector.place" /></h3>
    <MaterialDropdown label="clock.type" options={layers} value={settings.videoType || ""} defaultValue="" on:change={(e) => change({ videoType: e.detail || undefined })} />

    <div class="place">
        <div class="fields">
            <MaterialDropdown label="media.fit" options={fits} value={settings.fit || ""} defaultValue="" on:change={(e) => change({ fit: e.detail || undefined })} />
            <MaterialDropdown label="inspector.rotation" options={rotations} value={getRotation(settings).toString()} defaultValue="0" on:change={(e) => change({ rotation: Number(e.detail) || undefined })} />
        </div>

        <div class="positions" role="group" aria-label={translateText("inspector.position")} data-title={translateText("inspector.position")}>
            {#each POSITIONS as position, i}
                <button class:active={(settings.fitPosition || "") === position} aria-label="{translateText('inspector.position')} {i + 1}" on:click={() => change({ fitPosition: position || undefined })}><span /></button>
            {/each}
        </div>
    </div>

    <MaterialToggleSwitch label="media.flip_horizontally" checked={!!settings.flipped} defaultValue={false} on:change={(e) => change({ flipped: e.detail || undefined })} />
    <MaterialToggleSwitch label="media.flip_vertically" checked={!!settings.flippedY} defaultValue={false} on:change={(e) => change({ flippedY: e.detail || undefined })} />

    <h3><Icon id="cropping" size={0.9} white /><T id="edit.cropping" /></h3>
    <div class="crop">
        {#each sides as side}
            <MaterialNumberInput label="screen.{side}" value={settings.cropping?.[side] || 0} max={10000} step={5} defaultValue={0} on:change={(e) => crop(side, e.detail)} />
        {/each}
    </div>
{/if}

<style>
    h3 {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 14px 0 6px;
        font-size: 0.85em;
        color: var(--text-muted);
    }
    h3:first-child {
        margin-top: 0;
    }

    .place {
        display: flex;
        align-items: stretch;
        gap: 10px;
    }
    .fields {
        flex: 1;
        min-width: 0;
    }

    .positions {
        display: grid;
        grid-template-columns: repeat(3, 30px);
        gap: 2px;
        align-content: center;
    }
    .positions button {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 30px;
        padding: 0;
        background-color: var(--control);
        border: none;
        border-radius: var(--radius);
        cursor: pointer;
    }
    .positions button:hover {
        background-color: var(--control-hover);
    }
    .positions span {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background-color: var(--text-muted);
    }
    .positions .active,
    .positions .active:hover {
        background-color: var(--accent-fill);
    }
    .positions .active span {
        background-color: var(--accent-fill-text);
    }

    .crop {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0 5px;
    }
</style>
