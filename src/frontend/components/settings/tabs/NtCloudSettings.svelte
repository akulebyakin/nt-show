<script lang="ts">
    import { onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain } from "../../../IPC/main"
    import { special } from "../../../stores"
    import { newToast } from "../../../utils/common"
    import { translateText } from "../../../utils/language"
    import { createInvite, DEFAULT_CLOUD_URL, joinChurch, leaveChurch, ntCloudStatus, startNtCloud, stopNtCloud } from "../../../utils/ntCloud/client"
    import T from "../../helpers/T.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import Title from "../../input/Title.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"

    $: config = $special.ntCloud || {}
    $: connected = !!config.token && !!config.churchId

    let code = ""
    let deviceName = ""
    let url = DEFAULT_CLOUD_URL
    let joining = false
    let invite = ""

    onMount(async () => {
        deviceName = config.deviceName || (await requestMain(Main.GET_DEVICE_NAME)) || ""
        if (config.url) url = config.url
    })

    async function join() {
        if (!code.trim()) return
        joining = true
        try {
            await joinChurch(code, deviceName || "Mac", url || DEFAULT_CLOUD_URL)
            code = ""
        } catch (err) {
            newToast(translateText("nt_cloud.join_failed") + ": " + (err as Error).message)
        }
        joining = false
    }

    function update(key: string, value: any) {
        special.update((a) => {
            a.ntCloud = { ...(a.ntCloud || {}), [key]: value }
            return a
        })
    }

    function toggleEnabled(enabled: boolean) {
        update("enabled", enabled)
        if (enabled) startNtCloud()
        else stopNtCloud()
    }

    async function newInvite(role: "editor" | "viewer") {
        try {
            invite = (await createInvite(role)).code
            navigator.clipboard?.writeText(invite).catch(() => null)
        } catch (err) {
            newToast((err as Error).message)
        }
    }

    const STATE_COLORS = { online: "#30d158", syncing: "#4c8dff", connecting: "#ff9f0a", offline: "#ff9f0a", error: "#ff453a", off: "#8e8e93" }
</script>

<Title label="nt_cloud.title" icon="cloud" title="nt_cloud.info" />

{#if connected}
    <InputRow>
        <div class="status">
            <span class="dot" style="background: {STATE_COLORS[$ntCloudStatus.state]};" />
            <span class="church">{config.churchName}</span>
            <span class="state"><T id="nt_cloud.state_{$ntCloudStatus.state}" /></span>
            {#if $ntCloudStatus.users.length}
                <span class="users">· <T id="nt_cloud.online" />: {$ntCloudStatus.users.map((u) => u.deviceName || u.name).join(", ")}</span>
            {/if}
        </div>
    </InputRow>
    {#if $ntCloudStatus.error}
        <p class="error">{$ntCloudStatus.error}</p>
    {/if}

    <MaterialToggleSwitch label="nt_cloud.enable" checked={config.enabled !== false} defaultValue={true} on:change={(e) => toggleEnabled(e.detail)} />
    <MaterialToggleSwitch label="nt_cloud.service_mode" title="nt_cloud.service_mode_tip" checked={config.serviceMode !== false} defaultValue={true} on:change={(e) => update("serviceMode", e.detail)} />
    <MaterialTextInput label="settings.device_name" value={config.deviceName || ""} on:change={(e) => update("deviceName", e.detail)} />

    {#if config.role === "owner"}
        <InputRow>
            <MaterialButton variant="outlined" icon="add" style="flex: 1;" on:click={() => newInvite("editor")}><T id="nt_cloud.invite_editor" /></MaterialButton>
        </InputRow>
        <InputRow>
            <MaterialButton variant="outlined" icon="add" style="flex: 1;" on:click={() => newInvite("viewer")}><T id="nt_cloud.invite_viewer" /></MaterialButton>
        </InputRow>
        {#if invite}
            <p class="invite"><T id="nt_cloud.invite_created" />: <b>{invite}</b></p>
        {/if}
    {/if}

    <InputRow>
        <MaterialButton icon="logout" style="flex: 1;" on:click={leaveChurch}><T id="nt_cloud.leave" /></MaterialButton>
    </InputRow>
{:else}
    <MaterialTextInput label="nt_cloud.join_code" placeholder="ABCD-EFGH" value={code} on:input={(e) => (code = e.detail)} on:change={(e) => (code = e.detail)} />
    <MaterialTextInput label="settings.device_name" value={deviceName} on:change={(e) => (deviceName = e.detail)} />
    <MaterialTextInput label="nt_cloud.server" value={url} defaultValue={DEFAULT_CLOUD_URL} on:change={(e) => (url = e.detail)} />
    <InputRow>
        <MaterialButton icon="login" style="flex: 1;" disabled={joining || !code.trim()} on:click={join}><T id="nt_cloud.join" /></MaterialButton>
    </InputRow>
{/if}

<style>
    .status {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 12px;
        flex: 1;
        background-color: var(--primary-darker);
        border-radius: 6px;
    }
    .dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
    }
    .church {
        font-weight: 600;
    }
    .state,
    .users {
        opacity: 0.7;
        font-size: 0.9em;
    }
    .error {
        color: #ff453a;
        font-size: 0.85em;
        padding: 4px 12px;
    }
    .invite {
        padding: 6px 12px;
        font-size: 0.9em;
    }
    .invite b {
        font-family: monospace;
        font-size: 1.2em;
        letter-spacing: 1px;
        user-select: text;
    }
</style>
