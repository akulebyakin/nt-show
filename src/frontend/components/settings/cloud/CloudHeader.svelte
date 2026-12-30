<!-- NT Show: state of NT Cloud and the name of the church, next to the title of the NT Cloud page -->

<script lang="ts">
    import { dictionary, special } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { ntCloudStatus } from "../../../utils/ntCloud/client"

    $: config = $special.ntCloud || {}
    $: connected = !!config.token && !!config.churchId
    $: state = connected ? $ntCloudStatus.state : "off"

    const colors = { online: "ok", syncing: "busy", connecting: "busy", offline: "warning", error: "error", off: "" }
</script>

<span class="state {colors[state]}">{connected ? translateText(`nt_cloud.state_${state}`, $dictionary) : translateText("nt_cloud.not_connected", $dictionary)}</span>
{#if connected}
    <span class="church">{config.churchName || ""} · {translateText(`nt_cloud.role_${config.role || "viewer"}`, $dictionary)}</span>
{/if}

<style>
    .state {
        padding: 4px 10px;
        border-radius: var(--radius);

        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;

        color: var(--text-muted);
        background-color: var(--control);
    }
    .ok {
        color: #5fd38a;
        background-color: #16261c;
    }
    .busy {
        color: #8ab4ff;
        background-color: #172238;
    }
    .warning {
        color: #f0b35a;
        background-color: #2a2010;
    }
    .error {
        color: #ff8a80;
        background-color: #331715;
    }

    .church {
        flex: 1;
        min-width: 0;
        text-align: end;
        color: var(--text-muted);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
