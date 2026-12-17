<!-- NT Show: who changed what, newest first -->

<script lang="ts">
    import { onDestroy } from "svelte"
    import { dictionary, language } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { ntCloudFeed } from "../../../utils/ntCloud/client"
    import type { FeedEntry } from "../../../utils/ntCloud/feed"
    import { timeAgo } from "../../helpers/time"
    import CloudCard from "./CloudCard.svelte"

    let now = 0
    const interval = setInterval(() => now++, 10000)
    onDestroy(() => clearInterval(interval))

    const COLORS = ["#a8581c", "#8b5cf6", "#2a8f8a", "#3a67d6", "#b23a6b", "#5b7f2a"]
    function colorOf(name: string) {
        let sum = 0
        for (const char of name) sum += char.charCodeAt(0)
        return COLORS[sum % COLORS.length]
    }

    function describe(entry: FeedEntry) {
        const key = entry.action === "renamed" ? "renamed" : `${entry.kind}_${entry.action}`
        return translateText(`nt_cloud.feed_${key}`, null, [entry.name, String(entry.slide || "")])
    }
</script>

<CloudCard title="nt_cloud.feed">
    <div class="list">
        {#each $ntCloudFeed as entry (entry.kind + entry.id + entry.by + entry.at + entry.action)}
            <div class="entry">
                <span class="initial" style="background-color: {colorOf(entry.by)};">{entry.by.trim().charAt(0).toUpperCase()}</span>
                <p><b>{entry.by}</b> {$dictionary && describe(entry)}</p>
                <span class="time">{now >= 0 ? timeAgo(entry.at, $language) : ""}</span>
            </div>
        {:else}
            <p class="empty">{translateText("nt_cloud.feed_empty", $dictionary)}</p>
        {/each}
    </div>
</CloudCard>

<style>
    .list {
        flex: 1;
        overflow-y: auto;
    }

    .entry {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 11px 16px;
        border-bottom: 1px solid var(--border);
    }

    .initial {
        display: flex;
        align-items: center;
        justify-content: center;
        flex: none;
        width: 28px;
        height: 28px;

        font-weight: 600;
        color: white;
        border-radius: 50%;
    }

    p {
        flex: 1;
        min-width: 0;
        line-height: 1.4;
        white-space: normal;
        overflow-wrap: anywhere;
    }

    .time {
        font-size: 12px;
        white-space: nowrap;
        color: var(--text-muted);
    }

    .empty {
        padding: 24px 16px;
        color: var(--text-muted);
    }
</style>
