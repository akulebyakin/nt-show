<!-- NT Show: start timers and show messages without leaving the show screen -->

<script lang="ts">
    import { onDestroy } from "svelte"
    import type { Overlay } from "../../../../types/Show"
    import { activePopup, activeTimers, outLocked, outputs, overlays, timers } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { getAccess } from "../../../utils/profile"
    import { playPauseGlobal, resetTimer } from "../../drawer/timers/timers"
    import { openDrawer } from "../../edit/scripts/edit"
    import { clone, keysToID, sortByName } from "../../helpers/array"
    import Icon from "../../helpers/Icon.svelte"
    import { setOutput } from "../../helpers/output"
    import PanelSection from "../../main/PanelSection.svelte"
    import Timer from "../../slide/views/Timer.svelte"
    import SelectElem from "../../system/SelectElem.svelte"

    const readOnly = getAccess("timers").global === "read"
    const overlaysReadOnly = getAccess("overlays").global === "read"

    let today = new Date()
    const interval = setInterval(() => (today = new Date()), 1000)
    onDestroy(() => clearInterval(interval))

    $: timersList = sortByName(keysToID(clone($timers)), "name", true)

    // messages are overlays with text in the notice category, any other overlay is listed while it is shown
    $: shownIds = Object.values($outputs)
        .filter((a) => a.enabled && !a.stageOutput)
        .flatMap((a) => a.out?.overlays || [])
    $: messages = sortByName(keysToID($overlays).filter((a) => shownIds.includes(a.id) || (a.category === "notice" && hasText(a))))

    function hasText(overlay: Overlay) {
        return (overlay.items || []).some((item) => item.lines?.some((line) => line.text?.some((a) => a.value?.trim())))
    }

    function toggleMessage(id: string) {
        if ($outLocked) return
        setOutput("overlays", id, true)
    }
</script>

<PanelSection id="timers" title="nt.timers_messages">
    <button slot="actions" class="add" disabled={readOnly} data-title={translateText("new.timer")} on:click={() => activePopup.set("timer")}>
        <Icon id="add" size={0.9} white />
    </button>

    <div class="list">
        {#each timersList as timer (timer.id)}
            {@const active = $activeTimers.find((a) => a.id === timer.id)}
            {@const isCounter = timer.type === "counter"}
            {@const isRunning = !!active && !active.paused}

            <SelectElem id="global_timer" data={timer} draggable>
                <div class="item" class:active={isRunning}>
                    <button class="name" data-title={timer.name} on:click={() => openDrawer("timer")}>{timer.name || translateText("main.unnamed")}</button>

                    <span class="time" class:running={isRunning || !isCounter}><Timer id={timer.id} {today} /></span>

                    {#if isCounter}
                        {#if active}
                            <button class="icon" disabled={readOnly} data-title={translateText("media.stop")} on:click={() => resetTimer(timer.id)}><Icon id="stop" size={0.9} white /></button>
                        {/if}
                        <button class="icon" disabled={readOnly} data-title={translateText(isRunning ? "media.pause" : "media.play")} on:click={() => playPauseGlobal(timer.id, timer)}>
                            <Icon id={isRunning ? "pause" : "play"} size={0.9} white />
                        </button>
                    {/if}
                </div>
            </SelectElem>
        {/each}

        {#each messages as message (message.id)}
            {@const isShown = shownIds.includes(message.id)}

            <div class="item" class:shown={isShown}>
                <button class="name" data-title={message.name} on:click={() => openDrawer("overlays")}>{message.name || translateText("main.unnamed")}</button>
                <button class="toggle" disabled={$outLocked || overlaysReadOnly} on:click={() => toggleMessage(message.id)}>{translateText(isShown ? "nt.hide" : "nt.show_message")}</button>
            </div>
        {/each}

        {#if !timersList.length && !messages.length}
            <p class="empty">{translateText("empty.timers")}</p>
        {/if}
    </div>
</PanelSection>

<style>
    .add {
        display: flex;
        padding: 2px;
        background: none;
        border: none;
        border-radius: 4px;
        color: var(--secondary);
        cursor: pointer;
    }
    .add:hover {
        background-color: var(--hover);
    }

    .list {
        display: flex;
        flex-direction: column;
        /* from edge to edge of the panel */
        margin: 0 -14px;
    }

    .item {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
        min-height: 28px;
        padding: 0 10px 0 14px;

        font-size: 13px;
        border-top: 1px solid var(--primary-lighter);
    }
    .list > .item:last-child,
    .list > :global(.selectElem:last-child) {
        border-bottom: 1px solid var(--primary-lighter);
    }
    .item.shown {
        background-color: var(--selected);
    }

    button {
        font-family: inherit;
        color: inherit;
    }
    button:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .name {
        flex: 1;
        min-width: 0;
        padding: 5px 0;

        background: none;
        border: none;
        font-size: inherit;
        text-align: start;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        cursor: pointer;
    }

    .time {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        color: var(--text-muted);
        padding: 0 4px;
    }
    .time.running {
        color: #ffd166;
    }
    .item.active .time {
        color: #5fd38a;
    }

    .icon {
        display: flex;
        padding: 5px;
        background: none;
        border: none;
        border-radius: 4px;
        cursor: pointer;
    }
    .icon:not(:disabled):hover,
    .toggle:not(:disabled):hover {
        background-color: var(--focus);
    }

    .toggle {
        padding: 5px 6px;
        background: none;
        border: none;
        border-radius: 4px;
        font-size: inherit;
        color: #8fb4ff;
        cursor: pointer;
    }

    .empty {
        padding: 0 14px;
        font-size: 12px;
        color: var(--text-muted);
    }
</style>
