<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { clearEffectMask, getEffectBox, playEffect } from "../../../utils/slideEffectPlayer"
    import { isSlideEffect } from "../../../utils/slideEffects"
    import { getEasing } from "../../../utils/transitions"
    import { withSettings } from "../../helpers/placedMediaData"
    import type { MediaStyle } from "../../../../types/Main"
    import type { Styles } from "../../../../types/Settings"
    import type { OutBackground, Transition } from "../../../../types/Show"
    import { media, outputs, playerVideos, special } from "../../../stores"
    import BmdStream from "../../drawer/live/BMDStream.svelte"
    import NdiStream from "../../drawer/live/NDIStream.svelte"
    import OmtStream from "../../drawer/live/OMTStream.svelte"
    import VdoNinjaStream from "../../drawer/live/VDONinjaStream.svelte"
    import { getMediaStyle } from "../../helpers/media"
    import Player from "../../system/Player.svelte"
    import Camera from "../Camera.svelte"
    import OutputTransition from "../transitions/OutputTransition.svelte"
    import WebsiteMirror from "../WebsiteMirror.svelte"
    import Window from "../Window.svelte"
    import Media from "./Media.svelte"
    import { mediaLayersEnabled } from "./mediaLayers"

    export let outputId = ""

    const dispatch = createEventDispatcher()

    export let data: OutBackground
    export let transition: Transition
    export let fadingOut = false
    export let currentStyle: Styles | null = null
    export let animationStyle = ""
    export let mirror = false

    $: id = data.path || data.id || ""

    // NT Show: the old background leaves when the new one is loaded, so an effect has to start at the same moment
    let container: HTMLElement | undefined
    $: startTransition = transition?.in || transition
    $: waitForLoad = isSlideEffect(startTransition?.type) && !!startTransition?.duration
    const HOLD: Transition = { type: "none", duration: 0, easing: "" }
    let isPlaying = false
    async function loaded() {
        dispatch("loaded")
        if (!waitForLoad || isPlaying) return
        isPlaying = true

        // "loaded" removes the old one after a timeout
        await new Promise((resolve) => setTimeout(resolve))
        const node = container?.parentElement
        if (!node) return

        const animation = playEffect(node, { ...startTransition, custom: (startTransition as Transition).custom || transition.custom }, "in", { easing: getEasing(startTransition.easing), box: getEffectBox(node) })
        animation.onfinish = () => {
            animation.cancel()
            // it might already be on its way out
            if (!fadingOut) clearEffectMask(node)
        }
    }

    let type = "media"
    $: type = data.type || "media"
    $: if (type === "video" || type === "image") type = "media"

    // the worker can composite it only when the page changes nothing but its opacity
    $: fadeOnly = [transition?.in?.type || transition?.type, transition?.out?.type || transition?.type].every((t) => !t || t === "fade" || t === "none")
    $: layerable = $mediaLayersEnabled && !mirror && !!outputId && fadeOnly && !animationStyle && !$outputs[outputId]?.transparent

    let mediaStyle: MediaStyle = {}
    $: if (data && currentStyle) mediaStyle = getMediaStyle(withSettings($media[id], data.settings), currentStyle) // { ...$media[id], ...data }
</script>

<OutputTransition {transition} inTransition={waitForLoad ? HOLD : transition.in} outTransition={transition.out} on:outrostart={() => (fadingOut = true)}>
    <span class="marker" bind:this={container} />
    {#if type === "media"}
        <!-- on:ended={videoEnded} -->
        <Media {outputId} path={id} {data} {animationStyle} {mirror} {mediaStyle} {fadingOut} {layerable} on:loaded={loaded} />
    {:else if type === "screen"}
        <Window {id} class="media" style="width: 100%;height: 100%;" on:loaded={loaded} />
    {:else if type === "ndi"}
        {#key id}
            <NdiStream screen={{ id, name: "" }} background outputBackground {mirror} {outputId} on:loaded={loaded} />
        {/key}
    {:else if type === "omt"}
        {#key id}
            <OmtStream screen={{ id, name: "" }} background outputBackground {mirror} {outputId} on:loaded={loaded} />
        {/key}
    {:else if type === "blackmagic"}
        <BmdStream screen={{ id, name: "" }} background outputBackground {mirror} {outputId} on:loaded={loaded} />
    {:else if type === "vdo"}
        {#key id}
            <VdoNinjaStream screen={{ id, name: "" }} background outputBackground {outputId} on:loaded={loaded} />
        {/key}
    {:else if type === "camera"}
        <Camera {id} groupId={data.cameraGroup || ""} class="media" style="width: 100%;height: 100%;" on:loaded={loaded} />
    {:else if type === "player" && $playerVideos[id]?.type === "website"}
        {#key id}
            <WebsiteMirror {id} fit={mediaStyle.fit} on:loaded={loaded} />
        {/key}
    {:else if type === "player"}
        <!-- prevent showing controls in output -->
        {#if $special.hideCursor || $playerVideos[id]?.type !== "youtube"}<div class="overlay" />{/if}
        <!-- on:ended={videoEnded} -->
        <Player {outputId} {id} {mirror} on:loaded={loaded} />
    {/if}
    <!-- NT Show: the video has ended -->
    {#if data.ended}
        <div class="black" class:fade={data.ended === "fade_black"} />
    {/if}
</OutputTransition>

<style>
    /* div :global(.media) {
        max-width: 100%;
        max-height: 100%;
    } */

    .black {
        position: absolute;
        inset: 0;
        background-color: black;
        z-index: 2;
    }
    .black.fade {
        animation: toBlack 0.8s ease-in-out;
    }
    @keyframes toBlack {
        from {
            opacity: 0;
        }
    }

    .marker {
        display: none;
    }

    .overlay {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background-color: transparent;
        z-index: 1;
    }
</style>
