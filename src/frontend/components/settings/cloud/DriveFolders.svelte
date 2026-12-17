<!-- NT Show: folders of Google Drive for desktop that are watched for new files -->

<script lang="ts">
    import { uid } from "uid"
    import { onDestroy } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { ToMain } from "../../../../types/IPC/ToMain"
    import type { WatchedFolderStatus } from "../../../../types/WatchedFolders"
    import { destroyMain, receiveToMain, requestMain, sendMain } from "../../../IPC/main"
    import { dictionary, language, mediaFolders } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { watchedFolders } from "../../../utils/watchedFolders"
    import { keysToID, sortByName } from "../../helpers/array"
    import Icon from "../../helpers/Icon.svelte"
    import { getFileName } from "../../helpers/media"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import CloudCard from "./CloudCard.svelte"

    let driveFolder: string | null = null
    requestMain(Main.GOOGLE_DRIVE_FOLDER).then((path) => (driveFolder = path || ""))

    $: folders = sortByName(keysToID($mediaFolders).filter((a) => a.watch && a.path))

    $: number = new Intl.NumberFormat($language || undefined)
    function getText(status: WatchedFolderStatus | undefined, _updater: any) {
        if (!status) return "…"
        if (!status.found) return translateText("nt_cloud.drive_not_found")
        if (status.error === "disk") return translateText("nt_cloud.media_disk_full")
        if (status.waiting) return translateText("nt_cloud.media_to_load", null, [number.format(status.waiting)])
        return "✓ " + number.format(status.files)
    }

    const PICK_ID = uid()
    function pickFolder() {
        sendMain(Main.OPEN_FOLDER, { channel: PICK_ID, title: translateText("nt_cloud.drive_add"), path: driveFolder || "" })
    }
    const listenerId = receiveToMain(ToMain.OPEN_FOLDER2, ({ channel, path }) => {
        if (channel !== PICK_ID || !path) return
        mediaFolders.update((a) => {
            const id = Object.keys(a).find((id) => a[id].path === path) || uid()
            a[id] = { ...(a[id] || { name: getFileName(path), icon: "folder", path }), watch: true }
            return a
        })
    })
    onDestroy(() => destroyMain(listenerId))

    // the folder stays in the media library
    function remove(id: string) {
        mediaFolders.update((a) => {
            if (a[id]) delete a[id].watch
            return a
        })
    }
</script>

<CloudCard title="nt_cloud.drive">
    <div class="content">
        {#each folders as folder (folder.id)}
            {@const status = $watchedFolders[folder.path || ""]}
            <div class="folder" data-title={status && !status.found ? translateText("nt_cloud.drive_not_found_tip", $dictionary) : folder.path}>
                <Icon id="folder" size={0.9} white />
                <span class="name">{folder.default ? translateText(folder.name, $dictionary) : folder.name}</span>
                <span class="text" class:ok={status?.found && !status.waiting} class:failed={status && (!status.found || status.error)}>{getText(status, [$dictionary, number])}</span>
                <MaterialButton icon="close" title="nt_cloud.drive_remove" white small on:click={() => remove(folder.id)} />
            </div>
        {:else}
            <p><T id={driveFolder === "" ? "nt_cloud.drive_not_installed" : "nt_cloud.drive_info"} /></p>
        {/each}

        <MaterialButton variant="outlined" icon="add" style="width: 100%;" small on:click={pickFolder}><T id="nt_cloud.drive_add" /></MaterialButton>
    </div>
</CloudCard>

<style>
    .content {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 14px 16px;
    }

    .folder {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .text {
        color: var(--text-muted);
        white-space: nowrap;
    }
    .text.ok {
        color: #5fd38a;
    }
    .text.failed {
        color: #ff8a80;
    }

    p {
        margin-bottom: 4px;
        font-size: 12px;
        line-height: 1.5;
        white-space: normal;
        color: var(--text-muted);
    }
</style>
