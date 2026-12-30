<!-- NT Show: scenes and brightness of the lights in Lightkey -->

<script lang="ts">
    import { activePopup, popupData, special } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { getAccess } from "../../../utils/profile"
    import Icon from "../../helpers/Icon.svelte"
    import { activeScenes, brightness, isBlackout, runScene, setBlackout, setBrightness } from "../../light/light"
    import { manualLight } from "../../light/lightAuto"
    import { getLightSettings } from "../../light/lightData"
    import PanelSection from "../../main/PanelSection.svelte"

    // the same people who can use macros
    const profile = getAccess("actions")
    const readOnly = profile.global === "read"

    $: settings = getLightSettings($special.lightkey)

    function setUp() {
        popupData.set({})
        activePopup.set("lightkey")
    }

    // the space key should change slide, not press the button again
    const blur = (e: Event) => (e.currentTarget as HTMLElement | null)?.blur()

    function clickScene(e: MouseEvent, id: string) {
        blur(e)
        runScene(id, !$activeScenes.includes(id))
    }

    function clickManual(e: MouseEvent) {
        blur(e)
        manualLight.set(!$manualLight)
    }

    function clickBlackout(e: MouseEvent) {
        blur(e)
        setBlackout(!$isBlackout)
    }
</script>

{#if profile.global !== "none"}
    <PanelSection id="lights" title="nt.light">
        <button slot="actions" class="setup" disabled={readOnly} data-title={translateText("nt.light_set_up")} on:click={setUp}>
            <Icon id="settings" size={0.9} white />
        </button>

        {#if settings.host}
            <button class="scene manual" class:active={$manualLight} aria-pressed={$manualLight} data-title={translateText($manualLight ? "nt.light_manual_on_tip" : "nt.light_manual_off_tip")} on:click={clickManual}>
                <Icon id="hand" size={0.9} white />
                <span class="name">{translateText("nt.light_manual")}</span>
            </button>

            {#if settings.scenes.length}
                <div class="list">
                    {#each settings.scenes as scene (scene.id)}
                        <button class="scene" class:active={$activeScenes.includes(scene.id)} aria-pressed={$activeScenes.includes(scene.id)} data-title={scene.name} on:click={(e) => clickScene(e, scene.id)}>
                            <Icon id="light" size={0.9} white />
                            <span class="name">{scene.name}</span>
                        </button>
                    {/each}
                </div>
            {:else}
                <button class="empty" disabled={readOnly} on:click={setUp}>{translateText("nt.light_add_scenes")}</button>
            {/if}

            <div class="level">
                <input type="range" min="0" max="100" aria-label={translateText("nt.light_brightness")} data-title={translateText("nt.light_brightness")} style="--level: {$brightness * 100}%;" class:off={$isBlackout} value={Math.round($brightness * 100)} on:input={(e) => setBrightness(Number(e.currentTarget.value) / 100)} on:change={blur} />
                <span class="percent">{$isBlackout ? 0 : Math.round($brightness * 100)}%</span>
                <button class="blackout" class:on={$isBlackout} aria-pressed={$isBlackout} data-title={translateText("nt.light_blackout_tip")} on:click={clickBlackout}>{translateText("nt.light_blackout")}</button>
            </div>
        {:else}
            <button class="empty" disabled={readOnly} on:click={setUp}>{translateText("nt.light_connect")}</button>
        {/if}
    </PanelSection>
{/if}

<style>
    button {
        font-family: inherit;
        color: inherit;
        cursor: pointer;
    }
    button:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .setup {
        display: flex;
        padding: 2px;
        background: none;
        border: none;
        border-radius: 4px;
    }
    .setup:not(:disabled):hover {
        background-color: var(--hover);
    }

    .list {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
        gap: 6px;
    }

    .scene {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        min-height: 34px;
        padding: 0 10px;

        font-size: 13px;
        text-align: start;
        background-color: var(--control);
        border: 1px solid transparent;
        border-radius: var(--radius);
    }
    .scene:hover {
        background-color: var(--focus);
    }
    .scene.active {
        background-color: var(--selected);
        border-color: var(--secondary);
    }
    .name {
        flex: 1;
        min-width: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .level {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 13px;
    }
    input[type="range"] {
        flex: 1;
        min-width: 0;
        height: 4px;
        appearance: none;
        cursor: pointer;
        border-radius: 2px;
        background: linear-gradient(to right, var(--secondary) var(--level), var(--focus) var(--level));
    }
    input[type="range"].off {
        opacity: 0.4;
    }
    input[type="range"]::-webkit-slider-thumb {
        appearance: none;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background-color: var(--text);
    }
    .percent {
        width: 38px;
        text-align: end;
        font-variant-numeric: tabular-nums;
        color: var(--text-muted);
    }
    .blackout {
        min-height: 28px;
        padding: 0 10px;
        font-size: 13px;
        background-color: var(--control);
        border: none;
        border-radius: var(--radius);
    }
    .blackout:hover {
        background-color: var(--focus);
    }
    .blackout.on {
        background-color: #ff453a;
        color: white;
    }

    .empty {
        padding: 10px;
        font-size: 12px;
        color: var(--text-muted);
        background: none;
        border: 1px dashed var(--border);
        border-radius: var(--radius);
    }
    .empty:not(:disabled):hover {
        background-color: var(--hover);
    }
</style>
