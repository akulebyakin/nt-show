<!-- NT Show: the NT Cloud page in the settings: connect, latest changes, devices and what is synced -->

<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain } from "../../../IPC/main"
    import { dictionary, folders, language, projects, shows, special } from "../../../stores"
    import { newToast } from "../../../utils/common"
    import { translateText } from "../../../utils/language"
    import { createInvite, DEFAULT_CLOUD_URL, getMembers, joinChurch, leaveChurch, ntCloudStatus, setMediaSync, setMediaTypeSync, startNtCloud, stopNtCloud, type CloudMember } from "../../../utils/ntCloud/client"
    import { ntCloudMedia, type MediaStatus } from "../../../utils/ntCloud/media"
    import T from "../../helpers/T.svelte"
    import { timeAgo } from "../../helpers/time"
    import InputRow from "../../input/InputRow.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import CloudAgents from "./CloudAgents.svelte"
    import CloudCard from "./CloudCard.svelte"
    import CloudDevices from "./CloudDevices.svelte"
    import CloudFeed from "./CloudFeed.svelte"
    import CloudSyncStats from "./CloudSyncStats.svelte"
    import DriveFolders from "./DriveFolders.svelte"

    $: config = $special.ntCloud || {}
    $: connected = !!config.token && !!config.churchId
    $: status = $ntCloudStatus
    $: isOnline = status.state === "online"

    let code = ""
    let deviceName = ""
    let url = DEFAULT_CLOUD_URL
    let joining = false
    let invite = ""

    onMount(async () => {
        deviceName = config.deviceName || (await requestMain(Main.GET_DEVICE_NAME)) || ""
        if (config.url) url = config.url
    })

    let now = 0
    const interval = setInterval(() => now++, 10000)
    onDestroy(() => clearInterval(interval))

    // everyone who joined, also when not connected now
    let members: CloudMember[] = []
    $: sessions = status.users.map((a) => a.sessionId).join()
    $: if (connected && isOnline) loadMembers(sessions)
    async function loadMembers(_updater: string) {
        try {
            members = await getMembers()
        } catch (err) {
            console.error("NT Cloud:", err)
        }
    }

    $: counts = { shows: Object.keys($shows).length, projects: countActive($projects), folders: countActive($folders) }
    function countActive(list: Record<string, any>) {
        return Object.values(list).filter((a) => a && !a.deleted).length
    }

    $: number = new Intl.NumberFormat($language || undefined)
    $: stats = [
        { label: "nt_cloud.stat_latency", value: isOnline && status.latency !== undefined ? translateText("nt_cloud.ms", $dictionary, [number.format(status.latency)]) : "–", tip: "nt_cloud.stat_latency_tip" },
        { label: "nt_cloud.stat_shows", value: number.format(counts.shows), tip: "nt_cloud.stat_shows_tip" },
        { label: "nt_cloud.stat_last_sync", value: (now >= 0 && timeAgo(status.lastSync || 0, $language)) || "–", tip: "nt_cloud.stat_last_sync_tip" },
        { label: "nt_cloud.stat_members", value: members.length ? number.format(members.length) : "–", tip: "nt_cloud.stat_members_tip" }
    ]

    $: media = $ntCloudMedia
    $: mediaOn = config.media !== false
    const mediaTypes = ["video", "image", "audio", "library"] as const
    $: mediaDone = !media.toSend && !media.toLoad && !media.error
    $: mediaText = getMediaText(media, mediaOn, isOnline, number, $dictionary)
    function getMediaText(media: MediaStatus, on: boolean, online: boolean, number: Intl.NumberFormat, dictionary: any) {
        if (!on) return translateText("nt_cloud.media_off", dictionary)
        if (media.error) return translateText("nt_cloud.media_" + (media.error === "disk" ? "disk_full" : "failed"), dictionary)

        const steps: string[] = []
        if (media.toLoad) steps.push(translateText("nt_cloud.media_to_load", dictionary, [number.format(media.toLoad)]))
        if (media.toSend) steps.push(translateText("nt_cloud.media_to_send", dictionary, [number.format(media.toSend)]))
        if (!steps.length) return (online ? "✓ " : "") + number.format(media.files)

        const { progress } = media
        if (progress?.total) steps.push(Math.min(100, Math.floor((progress.done / progress.total) * 100)) + "%")
        return steps.join(" · ")
    }

    function formatSize(size: number, number: Intl.NumberFormat) {
        const isBig = size >= 1e9
        const value = size / (isBig ? 1e9 : 1e6)
        return translateText(isBig ? "nt_cloud.gb" : "nt_cloud.mb", $dictionary, [number.format(value < 10 ? Math.ceil(value * 10) / 10 : Math.round(value))])
    }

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

    function leave() {
        leaveChurch()
        members = []
        invite = ""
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
</script>

{#if connected}
    {#if status.error}
        <p class="error">{status.error}</p>
    {/if}

    <div class="stats">
        {#each stats as stat}
            <div class="stat">
                <span>{translateText(stat.label, $dictionary)}</span>
                <b>{stat.value}</b>
                <span>{translateText(stat.tip, $dictionary)}</span>
            </div>
        {/each}
    </div>

    <div class="columns">
        <div class="feed">
            <CloudFeed />
        </div>

        <div class="side">
            <CloudDevices {members} />

            <CloudSyncStats />

            <CloudCard title="nt_cloud.synced">
                <div class="rows">
                    {#each ["shows", "projects", "folders"] as id}
                        <p><span><T id="nt_cloud.synced_{id}" /></span><span class:ok={isOnline}>{isOnline ? "✓ " : ""}{number.format(counts[id])}</span></p>
                    {/each}
                    <p><span><T id="nt_cloud.synced_media" /></span><span class:ok={isOnline && mediaOn && mediaDone} class:failed={mediaOn && media.error}>{mediaText}</span></p>
                    {#if media.size}
                        <p><span><T id="nt_cloud.media_size" /></span><span>{formatSize(media.size, number)}</span></p>
                    {/if}
                </div>
            </CloudCard>

            <DriveFolders />

            {#if config.serviceMode !== false}
                <p class="note"><T id="nt_cloud.service_mode_note" /></p>
            {/if}
        </div>
    </div>

    <div class="settings">
        <CloudCard title="nt_cloud.this_device_title">
            <div class="inputs">
                <MaterialToggleSwitch label="nt_cloud.enable" checked={config.enabled !== false} defaultValue={true} on:change={(e) => toggleEnabled(e.detail)} />
                <MaterialToggleSwitch label="nt_cloud.service_mode" title="nt_cloud.service_mode_tip" checked={config.serviceMode !== false} defaultValue={true} on:change={(e) => update("serviceMode", e.detail)} />
                <MaterialToggleSwitch label="nt_cloud.media" title="nt_cloud.media_tip" checked={mediaOn} defaultValue={true} on:change={(e) => setMediaSync(e.detail)} />
                {#if mediaOn}
                    <div class="types">
                        {#each mediaTypes as type}
                            <MaterialToggleSwitch label="nt_cloud.media_type_{type}" title={type === "library" ? "nt_cloud.media_type_library_tip" : "nt_cloud.media_type_tip"} checked={!config.mediaSkip?.includes(type)} defaultValue={true} on:change={(e) => setMediaTypeSync(type, e.detail)} />
                        {/each}
                    </div>
                {/if}
                <MaterialTextInput label="settings.device_name" value={config.deviceName || ""} on:change={(e) => update("deviceName", e.detail)} />
                <InputRow>
                    <MaterialButton icon="logout" style="flex: 1;" on:click={leave}><T id="nt_cloud.leave" /></MaterialButton>
                </InputRow>
            </div>
        </CloudCard>

        {#if config.role === "owner"}
            <CloudCard title="nt_cloud.invites">
                <div class="inputs">
                    <InputRow>
                        <MaterialButton variant="outlined" icon="add" style="flex: 1;" on:click={() => newInvite("editor")}><T id="nt_cloud.invite_editor" /></MaterialButton>
                    </InputRow>
                    <InputRow>
                        <MaterialButton variant="outlined" icon="add" style="flex: 1;" on:click={() => newInvite("viewer")}><T id="nt_cloud.invite_viewer" /></MaterialButton>
                    </InputRow>
                    {#if invite}
                        <p class="invite"><T id="nt_cloud.invite_created" />: <b>{invite}</b></p>
                    {/if}
                </div>
            </CloudCard>
        {/if}

        <CloudAgents />
    </div>
{:else}
    <div class="connect">
        <CloudCard title="nt_cloud.join_title">
            <div class="inputs">
                <p class="info"><T id="nt_cloud.join_info" /></p>
                <MaterialTextInput label="nt_cloud.join_code" placeholder="ABCD-EFGH" value={code} on:input={(e) => (code = e.detail)} on:change={(e) => (code = e.detail)} />
                <MaterialTextInput label="settings.device_name" value={deviceName} on:change={(e) => (deviceName = e.detail)} />
                <MaterialTextInput label="nt_cloud.server" value={url} defaultValue={DEFAULT_CLOUD_URL} on:change={(e) => (url = e.detail)} />
                <InputRow>
                    <MaterialButton variant="contained" icon="login" style="flex: 1;" disabled={joining || !code.trim()} on:click={join}><T id="nt_cloud.join" /></MaterialButton>
                </InputRow>
            </div>
        </CloudCard>
        <DriveFolders />
    </div>
{/if}

<style>
    .types {
        display: flex;
        flex-direction: column;
        margin-inline-start: 20px;
    }

    .error {
        margin-bottom: 14px;
        padding: 10px 14px;
        white-space: normal;
        color: #ff8a80;
        background-color: #331715;
        border-radius: var(--radius);
    }

    .stats {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 14px;
        margin-bottom: 20px;
    }
    .stat {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 14px 16px;

        background-color: var(--primary);
        border: 1px solid var(--border);
        border-radius: var(--radius);
    }
    .stat span {
        font-size: 12px;
        color: var(--text-muted);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .stat b {
        font-size: 22px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .columns {
        display: flex;
        gap: 20px;
        margin-bottom: 20px;
    }
    /* as tall as the column next to it, the list scrolls */
    .feed {
        position: relative;
        flex: 1;
        min-width: 0;
        min-height: 420px;
    }
    .feed :global(section) {
        position: absolute;
        inset: 0;
    }
    .side {
        display: flex;
        flex-direction: column;
        gap: 16px;
        flex: none;
        width: min(420px, 42%);
    }

    .rows {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 14px 16px;
    }
    .rows p {
        display: flex;
        justify-content: space-between;
        gap: 10px;
    }
    .rows p span:last-child {
        color: var(--text-muted);
    }
    .rows p span.ok {
        color: #5fd38a;
    }

    .rows p span.failed {
        color: #ff8a80;
    }

    .note {
        padding: 12px 14px;
        font-size: 12px;
        line-height: 1.5;
        white-space: normal;
        color: #ffe0a3;
        background-color: #2a2410;
        border-radius: var(--radius);
    }

    .settings {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
        align-items: start;
        gap: 20px;
    }
    .connect {
        display: flex;
        flex-direction: column;
        gap: 20px;
        max-width: 560px;
        margin: 20px auto;
    }
    .inputs {
        padding: 14px 16px;
    }
    .info {
        margin-bottom: 12px;
        line-height: 1.5;
        white-space: normal;
        color: var(--text-muted);
    }

    .invite {
        padding: 10px 4px 0;
    }
    .invite b {
        font-family: monospace;
        font-size: 1.2em;
        letter-spacing: 1px;
        user-select: text;
    }

    @media (max-width: 1150px) {
        .stats {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .columns {
            flex-direction: column;
        }
        .side {
            width: 100%;
        }
    }
</style>
