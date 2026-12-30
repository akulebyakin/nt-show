<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { clearAudio } from "../../../audio/audioFading"
    import { activeTimers, dictionary, isFadingOut, isTimelinePlaying, media, outLocked, outputCache, outputs, overlayTimers, playingAudio, playingMetronome, special, timelineRecordingAction } from "../../../stores"
    import { getActionKeys } from "../../../utils/keybindings/listener"
    import { translateText } from "../../../utils/language"
    import { simpleMode } from "../../../utils/simpleMode"
    import { presentationControllersKeysDisabled } from "../../../utils/shortcuts"
    import Icon from "../../helpers/Icon.svelte"
    import { getMediaLayerType } from "../../helpers/media"
    import { getActiveOutputs, getOutputContent, isOutCleared } from "../../helpers/output"
    import T from "../../helpers/T.svelte"
    import { clearAll, clearBackground, clearOverlays, clearScene, clearSlide, clearTimers, restoreOutput } from "../clear"
    import { controlledOutputs } from "../mainLock"
    import { clearStageSlide } from "../stageSlide"

    export let autoChange: any
    export let activeClear: any

    $: audioCleared = !Object.keys($playingAudio).length && !$playingMetronome
    $: audioClearedWithoutMics = !Object.values($playingAudio).filter((a) => !a.isMic).length && !$playingMetronome
    $: allCleared = isOutCleared(null, $outputs) && audioClearedWithoutMics
    $: if (allCleared) autoChange = true

    let enableRestore = false
    let restoreTimeout: NodeJS.Timeout | null = null
    $: if ($outputCache) {
        enableRestore = false
        if (restoreTimeout) clearTimeout(restoreTimeout)
        restoreTimeout = setTimeout(() => (enableRestore = true), 1000)
    }
    $: if (!allCleared) {
        enableRestore = false
        outputCache.set(null)
    }

    // ACTIONS

    const clearActions = {
        background: () => clearBackground(),
        slide: () => clearSlide(),
        overlays: () => clearOverlays(),
        audio: () => clearAudio("", { clearPlaylist: true, clearMicrophones: true, commonClear: true }),
        nextTimer: () => clearTimers(),
        scene: () => clearScene()
    }

    function clear(key: string) {
        if ($outLocked && key === "slide") {
            clearStageSlide()
            return
        }
        if ($outLocked || !clearActions[key]) return
        autoChange = true

        clearActions[key]()

        if (key === "nextTimer") key = "next_timer"
        timelineRecordingAction.set({ id: "clear_" + key })
    }

    let dispatch = createEventDispatcher()
    function openPreview(key: string) {
        if (activeClear === key) {
            autoChange = true
            return
        }

        autoChange = false
        dispatch("update", key)
    }

    $: outputContent = getOutputContent("", $outputs)

    $: backgroundCleared = isOutCleared("background", $outputs)
    $: outputId = getActiveOutputs($outputs, true, true, true)[0] || ""
    $: output = $outputs[outputId] || {}
    $: outBackground = output.out?.background || {}
    $: backgroundData = $media[outBackground.path || ""] || {}

    $: isMetronome = $playingMetronome && !Object.keys($playingAudio).length
    $: isTimer = !output.out?.transition && !Object.values($overlayTimers).find((a) => a.outputId === outputId) && Object.keys($activeTimers).length

    // only the text on the stage can be cleared while the main screen is locked
    $: slideCleared = isOutCleared("slide", $controlledOutputs)

    $: effectsCleared = isOutCleared("effects", $outputs, true)
    $: overlayCleared = isOutCleared("overlays", $outputs, true)

    $: slideTimerCleared = [isOutCleared("transition", $outputs), !!$overlayTimers, !!$activeTimers][0]

    $: sceneCleared = isOutCleared("scene", $outputs)

    $: backgroundHidden = outputContent?.type === "pdf" || outputContent?.type === "ppt"
    $: slideHidden = getMediaLayerType(outBackground.path || "", backgroundData) === "foreground" && slideCleared

    // one button for everything in the simple mode
    $: layers = $simpleMode
        ? []
        : [
              { id: "slide", label: "nt.clear_slide", shortcut: "F2", cleared: slideCleared, hidden: slideHidden },
              { id: "background", label: "nt.clear_media", shortcut: "F1", cleared: backgroundCleared, hidden: backgroundHidden },
              { id: "audio", label: "nt.clear_audio", shortcut: "F4", cleared: audioCleared, hidden: false },
              { id: "overlays", label: "nt.clear_overlay", shortcut: "F3", cleared: overlayCleared && effectsCleared, hidden: false }
          ]

    // audio fade out
    let audioIcon = "audio"
    $: if ($isFadingOut) startAudioIcon()
    else audioIcon = isMetronome ? "metronome" : "audio"
    function startAudioIcon() {
        audioIcon = "volume"
        setTimeout(() => {
            if (!$isFadingOut) return
            audioIcon = "volume_down"

            setTimeout(() => {
                if (!$isFadingOut) return
                audioIcon = "volume_off"

                setTimeout(() => {
                    if (!$isFadingOut) return
                    startAudioIcon()
                }, 1000)
            }, 400)
        }, 400)
    }

    $: clearAllKeys = getActionKeys("clear_all", $special)
</script>

