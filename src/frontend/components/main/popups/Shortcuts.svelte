<script lang="ts">
    import { actions, activePage, activePopup, activeProfile, dictionary, os, profiles, settingsTab, special } from "../../../stores"
    import { getAllActions, getAllBindings } from "../../../utils/keybindings/actions"
    import { getBindings, type ShortcutAction } from "../../../utils/keybindings/bindings"
    import { formatCombo } from "../../../utils/keybindings/combos"
    import { translateText } from "../../../utils/language"
    import HRule from "../../input/HRule.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    $: isMac = $os.platform === "darwin"
    $: custom = getAllBindings($special.keybindings, $actions)
    $: list = getAllActions($actions, $os.platform || "").filter((a) => getBindings(a, custom).length)
    $: categories = [...new Set(list.map((a) => a.category))]

    const getKeys = (action: ShortcutAction, _updater: any) =>
        getBindings(action, custom)
            .map((a) => formatCombo(a, isMac))
            .join(" / ")

    // these can't be changed
    const fixed = {
        "nt.keys_close": ["Escape"],
        "nt.keys_delete": ["Delete", "Backspace"],
        "actions.change_drawer_item": ["Mod+ArrowLeft", "Mod+ArrowRight"],
        "actions.change_drawer_category": ["Mod+ArrowUp", "Mod+ArrowDown"],
        "context.addToProject": ["Enter"],
        "media.play": ["Mod+Enter"]
    }

    $: canCustomize = $profiles[$activeProfile || ""]?.access.settings?.shortcuts !== "none"
    function customize() {
        activePopup.set(null)
        settingsTab.set("shortcuts")
        activePage.set("settings")
    }
</script>

<main>
    {#if canCustomize}
        <MaterialButton variant="outlined" icon="edit" on:click={customize}>{translateText("nt.keys_customize", $dictionary)}</MaterialButton>
    {/if}

    {#each categories as category}
        <HRule title={category} />
        {#each list.filter((a) => a.category === category) as action}
            <div>
                <p>{action.name || translateText(action.label, $dictionary)}</p>
                <span class="shortcut">{getKeys(action, custom)}</span>
            </div>
        {/each}
    {/each}

    <HRule title="nt.keys_fixed" />
    {#each Object.entries(fixed) as [id, combos]}
        <div>
            <p>{translateText(id, $dictionary)}</p>
            <span class="shortcut">{combos.map((a) => formatCombo(a, isMac)).join(" / ")}</span>
        </div>
    {/each}
</main>

<style>
    main {
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    main div {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        padding-inline-start: 10px;
    }

    .shortcut {
        background-color: var(--primary-darker);
        border: 2px solid var(--primary-lighter);
        border-radius: 3px;

        font-size: 0.9em;
        text-align: center;

        padding: 4px 10px;
        min-width: 160px;
    }
</style>
