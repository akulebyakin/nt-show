<!-- NT Show: titled section of a side panel -->

<script lang="ts">
    import { dictionary, special } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"

    export let id = ""
    export let title = ""
    /** can be folded by clicking on the title, the state is remembered by id */
    export let collapsible = false
    export let closedByDefault = false

    $: isOpen = !collapsible || ($special.ntSections?.[id] ?? !closedByDefault)

    function toggle() {
        special.update((a) => ({ ...a, ntSections: { ...(a.ntSections || {}), [id]: !isOpen } }))
    }
</script>

<section class={$$props.class || ""} class:isOpen>
    <header>
        {#if collapsible}
            <button class="title" aria-expanded={isOpen} on:click={toggle}>
                <p>{translateText(title, $dictionary)}</p>
                <span class="arrow" class:isOpen><Icon id="arrow_right" size={0.8} white /></span>
            </button>
        {:else}
            <p class="title">{translateText(title, $dictionary)}</p>
        {/if}

        <slot name="actions" />
    </header>

    {#if isOpen}
        <slot />
    {/if}
</section>

<style>
    section {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
        flex-shrink: 0;
    }

    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-height: 18px;
    }

    .title {
        flex: 1;
        min-width: 0;

        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        text-align: start;
        color: var(--text-muted);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .title p {
        overflow: hidden;
        text-overflow: ellipsis;
    }

    button.title {
        display: flex;
        align-items: center;
        gap: 4px;
        background: none;
        border: none;
        font-family: inherit;
        cursor: pointer;
    }
    button.title:hover {
        color: var(--text);
    }

    .arrow {
        display: flex;
        opacity: 0.7;
        transition: transform 0.15s ease;
    }
    .arrow.isOpen {
        transform: rotate(90deg);
    }
</style>
