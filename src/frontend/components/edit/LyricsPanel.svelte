<!-- NT Show: lyrics of the whole song and the order of its parts, under the canvas -->

<script lang="ts">
    import { dictionary, resized, showsCache } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import TextEditor from "../show/TextEditor.svelte"
    import Resizeable from "../system/Resizeable.svelte"
    import Arrangement from "./Arrangement.svelte"

    export let showId: string
    export let isLocked = false

    const HEIGHT = 200
    const CLOSED = 38

    $: isClosed = ($resized.editLyrics ?? HEIGHT) <= CLOSED

    function toggle() {
        resized.update((a) => ({ ...a, editLyrics: isClosed ? HEIGHT : CLOSED }))
    }

    let itemIndex = 0
    let maxTextboxes = 0
</script>

<Resizeable id="editLyrics" side="bottom" defaultWidth={HEIGHT} minWidth={CLOSED} maxWidth={500}>
    <div class="panel" class:isClosed>
        <div class="lyrics">
            <header>
                <button class="title" aria-expanded={!isClosed} on:click={toggle}>
                    <span class="arrow" class:isOpen={!isClosed}><Icon id="arrow_right" size={0.8} white /></span>
                    <b>{translateText("nt.lyrics", $dictionary)}</b>
                    <span class="hint">{translateText("nt.lyrics_hint", $dictionary)}</span>
                </button>

                <!-- slides with more than one text (like two languages) -->
                {#if !isClosed && maxTextboxes > 1}
                    <div class="boxes">
                        {#each Array.from({ length: maxTextboxes + 1 }) as _, i}
                            <button class:active={itemIndex === i} on:click={() => (itemIndex = i)}>{i ? i : translateText("category.all", $dictionary)}</button>
                        {/each}
                    </div>
                {/if}
            </header>

            {#if !isClosed}
                <div class="text">
                    {#key showId}
                        <TextEditor currentShow={$showsCache[showId]} compact bind:itemIndex bind:maxTextboxes />
                    {/key}
                </div>
            {/if}
        </div>

        {#if !isClosed}
            <Arrangement {showId} {isLocked} />
        {/if}
    </div>
</Resizeable>

<style>
    .panel {
        height: 100%;
        display: flex;
        background-color: var(--primary-darker);
        border-top: 1px solid var(--border);
    }

    .lyrics {
        flex: 1;
        min-width: 0;
        padding: 10px 16px;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        height: 18px;
        flex-shrink: 0;
    }

    button {
        font-family: inherit;
        background: none;
        border: none;
        cursor: pointer;
    }

    .title {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        font-size: 11px;
        color: var(--text-muted);
        white-space: nowrap;
    }
    .title b {
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
    }
    .title:hover {
        color: var(--text);
    }
    .hint {
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .arrow {
        display: flex;
        transition: transform 0.15s ease;
    }
    .arrow.isOpen {
        transform: rotate(90deg);
    }

    .boxes {
        display: flex;
        flex-shrink: 0;
        gap: 2px;
    }
    .boxes button {
        padding: 1px 7px;
        font-size: 11px;
        color: var(--text-muted);
        border-radius: 4px;
    }
    .boxes button.active {
        color: var(--text);
        background-color: var(--selected);
    }

    .text {
        flex: 1;
        min-height: 0;
        position: relative;
        background-color: var(--primary-darkest);
        border: 1px solid var(--border);
        border-radius: var(--radius);
    }
    .text:focus-within {
        border-color: var(--secondary);
    }
</style>
