<!-- NT Show: who changed something last, shown at the bottom of the left column while NT Cloud is in use -->

<script lang="ts">
    import { onDestroy } from "svelte"
    import { language } from "../../stores"
    import { translateText } from "../../utils/language"
    import { ntCloudStatus } from "../../utils/ntCloud/client"
    import { timeAgo } from "../helpers/time"

    let now = 0
    const interval = setInterval(() => now++, 5000)
    onDestroy(() => clearInterval(interval))

    $: change = $ntCloudStatus.state === "off" ? null : $ntCloudStatus.lastChange
    $: time = change && now >= 0 ? timeAgo(change.at, $language) : ""
</script>

{#if change}
    <p>{translateText("nt.changes_from")} {change.by} · {time}</p>
{/if}

<style>
    p {
        flex-shrink: 0;
        padding: 8px 14px;

        font-size: 11px;
        color: var(--text-muted);
        border-top: 1px solid var(--border);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
