<script lang="ts">
    import { haptic } from "../lib/native"
    import { filesView } from "../lib/settings"
    import Files from "./Files.svelte"
    import Music from "./Music.svelte"

    const VIEWS = [
        { id: "files", name: "Файлы" },
        { id: "music", name: "Музыка" }
    ] as const
</script>

<div class="screen">
    <div class="views">
        {#each VIEWS as view (view.id)}
            <button class:on={$filesView === view.id} aria-pressed={$filesView === view.id} on:click={() => (haptic(), ($filesView = view.id))}>{view.name}</button>
        {/each}
    </div>
    {#if $filesView === "music"}<Music />{:else}<Files />{/if}
</div>

<style>
    .screen {
        --files-bottom: calc(max(28px, calc(var(--sab) - 6px)) + 76px);
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: calc(var(--sat) + 13px) 16px 0;
        overflow: hidden;
    }
    .views {
        display: flex;
        gap: 18px;
        flex-shrink: 0;
    }
    .views button {
        min-height: 44px;
        padding: 0;
        border: none;
        background: none;
        color: #66666c;
        font-size: 32px;
        font-weight: 800;
        letter-spacing: -1px;
        line-height: 1;
    }
    .views button.on {
        color: var(--text);
    }
    /* split screen: the files need the room more than the heading */
    @media (max-height: 560px) {
        .screen {
            padding-top: calc(var(--sat) + 8px);
        }
        .views button {
            min-height: 34px;
            font-size: 18px;
            letter-spacing: -0.3px;
        }
    }
</style>
