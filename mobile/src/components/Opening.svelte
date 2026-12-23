<!-- A presentation is being turned into slides on the computer, or could not be read. -->
<script lang="ts">
    import { fade } from "svelte/transition"
    import { opening } from "../lib/remote"

    $: name = ($opening?.path.split(/[\\/]/).pop() || "").replace(/\.[^.]+$/, "")
    // a presentation that has its slides already opens at once: no flashing message
    let slow = false
    let timer: any = null
    $: wait($opening?.path || "")
    function wait(path: string) {
        clearTimeout(timer)
        slow = false
        if (path) timer = setTimeout(() => (slow = true), 500)
    }
</script>

{#if $opening && (slow || $opening.failed)}
    <div class="note" role="status" transition:fade={{ duration: 120 }}>
        <span>{$opening.failed ? `Не удалось открыть «${name}»` : `Готовлю слайды «${name}»…`}</span>
        <button on:click={() => opening.set(null)}>{$opening.failed ? "Закрыть" : "Отменить"}</button>
    </div>
{/if}

<style>
    .note {
        position: absolute;
        left: 16px;
        right: 16px;
        top: calc(var(--sat) + 6px);
        z-index: 29;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 4px 4px 4px 14px;
        border-radius: 14px;
        background: var(--surface);
        box-shadow:
            0 10px 30px rgba(0, 0, 0, 0.6),
            0 0 0 1px #3a3a3e;
        font-size: 14px;
        font-weight: 600;
    }
    span {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    button {
        min-height: 44px;
        padding: 0 12px;
        flex-shrink: 0;
        border: none;
        background: none;
        color: var(--accent);
        font-size: 14px;
        font-weight: 700;
    }
</style>
