<!-- A new version in the top bar: "Download update", then the progress, then "Restart to update" -->

<script lang="ts">
    import { activePopup, dictionary, outputDisplay } from "../../stores"
    import { appUpdate, downloadUpdate, restartToUpdate } from "../../utils/checkForUpdates"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"

    $: status = $appUpdate.status

    $: tip = getTip($appUpdate, $dictionary)
    function getTip({ status, version, canInstall }: typeof $appUpdate, _updater: any) {
        const newVersion = `${translateText("nt.update_new")}: ${version}`
        if (status === "available" && canInstall) return translateText("nt.update_tip", null, [version])
        if (status === "ready") return newVersion
        return `${newVersion}. ${translateText("nt.update_details")}`
    }

    function click() {
        if (status === "available" && $appUpdate.canInstall) downloadUpdate()
        // the window warns that the screens will go dark
        else if (status === "ready" && !$outputDisplay) restartToUpdate()
        else activePopup.set("update_manager")
    }
</script>

{#if status !== "none"}
    <button id="app_update" class="update {status}" data-title={tip} on:click={click}>
        {#if status === "downloading"}
            <span class="bar" style="width: {$appUpdate.progress}%;" />
        {/if}

        <Icon id={status === "ready" ? "restart" : "download"} size={1.1} white />

        <span class="label" class:always={status === "downloading"}>
            {#if status === "downloading"}
                {#if $appUpdate.progress < 100}{$appUpdate.progress}%{:else}<T id="nt.update_preparing" />{/if}
            {:else if status === "ready"}
                <span class="long"><T id="nt.update_restart" /></span><span class="short"><T id="nt.update_restart_short" /></span>
            {:else if status === "error"}
                <T id="nt.update_failed" />
            {:else}
                <span class="long"><T id="nt.update_download" /></span><span class="short"><T id="nt.update_download_short" /></span>
            {/if}
        </span>
    </button>
{/if}

<style>
    .update {
        position: relative;
        display: flex;
        align-items: center;
        gap: 6px;

        height: 28px;
        padding: 0 12px;

        font-family: inherit;
        font-size: 0.85em;
        font-weight: 600;
        white-space: nowrap;

        color: white;
        background-color: var(--accent-fill);
        border: none;
        border-radius: var(--radius);
        overflow: hidden;
        cursor: pointer;
    }
    .update:hover {
        filter: brightness(1.15);
    }

    .update.downloading {
        background-color: rgb(76 141 255 / 0.25);
        font-variant-numeric: tabular-nums;
    }
    .update.error {
        color: #ff8a80;
        background-color: rgb(255 69 58 / 0.14);
    }

    .bar {
        position: absolute;
        inset-block: 0;
        inset-inline-start: 0;
        background-color: var(--accent-fill);
        transition: width 0.3s;
    }
    .update > :global(svg),
    .label {
        position: relative;
    }

    .short {
        display: none;
    }

    @media screen and (max-width: 1480px) {
        .long {
            display: none;
        }
        .short {
            display: inline;
        }
    }
    @media screen and (max-width: 1160px) {
        .label:not(.always) {
            display: none;
        }
    }
</style>
