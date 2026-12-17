<!-- NT Show: library categories at the top of the left column, a click opens the category in the bin below the slides -->

<script lang="ts">
    import type { TrimmedShow } from "../../../types/Show"
    import { activeDrawerTab, activeProfile, categories, drawer, drawerTabsData, shows } from "../../stores"
    import { hasNewerUpdate } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import { openDrawer } from "../edit/scripts/edit"
    import { keysToID, sortObject } from "../helpers/array"
    import { setDrawerTabData } from "../helpers/historyHelpers"
    import Icon from "../helpers/Icon.svelte"
    import PanelSection from "../main/PanelSection.svelte"

    $: profile = $activeProfile ? getAccess("shows") : {}

    let currentShows: TrimmedShow[] = []
    $: if ($shows) updateShows()
    async function updateShows() {
        if (await hasNewerUpdate("LIBRARY_COUNT", 200)) return
        currentShows = Object.values($shows)
    }

    $: visibleShows = currentShows.filter((a) => a && !a.private && profile[a.category || ""] !== "none" && !$categories[a.category || ""]?.isArchive)
    $: visibleCategories = sortObject(
        keysToID($categories).filter((a) => !a.isArchive && profile[a.id] !== "none"),
        "name"
    ) as any[]

    $: items = [{ id: "all", name: translateText("nt.all_songs"), icon: "all", custom: false, count: visibleShows.length }, ...visibleCategories.map((a) => ({ id: a.id, name: translateText(a.name) || a.name, icon: a.icon || "noIcon", custom: true, count: visibleShows.filter((b) => b.category === a.id).length }))]

    $: activeId = $activeDrawerTab === "shows" && $drawer.height > 40 ? $drawerTabsData.shows?.activeSubTab : ""

    function open(id: string) {
        openDrawer("shows")
        setDrawerTabData("shows", id)
    }
</script>

<PanelSection id="library" class="library" title="nt.library" collapsible>
    <div class="items">
        {#each items as item}
            <button class="item" class:active={activeId === item.id} on:click={() => open(item.id)}>
                <Icon id={item.icon} custom={item.custom} size={0.85} white />
                <span class="name">{item.name}</span>
                <span class="count">{item.count}</span>
            </button>
        {/each}
    </div>
</PanelSection>

<style>
    .items {
        display: flex;
        flex-direction: column;
        gap: 2px;

        max-height: 152px;
        overflow-y: auto;
    }

    .item {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
        height: 28px;
        padding: 0 8px;

        font-family: inherit;
        font-size: 13px;
        color: var(--text);
        text-align: start;
        background: none;
        border: none;
        border-radius: 6px;
        cursor: pointer;
    }
    .item:hover {
        background-color: var(--control);
    }
    .item.active {
        background-color: var(--selected);
    }

    .name {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .count {
        font-size: 11px;
        color: var(--text-muted);
        font-variant-numeric: tabular-nums;
    }
</style>
