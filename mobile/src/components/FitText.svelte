<!-- Words as large as the box allows. For narrow blocks, where the slide drawn as it is would be too small to read. -->
<script lang="ts">
    import { afterUpdate, onMount } from "svelte"

    export let text: string

    let box: HTMLElement
    let words: HTMLElement

    function fit() {
        if (!box || !words) return
        let low = 9
        let high = 72
        while (low < high) {
            const size = Math.ceil((low + high) / 2)
            words.style.fontSize = `${size}px`
            if (words.scrollHeight <= box.clientHeight && words.scrollWidth <= box.clientWidth) low = size
            else high = size - 1
        }
        words.style.fontSize = `${low}px`
    }
    onMount(() => {
        const observer = new ResizeObserver(fit)
        observer.observe(box)
        // the app's font changes the width of the words once it is loaded
        document.fonts?.ready.then(fit)
        return () => observer.disconnect()
    })
    afterUpdate(fit)
</script>

<span class="fit"><span class="box" bind:this={box}><span class="words" bind:this={words}>{text}</span></span></span>

<style>
    .fit {
        position: absolute;
        inset: 8px;
    }
    .box {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
    }
    .words {
        width: 100%;
        max-height: none;
        flex-shrink: 0;
        white-space: pre-line;
        text-align: center;
        line-height: 1.2;
        font-weight: 700;
        color: #fff;
        text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
    }
</style>
