<script lang="ts">
    import Files from "./Files.svelte"
</script>

<div class="screen">
    <h1>Файлы</h1>
    <Files />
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
    h1 {
        margin: 0;
        font-size: 32px;
        font-weight: 800;
        letter-spacing: -1px;
    }
    /* split screen: the files need the room more than the heading */
    @media (max-height: 560px) {
        .screen {
            padding-top: calc(var(--sat) + 8px);
        }
        h1 {
            display: none;
        }
    }
</style>
