<!-- NT Show: the keys of PowerPoint in the right column of the simple mode, in the place of the advanced functions -->

<script lang="ts">
    import { dictionary } from "../../stores"
    import { newToast } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import { setSimpleMode } from "../../utils/simpleMode"
    import PanelSection from "./PanelSection.svelte"

    const tips = [
        { key: "nt.simple_key_click", text: "nt.simple_tip_click" },
        { key: "F5", text: "nt.simple_tip_start" },
        { key: "← →", text: "nt.simple_tip_arrows" },
        { key: "Esc", text: "nt.simple_tip_clear" }
    ]

    function showAll() {
        setSimpleMode(false)
        newToast("nt.simple_turned_off")
    }
</script>

<div class="help">
    <PanelSection id="simpleHelp" title="nt.simple_help" collapsible>
        <ul>
            {#each tips as tip}
                <li><span class="key">{translateText(tip.key, $dictionary)}</span><span>{translateText(tip.text, $dictionary)}</span></li>
            {/each}
        </ul>
    </PanelSection>

    <button on:click={showAll}>{translateText("nt.simple_show_all", $dictionary)}</button>
</div>

<style>
    .help {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 14px;
        border-top: 1px solid var(--border);
    }

    ul {
        display: flex;
        flex-direction: column;
        gap: 8px;
        list-style: none;
    }
    li {
        display: flex;
        align-items: baseline;
        gap: 10px;
        font-size: 12.5px;
        line-height: 1.35;
    }
    li span {
        white-space: normal;
    }
    .key {
        flex-shrink: 0;
        min-width: 58px;
        padding: 2px 6px;

        font-size: 11.5px;
        text-align: center;
        background-color: var(--control);
        border: 1px solid var(--border);
        border-radius: var(--radius);
    }

    button {
        height: 30px;
        font-family: inherit;
        font-size: 12.5px;
        color: var(--text-muted);
        background: none;
        border: 1px solid var(--border);
        border-radius: var(--radius);
        cursor: pointer;
    }
    button:hover {
        color: var(--text);
        background-color: var(--hover);
    }
</style>
