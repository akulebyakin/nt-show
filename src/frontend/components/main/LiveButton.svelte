<!-- Turns the output windows on/off, and shows for how long they have been on -->

<script lang="ts">
    import { onDestroy } from "svelte"
    import { slide } from "svelte/transition"
    import { activePage, dictionary, liveSince, outputDisplay, outputs, settingsTab } from "../../stores"
    import { translateText } from "../../utils/language"
    import { simpleMode, startPresentation } from "../../utils/simpleMode"
    import { toggleOutputs } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import Button from "../inputs/Button.svelte"
    import { formatDuration } from "../outputs/duration"

    $: physicalOutputWindows = Object.values($outputs).filter((a) => a.enabled && !a.invisible)

    let confirm = false
    let disableClick = false
    let cancelConfirmTimeout: NodeJS.Timeout | null = null
    function toggleOutput(e: any) {
        if (cancelConfirmTimeout) clearTimeout(cancelConfirmTimeout)

        const forceKey = e.ctrlKey || e.metaKey

        if (!$outputDisplay || confirm) {
            if (confirm) {
                // prevent displaying just after close
                disableClick = true
                setTimeout(() => (disableClick = false), 800)
            }

            confirm = false
            if ($simpleMode && !$outputDisplay && !forceKey) startPresentation()
            else toggleOutputs(null, { force: forceKey })
            return
        }

        if (forceKey) return

        confirm = true
        cancelConfirmTimeout = setTimeout(() => {
            confirm = false
        }, 1800)
    }

    function openOutputSettings() {
        settingsTab.set("display_settings")
        activePage.set("settings")
    }

    $: noPhysicalOutputWindows = !$outputDisplay && !physicalOutputWindows.length

    // time since the outputs were turned on
    let now = Date.now()
    const interval = setInterval(() => (now = Date.now()), 1000)
    onDestroy(() => {
        clearInterval(interval)
        if (cancelConfirmTimeout) clearTimeout(cancelConfirmTimeout)
    })
    $: if ($liveSince) now = Date.now()
</script>

<div class="live">
    <Button id="output_window_button" title={translateText(`menu.${$outputDisplay ? (confirm ? "again_confirm" : "_title_display_stop") : "_title_display"} [Ctrl+O]`, $dictionary)} on:click={toggleOutput} class="context #output display {$outputDisplay ? 'on' : 'off'}" disabled={noPhysicalOutputWindows || disableClick} bold={false}>
        <span class="dot" class:on={$outputDisplay} />
        <span class="label">{$simpleMode ? translateText($outputDisplay ? "nt.simple_stop_show" : "nt.simple_start_show", $dictionary) : "LIVE"}</span>
        {#if $outputDisplay && $liveSince}
            <span class="time">{formatDuration(now - $liveSince)}</span>
        {/if}
    </Button>

    {#if $outputDisplay && confirm}
        <div class="click_again" transition:slide>
            <T id="menu.again_confirm" />
        </div>
    {/if}

    {#if noPhysicalOutputWindows}
        <div class="noOutputs" data-title={translateText("nt.no_outputs", $dictionary)} role="none" on:click={openOutputSettings} />
    {/if}
</div>

<style>
    .live {
        position: relative;
        display: flex;
        align-items: center;
    }

    .live :global(button.display) {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 7px;

        height: 32px;
        min-width: 76px;
        padding: 0 14px !important;

        font-size: 0.95em;
        font-weight: 600;

        color: var(--text);
        background-color: var(--primary-lighter) !important;
        border: 1px solid rgb(255 255 255 / 0.1) !important;
        border-radius: var(--radius);
    }
    .live :global(button.display.on) {
        color: #ff6b61;
        background-color: rgb(255 69 58 / 0.16) !important;
        border-color: rgb(255 69 58 / 0.35) !important;
    }
    .live :global(button.display:hover:not(:disabled)) {
        filter: brightness(1.2);
    }

    .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background-color: #8a8a92;
    }
    .dot.on {
        background-color: var(--live);
    }

    .time {
        font-variant-numeric: tabular-nums;
    }

    .click_again {
        position: absolute;
        top: calc(100% + 6px);
        inset-inline-end: 0;

        padding: 6px 12px;
        white-space: nowrap;
        background-color: var(--primary-darkest);
        border: 1px solid var(--live);
        border-radius: var(--radius);
    }

    .noOutputs {
        position: absolute;
        inset: 0;
        cursor: pointer;
    }
</style>
