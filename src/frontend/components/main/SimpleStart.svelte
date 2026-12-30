<!-- NT Show: the first steps in the simple mode, when nothing is open -->

<script lang="ts">
    import { activePopup } from "../../stores"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import Center from "../system/Center.svelte"
    import { chooseAndImport, popularFormats } from "./popups/transfer/importFormats"

    const powerpoint = popularFormats.find((a) => a.id === "powerpoint")!
</script>

<Center>
    <div class="start">
        <h2><T id="nt.simple_start" /></h2>

        <div class="cards">
            <button id="simpleOpenFile" on:click={() => chooseAndImport(powerpoint, null)}>
                <Icon id="import" size={2} white />
                <b><T id="nt.simple_open" /></b>
                <span><T id="nt.simple_open_hint" /></span>
            </button>
            <button id="simpleNew" on:click={() => activePopup.set("show")}>
                <Icon id="add" size={2} white />
                <b><T id="nt.simple_new" /></b>
                <span><T id="nt.simple_new_hint" /></span>
            </button>
        </div>

        <p><T id="nt.simple_start_hint" /></p>
    </div>
</Center>

<style>
    .start {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 18px;
        padding: 20px;
        text-align: center;
    }

    h2 {
        font-size: 1.3em;
        font-weight: 600;
        color: var(--text);
        overflow: initial;
    }

    .cards {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 12px;
    }
    button {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        width: 230px;
        padding: 24px 16px;

        font-family: inherit;
        font-size: 1em;
        color: var(--text);
        background-color: var(--control);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        cursor: pointer;
    }
    button:hover {
        background-color: var(--control-hover);
    }

    button span,
    p {
        font-size: 0.85em;
        line-height: 1.4;
        white-space: normal;
        color: var(--text-muted);
    }
</style>
