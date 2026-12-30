<!-- NT Cloud state in the top bar, opens the cloud settings -->

<script lang="ts">
    import { activePage, dictionary, settingsTab, special } from "../../stores"
    import { translateText } from "../../utils/language"
    import { ntCloudStatus } from "../../utils/ntCloud/client"
    import { ntCloudSyncStats, totalCounts } from "../../utils/ntCloud/syncStats"

    $: connected = !!$special.ntCloud?.token && !!$special.ntCloud?.churchId
    $: state = connected ? $ntCloudStatus.state : "off"

    const colors = { online: "ok", syncing: "busy", connecting: "busy", offline: "warning", error: "error", off: "" }
    const labels = { online: "nt.cloud_synced", syncing: "nt.cloud_syncing", connecting: "nt.cloud_connecting", offline: "nt.cloud_offline", error: "nt.cloud_error", off: "nt.cloud_off" }

    $: label = translateText(labels[state], $dictionary)
    $: title = $ntCloudStatus.error || ($special.ntCloud?.churchName && connected ? `${$special.ntCloud.churchName}: ${label}${summary}` : translateText("nt.cloud_open", $dictionary))

    // how much the last sync changed
    $: summary = getSummary(connected ? $ntCloudSyncStats : null, $dictionary)
    function getSummary(stats: typeof $ntCloudSyncStats, _updater: any) {
        if (!stats) return ""
        const total = totalCounts(stats)
        const records = new Set([...total.recordsIn, ...total.recordsOut]).size
        return "\n" + translateText("nt_cloud.sync_summary", $dictionary, [total.changesIn + total.changesOut, records, total.filesIn + total.filesOut].map(String))
    }

    function openSettings() {
        settingsTab.set("nt_cloud")
        activePage.set("settings")
    }
</script>

<button class="cloud {colors[state]}" data-title={title} on:click={openSettings}>
    <span class="dot" />
    <span class="name">NT Cloud</span>
    <span class="state">· {label}</span>
</button>

<style>
    .cloud {
        display: flex;
        align-items: center;
        gap: 6px;

        height: 28px;
        padding: 0 12px;

        font-family: inherit;
        font-size: 0.85em;
        white-space: nowrap;

        color: var(--text);
        background-color: var(--primary-lighter);
        border: none;
        border-radius: var(--radius);
        cursor: pointer;

        --dot: #8a8a92;
    }
    .cloud:hover {
        filter: brightness(1.15);
    }

    .dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background-color: var(--dot);
    }

    .ok {
        color: #5fd38a;
        background-color: rgb(52 196 106 / 0.14);
        --dot: #34c46a;
    }
    .busy {
        color: #8ab4ff;
        background-color: rgb(76 141 255 / 0.14);
        --dot: #4c8dff;
    }
    .busy .dot {
        animation: pulse 1s ease-in-out infinite alternate;
    }
    .warning {
        color: #f0b35a;
        background-color: rgb(240 150 40 / 0.14);
        --dot: #f09628;
    }
    .error {
        color: #ff8a80;
        background-color: rgb(255 69 58 / 0.14);
        --dot: #ff453a;
    }

    @keyframes pulse {
        to {
            opacity: 0.3;
        }
    }

    @media screen and (max-width: 1320px) {
        .state {
            display: none;
        }
    }
    @media screen and (max-width: 1020px) {
        .name {
            display: none;
        }
        .cloud {
            padding: 0 10px;
        }
    }
</style>
