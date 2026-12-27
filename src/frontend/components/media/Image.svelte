<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { MediaStyle } from "../../../types/Main"
    import { cropImageToBase64, encodeFilePath } from "../helpers/media"
    import BlurFill from "./BlurFill.svelte"

    export let path: string
    export let mediaStyle: MediaStyle = {}

    let dispatch = createEventDispatcher()
    function loaded() {
        dispatch("loaded", true)
    }

    $: mediaStyleString = `width: 100%;height: 100%;object-fit: ${mediaStyle.fit === "blur" ? "contain" : mediaStyle.fit || "contain"};object-position: ${mediaStyle.fit === "cover" ? mediaStyle.fitOptions?.fitPosition || "center" : "center"};filter: ${mediaStyle.filter || ""};transform: scale(${mediaStyle.flipped ? "-1" : "1"}, ${mediaStyle.flippedY ? "-1" : "1"});image-rendering: ${mediaStyle.rendering || "initial"};mix-blend-mode: ${mediaStyle.blend || "normal"};`

    let image: HTMLImageElement | null = null

    let croppedImage = ""
    $: croppingActive = mediaStyle.cropping?.bottom || mediaStyle.cropping?.left || mediaStyle.cropping?.top || mediaStyle.cropping?.right
    $: if (croppingActive) cropImage()
    async function cropImage() {
        croppedImage = await cropImageToBase64(path, mediaStyle.cropping)
    }
</script>

{#if mediaStyle.fit === "blur"}
    <BlurFill source={image} {mediaStyle} />
{/if}
<img class="media" bind:this={image} style={mediaStyleString} src={croppingActive ? croppedImage : encodeFilePath(path)} alt="" draggable="false" on:error on:load={loaded} />

<style>
    /* hide alt text */
    img {
        text-indent: 100%;
        white-space: nowrap;
        overflow: hidden;

        position: absolute;
        top: 0;
        left: 0;
    }
</style>
