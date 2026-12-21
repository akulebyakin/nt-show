<!-- NT Show: how many changes, records and files the last NT Cloud sync brought and sent -->

<script lang="ts">
    import { onDestroy } from "svelte"
    import { dictionary, language } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { countKinds, ntCloudSyncStats, type SyncCounts } from "../../../utils/ntCloud/syncStats"
    import { timeAgo } from "../../helpers/time"
    import CloudCard from "./CloudCard.svelte"

    let now = 0
    const interval = setInterval(() => now++, 10000)
    onDestroy(() => clearInterval(interval))

    $: stats = $ntCloudSyncStats
    $: number = new Intl.NumberFormat($language || undefined)

    $: started = stats && now >= 0 ? translateText("nt_cloud.sync_started", $dictionary, [timeAgo(stats.at, $language)]) : ""
    $: took = stats ? (stats.doneAt ? translateText("nt_cloud.sync_took", $dictionary, [formatDuration(stats.doneAt - stats.at, number)]) : translateText("nt_cloud.sync_catching", $dictionary)) : ""

    function formatDuration(ms: number, number: Intl.NumberFormat) {
        const seconds = Math.max(0, ms) / 1000
        if (seconds < 60) return translateText("nt_cloud.sec", $dictionary, [number.format(seconds < 10 ? Math.round(seconds * 10) / 10 : Math.round(seconds))])
        return translateText("nt_cloud.min", $dictionary, [number.format(Math.round(seconds / 60))])
    }

    const rows = [
        { id: "changes", value: (c: SyncCounts) => [c.changesIn, c.changesOut] },
        { id: "records", value: (c: SyncCounts) => [c.recordsIn.length, c.recordsOut.length] },
        { id: "files", value: (c: SyncCounts) => [c.filesIn, c.filesOut] }
    ]

    function recordsTip(counts: SyncCounts, _updater: any) {
        const kinds = countKinds([...new Set([...counts.recordsIn, ...counts.recordsOut])])
        return translateText(
            "nt_cloud.sync_records_tip",
            $dictionary,
            [kinds.show, kinds.project, kinds.folder].map((a) => number.format(a))
        )
    }
</script>

<CloudCard title="nt_cloud.sync_title">
    {#if stats}
        <div class="content">
            <p class="when">{started} · {took}</p>

            <div class="table">
                <span />
                <span class="head">{translateText("nt_cloud.sync_first", $dictionary)}</span>
                <span class="head">{translateText("nt_cloud.sync_live", $dictionary)}</span>

                {#each rows as row}
                    <span class="label">{translateText("nt_cloud.sync_" + row.id, $dictionary)}</span>
                    {#each [stats.first, stats.live] as counts}
                        {@const [received, sent] = row.value(counts)}
                        <span class="value" data-title={row.id === "records" ? recordsTip(counts, $dictionary) : ""}>
                            <b class:zero={!received}>↓ {number.format(received)}</b>
                            <b class:zero={!sent}>↑ {number.format(sent)}</b>
                        </span>
                    {/each}
                {/each}
            </div>

            <p class="legend">{translateText("nt_cloud.sync_legend", $dictionary)}</p>
        </div>
    {:else}
        <p class="content empty">{translateText("nt_cloud.sync_none", $dictionary)}</p>
    {/if}
</CloudCard>

<style>
    .content {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 14px 16px;
    }

    .when,
    .legend,
    .empty {
        font-size: 12px;
        white-space: normal;
        color: var(--text-muted);
    }

    .table {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto auto;
        align-items: center;
        column-gap: 18px;
        row-gap: 10px;
    }
    .head {
        font-size: 12px;
        color: var(--text-muted);
        text-align: end;
    }
    .value {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        font-variant-numeric: tabular-nums;
    }
    .value b {
        font-weight: 600;
        color: #8ab4ff;
    }
    .value b:last-child {
        color: #5fd38a;
    }
    .value b.zero {
        font-weight: normal;
        color: var(--text-muted);
    }
</style>
