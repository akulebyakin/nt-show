<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import Center from "../../../common/components/Center.svelte"
    import { formatTime, keysToID, sortByName, translate } from "../../util/helpers"
    import { send } from "../../util/socket"
    import { activeTimers, dictionary, timers } from "../../util/stores"
    import PhoneHeader from "./PhoneHeader.svelte"

    onMount(() => send("GET_FUNCTIONS"))

    // timers to a time of day are not sent every second
    let now = new Date()
    const interval = setInterval(() => (now = new Date()), 1000)
    onDestroy(() => clearInterval(interval))

    $: sortedTimers = sortByName(keysToID($timers))

    function getTime(timer: any, running: any, now: Date) {
        if (timer.type === "counter") return running?.currentTime ?? timer.start ?? 0
        if (timer.type !== "clock" || !timer.time) return null

        const [hours, minutes, seconds] = timer.time.split(":").map(Number)
        const end = new Date(now)
        end.setHours(hours, minutes, seconds || 0, 0)
        return Math.max(0, Math.round((end.getTime() - now.getTime()) / 1000))
    }

    function toggle(id: string, isPlaying: boolean) {
        send(isPlaying ? "API:id_pause_timer" : "API:id_start_timer", { id })
    }
</script>

<PhoneHeader title={translate("nt.remote_timers", $dictionary)} />

{#if sortedTimers.length}
    <div class="scroll">
        {#each sortedTimers as timer (timer.id)}
            {@const running = $activeTimers.find((a) => a.id === timer.id)}
            {@const isPlaying = !!running && !running.paused}
            {@const time = getTime(timer, running, now)}

            <div class="timer" class:playing={isPlaying}>
                <div class="text">
                    <p>{timer.name || translate("main.unnamed", $dictionary)}</p>
                    <span class="time" class:over={typeof time === "number" && time < 0}>{time === null ? "—" : formatTime(time)}</span>
                </div>

                {#if timer.type === "counter"}
                    {#if running}
                        <button on:click={() => send("API:id_stop_timer", { id: timer.id })}>{translate("nt.remote_reset", $dictionary)}</button>
                    {/if}
                    <button class="main" on:click={() => toggle(timer.id, isPlaying)}>{translate(isPlaying ? "nt.remote_pause" : "nt.remote_start", $dictionary)}</button>
                {:else if timer.time}
                    <span class="until">{translate("nt.remote_until", $dictionary)} {timer.time}</span>
                {/if}
            </div>
        {/each}
    </div>
{:else}
    <Center faded>{translate("empty.timers", $dictionary)}</Center>
{/if}

<style>
    .scroll {
        display: flex;
        flex-direction: column;
        flex: 1;
        gap: 8px;
        min-height: 0;
        padding: 2px 16px 12px;
        overflow: hidden auto;
    }

    .timer {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 8px;
        padding: 12px;
        border-radius: 10px;
        background-color: var(--phone-bar);
        border: 1px solid var(--phone-line);
    }
    .timer.playing {
        border-color: var(--secondary);
    }

    .text {
        flex: 1;
        min-width: 0;
    }
    p {
        font-size: 13px;
        color: var(--phone-muted);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .time {
        font-size: 26px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }
    .time.over {
        color: #ff6b61;
    }
    .until {
        font-size: 13px;
        color: var(--phone-muted);
    }

    button {
        min-height: 44px;
        padding: 0 14px;
        border: none;
        border-radius: 10px;
        background-color: var(--phone-control);
        color: var(--text);
        font: inherit;
        font-size: 14px;
        font-weight: 600;
    }
    button.main {
        background-color: var(--secondary);
        color: var(--secondary-text);
    }
</style>
