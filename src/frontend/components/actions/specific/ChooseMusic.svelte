<!-- NT Show: the audio file of "Start music" (or the picture of "Show a picture or video"), with a button that is hard to miss -->

<script lang="ts">
    import { createEventDispatcher, onDestroy } from "svelte"
    import { uid } from "uid"
    import { Main } from "../../../../types/IPC/Main"
    import { ToMain } from "../../../../types/IPC/ToMain"
    import { destroyMain, receiveToMain, sendMain } from "../../../IPC/main"
    import { audioExtensions, mediaExtensions } from "../../../values/extensions"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import { getFileName } from "../../helpers/media"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    export let path = ""
    /** a picture or video instead of music */
    export let media = false

    const PICK_ID = uid()
    const dispatch = createEventDispatcher()
    const listenerId = receiveToMain(ToMain.OPEN_FILE2, (data) => {
        if (data.id !== PICK_ID || data.channel !== "MEDIA" || !data.files?.length) return
        dispatch("change", data.files[0])
    })
    onDestroy(() => destroyMain(listenerId))

    function chooseFile() {
        sendMain(Main.OPEN_FILE, { channel: "MEDIA", id: PICK_ID, filter: media ? { name: "Media", extensions: mediaExtensions } : { name: "Audio", extensions: audioExtensions }, multiple: false })
    }
</script>

<div class="music">
    {#if path}
        <Icon id={media ? "video" : "music"} white />
        <p class="name" data-title={path}>{getFileName(path)}</p>
        <MaterialButton variant="outlined" icon="folder" on:click={chooseFile}><T id="nt.music_change" /></MaterialButton>
    {:else}
        <p class="name hint"><T id={media ? "nt.media_none" : "nt.music_none"} /></p>
        <MaterialButton variant="contained" icon="folder" on:click={chooseFile}><T id="nt.music_choose" /></MaterialButton>
    {/if}
</div>

<style>
    .music {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px;
        background-color: var(--primary-darkest);
    }

    .name {
        flex: 1;
        min-width: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .hint {
        color: var(--text-muted);
    }
</style>
