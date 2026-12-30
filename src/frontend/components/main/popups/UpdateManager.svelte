<script lang="ts">
    import { onMount } from "svelte"
    import { alertUpdates, outputDisplay, special } from "../../../stores"
    import { appUpdate, checkForUpdates, downloadUpdate, openDownloadPage, restartToUpdate } from "../../../utils/checkForUpdates"
    import { registerPopupSubmit } from "../../../utils/popup"
    import { releaseNotesToHtml } from "../../../utils/releaseNotes"
    import { NT_SHOW_VERSION } from "../../../values/ntShow"
    import T from "../../helpers/T.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import Loader from "../Loader.svelte"

    registerPopupSubmit(submit)

    let loading = true
    let checkFailed = false

    function updateSpecial(value: any, key: string) {
        special.update((a) => {
            if (!value) delete a[key]
            else a[key] = value

            return a
        })
    }

    async function check() {
        loading = $appUpdate.status === "none"
        checkFailed = !(await checkForUpdates())
        loading = false
    }

    function submit() {
        if (status === "ready") restartToUpdate()
        else if (status === "available" || status === "error") downloadUpdate()
    }

    onMount(check)

    const isBeta = NT_SHOW_VERSION.includes("-beta")
    $: status = $appUpdate.status
</script>

<div class="settings">
    <InputRow arrow={$alertUpdates}>
        <MaterialToggleSwitch style="flex: 1;" label="settings.alert_updates" checked={$alertUpdates} defaultValue={true} on:change={(e) => alertUpdates.set(e.detail)} />
        <div slot="menu">
            <MaterialToggleSwitch label="settings.alert_updates_beta" disabled={isBeta} checked={isBeta ? $alertUpdates : $special.betaVersionAlert} defaultValue={false} on:change={(e) => updateSpecial(e.detail, "betaVersionAlert")} />
        </div>
    </InputRow>

    <MaterialToggleSwitch label="settings.auto_updates" checked={$special.autoUpdates} on:change={(e) => updateSpecial(e.detail, "autoUpdates")} />
</div>

{#if status !== "none"}
    <div class="versions">
        <span class="value">{NT_SHOW_VERSION}</span>
        <span class="mark">→</span>
        <span class="value">{$appUpdate.version}</span>
    </div>

    {#if status === "downloading"}
        <div class="progress">
            <div class="bar" style="width: {$appUpdate.progress}%;" />
            <span><T id="nt.{$appUpdate.progress < 100 ? 'update_progress' : 'update_preparing'}" />{$appUpdate.progress < 100 ? ` ${$appUpdate.progress}%` : "…"}</span>
        </div>
    {:else if status === "ready"}
        <p class="text"><T id="nt.update_ready" /></p>
        {#if $outputDisplay}<p class="text live"><T id="nt.update_live" /></p>{/if}

        <MaterialButton variant="contained" icon="restart" on:click={restartToUpdate}>
            <T id="nt.update_restart" />
        </MaterialButton>

        {#if $appUpdate.installsOnClose}<p class="text faded"><T id="nt.update_later" /></p>{/if}
    {:else if !$appUpdate.canInstall}
        <p class="text"><T id="nt.update_manual" /></p>

        <MaterialButton variant="contained" icon="download" on:click={openDownloadPage}>
            <T id="nt.update_open_site" />
        </MaterialButton>
    {:else}
        {#if status === "error"}
            <p class="text live"><T id="nt.update_failed" /></p>
            {#if $appUpdate.error}<p class="text faded">{$appUpdate.error}</p>{/if}
        {/if}

        <MaterialButton variant="contained" icon="download" on:click={downloadUpdate}>
            <T id="nt.{status === 'error' ? 'update_retry' : 'update_download'}" />
        </MaterialButton>

        {#if status === "error"}
            <MaterialButton variant="outlined" style="margin-top: 8px;" on:click={openDownloadPage}>
                <T id="nt.update_open_site" />
            </MaterialButton>
        {/if}
    {/if}

    {#if $appUpdate.changelog}
        <div class="changelog">
            <h3><T id="nt.update_whats_new" /></h3>
            <!-- everything from the release text is escaped in releaseNotesToHtml -->
            {@html releaseNotesToHtml($appUpdate.changelog)}
        </div>
    {/if}
{:else if loading}
    <div class="loading">
        <Loader />
    </div>
{:else if checkFailed}
    <p class="text live"><T id="nt.update_check_failed" /></p>

    <MaterialButton variant="outlined" icon="loop" on:click={check}>
        <T id="nt.update_retry" />
    </MaterialButton>
{:else}
    <div class="versions">
        <span class="mark">✓</span>
        <span class="value"><T id="nt.update_latest" />: {NT_SHOW_VERSION}</span>
    </div>
{/if}

<style>
    .settings {
        display: flex;
        flex-direction: column;
        margin-bottom: 10px;
    }

    .versions {
        display: flex;
        justify-content: center;
        gap: 8px;
        margin: 12px 0;
    }
    .value {
        font-weight: 600;
    }
    .mark {
        color: var(--secondary);
        font-weight: bold;
    }

    .text {
        max-width: 600px;
        margin: 8px 0;
        font-size: 0.9em;
        white-space: normal;
    }
    .text.live {
        color: #ff8a80;
    }
    .text.faded {
        opacity: 0.6;
    }

    .progress {
        position: relative;
        height: 38px;
        display: flex;
        align-items: center;
        justify-content: center;

        background-color: var(--primary-darkest);
        border-radius: var(--radius);
        overflow: hidden;
    }
    .progress .bar {
        position: absolute;
        inset-block: 0;
        inset-inline-start: 0;
        background-color: var(--secondary);
        transition: width 0.3s;
    }
    .progress span {
        position: relative;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }

    .loading {
        margin-top: 15px;
        display: flex;
        justify-content: center;
    }

    .changelog {
        max-width: 700px;
        max-height: 300px;
        margin-top: 15px;
        padding: 16px;

        font-size: 0.85em;
        line-height: 1.45;

        background-color: var(--primary-darker);
        border-radius: var(--radius);
        overflow-y: auto;
        user-select: text;
    }
    h3 {
        margin-bottom: 8px;
    }
    .changelog :global(h4) {
        margin: 12px 0 6px;
    }
    .changelog :global(ul) {
        padding-inline-start: 18px;
    }
    .changelog :global(li) {
        margin-bottom: 6px;
        white-space: normal;
    }
    .changelog :global(p) {
        margin-bottom: 6px;
        white-space: normal;
    }
</style>
