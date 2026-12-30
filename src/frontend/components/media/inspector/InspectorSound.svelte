<script lang="ts">
    import { createEventDispatcher, onMount } from "svelte"
    import type { MediaChannel, MediaStyle } from "../../../../types/Main"
    import { AudioMultichannel } from "../../../audio/audioMultichannel"
    import { AudioPlayer } from "../../../audio/audioPlayer"
    import { special } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { encodeFilePath } from "../../helpers/media"
    import T from "../../helpers/T.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialNumberInput from "../../inputs/MaterialNumberInput.svelte"
    import type { InspectorFile } from "./inspectorData"
    import { MAX_CHANNELS } from "./playback"

    export let file: InspectorFile
    export let settings: MediaStyle

    const dispatch = createEventDispatcher()
    const change = (changes: Partial<MediaStyle>) => dispatch("change", changes)

    // CHANNELS

    let count = Math.max(2, settings.channels?.length || 0)
    let devices: { value: string; label: string }[] = []
    onMount(async () => {
        AudioPlayer.getOutputs().then((a) => (devices = a.map(({ value, label }) => ({ value, label }))))
        count = Math.max(count, await AudioMultichannel.detectFileChannelCount(encodeFilePath(file.path), MAX_CHANNELS))
    })

    $: channels = Array.from({ length: count }, (_, i): MediaChannel => settings.channels?.[i] || {})
    $: hasSolo = channels.some((a) => a.solo)
    const outputOptions = Array.from({ length: MAX_CHANNELS }, (_, i) => ({ value: i.toString(), label: getChannelName(i) }))

    function getChannelName(i: number) {
        const side = i === 0 ? "inspector.left" : i === 1 ? "inspector.right" : ""
        return side ? `${i + 1} (${translateText(side)})` : `${i + 1}`
    }

    function changeChannel(index: number, changes: MediaChannel) {
        change({ channels: channels.map((a, i) => (i === index ? { ...a, ...changes } : a)) })
    }
</script>

<MaterialNumberInput label="media.volume" value={Math.round((settings.volume ?? 1) * 100)} max={125} defaultValue={100} showSlider on:change={(e) => change({ volume: e.detail === 100 ? undefined : e.detail / 100 })} />
<MaterialNumberInput label="media.pitch" value={settings.pitch || 0} min={-12} max={12} defaultValue={0} showSlider sliderValues={{ min: -12, max: 12, step: 1 }} on:change={(e) => change({ pitch: e.detail || undefined })} />

<InputRow>
    <MaterialNumberInput label="inspector.fade_in" value={settings.fadeIn || 0} max={60} step={0.5} defaultValue={0} on:change={(e) => change({ fadeIn: e.detail || undefined })} />
    <MaterialNumberInput label="inspector.fade_out" value={settings.fadeOut || 0} max={60} step={0.5} defaultValue={0} on:change={(e) => change({ fadeOut: e.detail || undefined })} />
</InputRow>

<div class="title">
    <h3><T id="inspector.channels" /></h3>
    {#if settings.channels}<MaterialButton small icon="reset" title="actions.reset" on:click={() => change({ channels: undefined })} white />{/if}
</div>

{#each channels as channel, i}
    <div class="channel" class:silent={channel.muted || (hasSolo && !channel.solo)}>
        <span class="name">{getChannelName(i)}</span>
        <button class:active={channel.muted} aria-pressed={!!channel.muted} data-title={translateText("actions.mute")} on:click={() => changeChannel(i, { muted: !channel.muted })}>M</button>
        <button class:active={channel.solo} aria-pressed={!!channel.solo} data-title={translateText("inspector.solo")} on:click={() => changeChannel(i, { solo: !channel.solo })}>S</button>
        <MaterialNumberInput label="media.volume" value={Math.round((channel.volume ?? 1) * 100)} max={125} step={5} defaultValue={100} on:change={(e) => changeChannel(i, { volume: e.detail / 100 })} />
        <MaterialDropdown label="inspector.channel_output" options={outputOptions} value={(channel.to ?? i).toString()} on:change={(e) => changeChannel(i, { to: Number(e.detail) })} />
    </div>
{/each}

{#if devices.length}
    <h3 class="separate"><T id="inspector.preview_sound" /></h3>
    <MaterialDropdown label="inspector.preview_output" options={[{ value: "", label: translateText("example.default") }, ...devices]} value={$special.ntInspectorOutput || ""} on:change={(e) => special.update((a) => ({ ...a, ntInspectorOutput: e.detail }))} />
{/if}

<style>
    .title {
        display: flex;
        align-items: center;
        justify-content: space-between;
        min-height: 32px;
        margin-top: 8px;
    }
    h3 {
        font-size: 0.85em;
        color: var(--text-muted);
    }
    .separate {
        margin: 16px 0 6px;
    }

    .channel {
        display: grid;
        grid-template-columns: 88px 28px 28px minmax(0, 1fr) minmax(0, 1fr);
        align-items: center;
        gap: 5px;
        margin-bottom: 5px;
    }
    .name {
        font-size: 0.85em;
    }
    .silent .name {
        opacity: 0.5;
    }
    .channel > button {
        height: 28px;
        padding: 0;
        font-family: inherit;
        font-weight: 600;
        color: var(--text);
        background-color: var(--control);
        border: none;
        border-radius: var(--radius);
        cursor: pointer;
    }
    .channel > button:hover {
        background-color: var(--control-hover);
    }
    .channel > button.active,
    .channel > button.active:hover {
        color: var(--accent-fill-text);
        background-color: var(--accent-fill);
    }
</style>
