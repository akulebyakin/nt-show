<!-- NT Show: one line at the bottom of a list that hides what does not match -->

<script lang="ts">
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"

    export let value = ""

    function keydown(e: KeyboardEvent) {
        if (e.key !== "Escape") return
        value = ""
        ;(e.target as HTMLInputElement).blur()
    }
</script>

<label>
    <Icon id="search" size={0.85} white />
    <input type="text" class="edit" placeholder={translateText("nt.filter", $dictionary)} bind:value on:keydown={keydown} />
    {#if value}
        <button aria-label={translateText("clear.general", $dictionary)} on:click={() => (value = "")}><Icon id="close" size={0.8} white /></button>
    {/if}
</label>

<style>
    label {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
        height: 26px;
        padding: 0 14px;

        color: var(--text-muted);
        background-color: var(--primary-darkest);
        border-top: 1px solid var(--primary-lighter);
    }
    label:focus-within {
        color: var(--text);
        border-color: var(--secondary);
    }

    input {
        flex: 1;
        min-width: 0;
        font-family: inherit;
        font-size: 12px;
        color: var(--text);
        background: none;
        border: none;
        outline: none;
    }
    input::placeholder {
        color: var(--text-muted);
    }

    button {
        display: flex;
        color: inherit;
        background: none;
        border: none;
        cursor: pointer;
    }
</style>
