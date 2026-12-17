<!-- NT Show: computers of the church, the connected ones first -->

<script lang="ts">
    import { dictionary, language, shows, special } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { ntCloudStatus, type CloudMember } from "../../../utils/ntCloud/client"
    import { timeAgo } from "../../helpers/time"
    import CloudCard from "./CloudCard.svelte"

    export let members: CloudMember[] = []

    interface Device {
        id: string
        name: string
        state: "on" | "viewer" | "off"
        text: string
    }

    $: config = $special.ntCloud || {}
    $: isOnline = ["online", "syncing"].includes($ntCloudStatus.state)

    $: online = $ntCloudStatus.users.map((a): Device => ({ id: a.sessionId, name: a.deviceName || a.name, state: a.role === "viewer" ? "viewer" : "on", text: activity(a.role, !!a.live, a.activePage === "edit" ? a.activeShow : undefined, $dictionary) }))
    $: onlineIds = [config.memberId, ...$ntCloudStatus.users.map((a) => a.memberId)]
    $: offline = members
        .filter((a) => !onlineIds.includes(a.id))
        .sort((a, b) => (b.last_seen || 0) - (a.last_seen || 0))
        .map((a): Device => ({ id: a.id, name: a.name, state: "off", text: lastSeen(a.last_seen, $dictionary) }))

    // the server updates "last seen" once in 10 minutes
    function lastSeen(time: number | null, _updater: any) {
        if (!time || Date.now() - time < 11 * 60000) return translateText("nt_cloud.device_off")
        return translateText("nt_cloud.device_last_seen", null, [timeAgo(time, $language)])
    }

    function activity(role: string | undefined, live: boolean, editing: string | undefined, _updater: any) {
        if (live) return translateText("nt_cloud.device_live")
        const name = editing ? $shows[editing]?.name : ""
        if (name) return translateText("nt_cloud.device_editing", null, [name])
        return translateText(`nt_cloud.role_${role || "editor"}`)
    }
</script>

<CloudCard title="nt_cloud.devices">
    <div class="list">
        <div class="device">
            <span class="dot {!isOnline ? 'off' : config.role === 'viewer' ? 'viewer' : 'on'}" />
            <span class="name">{config.deviceName || config.memberName || ""}</span>
            <span class="text">{translateText("nt_cloud.this_device", $dictionary)}</span>
        </div>
        {#each [...online, ...offline] as device (device.id)}
            <div class="device" class:isOff={device.state === "off"}>
                <span class="dot {device.state}" />
                <span class="name">{device.name}</span>
                <span class="text">{device.text}</span>
            </div>
        {/each}
    </div>
</CloudCard>

<style>
    .list {
        max-height: 230px;
        padding: 4px 0;
        overflow-y: auto;
    }

    .device {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 9px 16px;
    }
    .device.isOff {
        opacity: 0.6;
    }

    .dot {
        flex: none;
        width: 8px;
        height: 8px;
        border-radius: 50%;
    }
    .dot.on {
        background-color: #34c46a;
    }
    .dot.viewer {
        background-color: #ffd166;
    }
    .dot.off {
        background-color: #8e8e97;
    }

    .name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .text {
        font-size: 12px;
        color: var(--text-muted);
    }
    .text {
        max-width: 55%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
