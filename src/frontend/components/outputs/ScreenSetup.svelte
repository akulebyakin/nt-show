<!-- NT Show: the settings of one output that are changed most: its display and what is on it -->

<script lang="ts">
    import type { Output } from "../../../types/Output"
    import { activeStage, outputs, stageShows, styles } from "../../stores"
    import { translateText } from "../../utils/language"
    import { openViewMode } from "../../utils/viewModes"
    import Icon from "../helpers/Icon.svelte"
    import MaterialDropdown from "../inputs/MaterialDropdown.svelte"
    import { findDisplay, findOverlap, type ConnectedDisplay } from "./screenModeData"
    import { createModeMacro, getModes, getOutputLayers, hasBlurFill, NO_DISPLAY, setBlurFill, setOutputDisplay, setOutputLayer, setScreenMode } from "./screenModes"

    export let output: Output & { id: string }
    export let displays: ConnectedDisplay[] = []

    // DISPLAY

    $: display = findDisplay(output, displays)
    $: overlap = findOverlap(output.id, $outputs, displays)
    $: displayOptions = [
        ...displays.map((a, i) => ({
            value: a.id.toString(),
            label: `${i + 1}. ${a.label || translateText("nt.display")} · ${a.bounds.width}×${a.bounds.height}${a.internal ? ` (${translateText("nt.display_internal")})` : ""}`
        })),
        { value: NO_DISPLAY, label: translateText("nt.display_none") }
    ]

    function changeDisplay(e: CustomEvent) {
        setOutputDisplay(output.id, displays.find((a) => a.id.toString() === e.detail) || null)
    }

    // CONTENT

    const layerIds = ["background", "slide", "overlays"]
    $: layers = getOutputLayers(output.style, $styles)
    $: blurFill = hasBlurFill(output.style, $styles)

    $: modeOptions = getModes($stageShows).map((a) => ({ value: a.id, label: a.name }))

    function editMode() {
        activeStage.set({ id: output.stageOutput || "", items: [] })
        openViewMode("stage")
    }
</script>

<div class="setup">
    <MaterialDropdown label="nt.display" options={displayOptions} value={output.invisible ? NO_DISPLAY : display?.id.toString() || ""} disabled={output.boundsLocked} on:change={changeDisplay} />
    {#if overlap}
        <p class="warning">{translateText("nt.display_shared")} «{overlap.name}»</p>
    {/if}

    {#if output.stageOutput}
        <MaterialDropdown label="nt.screen_shows" options={modeOptions} value={output.stageOutput} on:change={(e) => setScreenMode(output.id, e.detail)} />
        <div class="row">
            <button on:click={editMode}><Icon id="edit" size={0.8} white />{translateText("nt.edit_mode")}</button>
            <button data-title={translateText("nt.mode_macro_hint")} on:click={() => createModeMacro(output.stageOutput || "")}><Icon id="add" size={0.8} white />{translateText("nt.mode_macro")}</button>
        </div>
    {:else}
        <div class="row" role="group" aria-label={translateText("nt.screen_shows")}>
            <span>{translateText("nt.screen_shows")}</span>
            {#each layerIds as id}
                {@const isOn = layers.includes(id)}
                <button class="layer" class:isOn aria-pressed={isOn} on:click={() => setOutputLayer(output.id, id, !isOn)}>
                    <Icon id={isOn ? "check" : "remove"} size={0.7} white />{translateText(`nt.layer_${id}`)}
                </button>
            {/each}
        </div>
        <div class="row" role="group" aria-label={translateText("nt.empty_edges")}>
            <span>{translateText("nt.empty_edges")}</span>
            <button class="layer" class:isOn={blurFill} aria-pressed={blurFill} data-title={translateText("nt.blur_fill_hint")} on:click={() => setBlurFill(output.id, !blurFill)}>
                <Icon id={blurFill ? "check" : "remove"} size={0.7} white />{translateText("nt.blur_fill")}
            </button>
        </div>
    {/if}
</div>

<style>
    .setup {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
    }
    .row span {
        margin-inline-end: 4px;
        font-size: 0.92em;
        color: var(--text-muted);
    }

    button {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 6px 10px;

        font-family: inherit;
        font-size: 0.92em;

        color: var(--text);
        background-color: var(--control);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        cursor: pointer;
    }
    button:hover {
        background-color: var(--control-hover);
    }
    .layer {
        opacity: 0.6;
    }
    .layer.isOn {
        border-color: var(--secondary);
        opacity: 1;
    }

    .warning {
        font-size: 0.92em;
        white-space: normal;
        color: #ffb340;
    }
</style>
