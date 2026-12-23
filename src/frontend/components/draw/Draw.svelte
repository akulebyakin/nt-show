<script lang="ts">
    import { drawSettings, drawTool } from "../../stores"
    import Fill from "./Fill.svelte"
    import Paint from "./Paint.svelte"
    import Particles from "./Particles.svelte"
    import Spot from "./Spot.svelte"

    $: tool = $drawTool
    $: settings = $drawSettings[tool] || {}
</script>

<Fill settings={$drawSettings.fill || {}} active={tool === "fill"} />

{#if tool === "paint"}
    <Paint {settings} />
{:else if tool === "focus"}
    <Spot type="focus" {settings} />
{:else if tool === "pointer"}
    <Spot type="pointer" {settings} />
{:else if tool === "particles"}
    <Particles {settings} />
{/if}

<!-- zoom is directly used in <Zoomed /> -->