<div class="clear" data-title={translateText("guide_description.output_clear", $dictionary)}>
    {#if !sceneCleared}
        <button class="scene" disabled={$outLocked} on:click={() => clear("scene")}>
            <Icon id="scene" size={1.1} white />
            <T id="clear.scene" />
        </button>
    {/if}

    {#if !$simpleMode}
        <p class="label">
            <T id="nt.clear_title" />
            {#if clearAllKeys}<span class="shortcut">{clearAllKeys} — <T id="nt.clear_everything" /></span>{/if}
        </p>
    {/if}

    <div class="buttons">
        {#each layers as { id, label, shortcut, cleared, hidden } (id)}
            {#if !hidden}
                <div class="layer">
                    <button class="clearLayer" class:filled={!cleared} disabled={($outLocked && id !== "slide") || cleared} data-title={cleared ? "" : `${translateText("clear." + id, $dictionary)} <span style="opacity: 0.7;">[${shortcut}]</span>`} on:click={() => clear(id)}>
                        {#if id === "audio" && $isFadingOut}<Icon id={audioIcon} size={0.9} white />{/if}
                        <span>{translateText(label, $dictionary)}</span>
                    </button>

                    <!-- choose which controls to show below -->
                    {#if !allCleared}
                        <button class="tab" class:active={activeClear === id} disabled={cleared} aria-label={translateText(label, $dictionary)} on:click={() => openPreview(id)}></button>
                    {/if}
                </div>
            {/if}
        {/each}

        <div class="layer">
            {#if allCleared && $outputCache && $outputCache?.slide?.type !== "ppt"}
                <button class="clearLayer clearAll" disabled={$outLocked || !enableRestore} data-title={translateText("preview.restore_output", $dictionary)} on:click={restoreOutput}>
                    <Icon id="reset" size={1.1} white />
                </button>
            {:else}
                <button class="clearLayer clearAll all" disabled={$outLocked || allCleared} data-title={`${translateText("clear.all", $dictionary)} <span style="opacity: 0.7;">[esc]</span>`} on:click={() => clearAll(true)}>
                    {#if $isTimelinePlaying}<Icon id="timeline" size={0.9} white />{/if}
                    <span>{translateText($simpleMode ? "nt.simple_clear" : "nt.clear_all", $dictionary)}</span>
                </button>
            {/if}
        </div>
    </div>

    {#if outputContent?.type !== "pdf" && (!slideTimerCleared || isTimer)}
        {@const timerTitle = isTimer ? "actions.stop_timers" : `clear.${Object.keys($overlayTimers).length ? "timer" : "nextTimer"}`}
        <div class="timer">
            <button class="clearLayer filled" disabled={$outLocked} data-title={presentationControllersKeysDisabled() ? "[F5]" : ""} on:click={() => (isTimer ? activeTimers.set([]) : clear("nextTimer"))}>
                <Icon id={isTimer ? "timer" : "clock"} size={0.9} white />
                <span>{translateText(timerTitle, $dictionary)}</span>
            </button>
            <button class="tab" class:active={activeClear === "nextTimer"} aria-label={translateText("preview.nextTimer", $dictionary)} on:click={() => openPreview("nextTimer")}></button>
        </div>
    {/if}
</div>

<style>
    .clear {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .label {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        padding: 0 2px;

        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--text-muted);
    }
    .label .shortcut {
        font-weight: normal;
        letter-spacing: 0;
        text-transform: none;
        opacity: 0.8;
    }

    .buttons {
        display: grid;
        grid-auto-flow: column;
        grid-auto-columns: minmax(0, 1fr);
        gap: 6px;
    }

    .layer,
    .timer {
        display: flex;
        flex-direction: column;
        min-width: 0;
    }

    button {
        font-family: inherit;
        cursor: pointer;
    }
    button:disabled {
        cursor: default;
    }

    .clearLayer,
    .scene {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        width: 100%;
        height: 32px;
        padding: 0 2px;

        font-size: 11.5px;
        white-space: nowrap;
        overflow: hidden;

        background-color: var(--control);
        color: var(--text);
        border: 1px solid var(--border);
        border-radius: var(--radius);
    }
    .clearLayer:not(:disabled):hover,
    .scene:not(:disabled):hover {
        background-color: var(--control-hover);
    }
    .clearLayer:disabled {
        color: var(--text-muted);
        opacity: 0.6;
    }
    .clearLayer.filled,
    .scene {
        font-weight: 600;
        border-color: color-mix(in srgb, var(--text) 32%, var(--primary));
        background-color: var(--control-hover);
    }
    .clearLayer.filled {
        /* something is on the screen in this layer */
        box-shadow: inset 0 -2px 0 var(--live);
    }
    .timer .clearLayer {
        height: 28px;
    }

    .clearLayer.all {
        font-weight: 600;
    }
    .clearLayer.all:not(:disabled) {
        background-color: color-mix(in srgb, var(--live) 24%, var(--primary));
        border-color: color-mix(in srgb, var(--live) 42%, var(--primary));
        color: color-mix(in srgb, var(--live) 35%, var(--text));
    }
    .clearLayer.all:not(:disabled):hover {
        background-color: color-mix(in srgb, var(--live) 34%, var(--primary));
    }

    /* thin line under the button, a larger area is clickable */
    .tab {
        position: relative;
        height: 10px;
        background: none;
        border: none;
    }
    .tab::after {
        content: "";
        position: absolute;
        left: 25%;
        right: 25%;
        top: 4px;
        height: 3px;
        border-radius: 2px;
        background-color: var(--border);
    }
    .tab:not(:disabled):hover::after {
        background-color: var(--text-muted);
    }
    .tab:disabled::after {
        opacity: 0;
    }
    .tab.active::after {
        background-color: var(--secondary);
    }
</style>
