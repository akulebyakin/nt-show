<!-- NT Show: a message over a screen: flashes to get attention, stays to be read, then disappears. No stores: also used by the browser stage. -->

<script lang="ts">
    import { onDestroy } from "svelte"
    import { FLASHES, getMessageState, type ScreenMessage } from "./screenMessage"

    export let message: ScreenMessage | null

    let now = Date.now()
    let interval: ReturnType<typeof setInterval> | null = null
    $: update(!!message)
    function update(active: boolean) {
        now = Date.now()
        if (interval) clearInterval(interval)
        interval = active ? setInterval(() => (now = Date.now()), 100) : null
    }
    onDestroy(() => update(false))

    $: state = message ? getMessageState(message, now) : null
    // the message can be newer than the last tick
    $: length = message?.text.length || 0
    $: size = length <= 24 ? "large" : length <= 70 ? "medium" : "small"
</script>

{#if message && state?.visible}
    {#key message.messageId}
        <div class="screenMessage">
            <div class="box {size}" class:flashing={state.flashing} class:ended={state.ended} style="--flashes: {FLASHES};">
                {#if message.text}<p>{message.text}</p>{/if}
                {#if state.time}<span class="time">{state.time}</span>{/if}
            </div>
        </div>
    {/key}
{/if}

<style>
    .screenMessage {
        position: absolute;
        inset: 0;
        z-index: 20;
        pointer-events: none;

        display: flex;
        align-items: flex-end;

        container-type: size;
    }

    .box {
        --accent: #ffd166;

        width: 100%;
        max-height: 100%;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.6em;
        padding: 0.3em 0.6em;

        color: var(--accent);
        background-color: #141416;
        border-top: 0.08em solid var(--accent);

        font-family: system-ui, sans-serif;
        font-weight: 700;
        line-height: 1.15;
        text-align: center;
        overflow: hidden;
    }
    .box.ended {
        --accent: #ff8a5c;
    }

    /* the smaller side counts, so it fits on a phone held upright too (vh and vw: old tablets) */
    .large {
        font-size: min(13vh, 7vw);
        font-size: min(13cqh, 7cqw);
    }
    .medium {
        font-size: min(9.5vh, 5.2vw);
        font-size: min(9.5cqh, 5.2cqw);
    }
    .small {
        font-size: min(7vh, 4vw);
        font-size: min(7cqh, 4cqw);
    }

    p {
        margin: 0;
        min-width: 0;
        white-space: pre-line;
        overflow-wrap: anywhere;
    }
    .time {
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
    }

    .flashing {
        animation: flash 1s steps(1) var(--flashes);
    }
    @keyframes flash {
        0% {
            color: #141416;
            background-color: var(--accent);
        }
        50% {
            color: var(--accent);
            background-color: #141416;
        }
    }
</style>
