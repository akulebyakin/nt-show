<!-- NT Show: tells in the editor whether the changes have reached NT Cloud -->

<script lang="ts">
    import { onDestroy } from "svelte"
    import { dictionary, language } from "../../stores"
    import { translateText } from "../../utils/language"
    import { ntCloudStatus } from "../../utils/ntCloud/client"
    import { timeAgo } from "../helpers/time"

    let now = 0
    const interval = setInterval(() => now++, 5000)
    onDestroy(() => clearInterval(interval))

    $: status = $ntCloudStatus
    $: isSaved = status.state === "online" && !status.pending
    $: isWaiting = status.state === "offline" || status.state === "error"
    $: time = isSaved && status.lastSync && now >= 0 ? timeAgo(status.lastSync, $language) : ""
</script>

{#if status.state !== "off"}
    <p class:isSaved class:isWaiting>
        {#if isSaved}
            {translateText("nt.cloud_saved", $dictionary)}{time ? ` · ${time}` : ""}
        {:else if isWaiting}
            {translateText("nt.cloud_saved_locally", $dictionary)}
        {:else}
            {translateText("nt.cloud_saving", $dictionary)}
        {/if}
    </p>
{/if}

<style>
    p {
        flex-shrink: 0;
        margin: 8px 12px 12px;
        padding: 10px 12px;

        font-size: 12px;
        line-height: 1.45;
        white-space: normal;
        color: var(--text-muted);
        background-color: var(--control);
        border-radius: var(--radius);
    }
    .isSaved {
        color: #9fe0b6;
        background-color: #16261c;
    }
    .isWaiting {
        color: #ffd166;
        background-color: #2a2410;
    }
</style>
