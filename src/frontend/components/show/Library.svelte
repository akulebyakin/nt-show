<!-- NT Show: the song library at the top of the left column. Songs are listed only here, the bin below the slides is for media, audio and timers. -->

<script lang="ts">
    import type { ShowList } from "../../../types/Show"
    import { activePopup, activeProfile, activeShow, categories, dictionary, drawerTabsData, sortedShowsList } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import { simpleMode } from "../../utils/simpleMode"
    import { formatSearch, showSearch } from "../../utils/search"
    import VirtualList from "../drawer/VirtualList.svelte"
    import { keysToID, sortObject } from "../helpers/array"
    import { setDrawerTabData } from "../helpers/historyHelpers"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import ShowButton from "../inputs/ShowButton.svelte"
    import PanelSection from "../main/PanelSection.svelte"
    import SelectElem from "../system/SelectElem.svelte"

    $: profile = $activeProfile ? getAccess("shows") : {}
    $: readOnly = profile.global === "read"

    $: visibleShows = $sortedShowsList.filter((a) => a && !a.private && profile[a.category || ""] !== "none" && !$categories[a.category || ""]?.isArchive)

    // the category is remembered where the old song bin kept it
    // the categories are hidden in the simple mode
    $: activeId = $simpleMode ? "all" : $drawerTabsData.shows?.activeSubTab || "all"
    $: if (activeId !== "all" && !$categories[activeId]) setDrawerTabData("shows", "all")

    // empty categories are left out, unless it is the one that is open
    $: visibleCategories = sortObject(
        keysToID($categories).filter((a) => !a.isArchive && profile[a.id] !== "none"),
        "name"
    ) as any[]
    $: categoryItems = visibleCategories.map((a) => ({ id: a.id, name: translateText(a.name, $dictionary) || a.name, icon: a.icon || "noIcon", count: visibleShows.filter((b) => b.category === a.id).length })).filter((a) => a.count > 0 || a.id === activeId)
    $: items = [{ id: "all", name: translateText("nt.all_songs", $dictionary), icon: "all", custom: false, count: visibleShows.length }, ...categoryItems.map((a) => ({ ...a, custom: true }))]

    let searchValue = ""
    $: query = searchValue.trim()
    $: isSearching = formatSearch(query).trim().length > 1

    let list: ShowList[] = []
    $: categoryShows = activeId === "all" ? visibleShows : visibleShows.filter((a) => a.category === activeId)
    $: list = isSearching ? showSearch(query, categoryShows) : categoryShows

    function open(id: string) {
        setDrawerTabData("shows", id)
    }

    function searchKeydown(e: KeyboardEvent) {
        if (e.key === "Escape") {
            searchValue = ""
            ;(e.target as HTMLInputElement)?.blur()
        } else if (e.key === "Enter" && list[0]) {
            activeShow.set({ id: list[0].id, type: "show" })
        }
    }

    // a short list takes only the room it needs
    const ROW_HEIGHT = 26
    // the playlists below need the room on a small screen
    $: maxRows = windowHeight < 1000 ? 5 : 9
    let windowHeight = 1000
    $: listHeight = Math.max(ROW_HEIGHT, Math.min(list.length, maxRows) * ROW_HEIGHT)
</script>

<svelte:window bind:innerHeight={windowHeight} />

<PanelSection id="library" class="library" title="nt.library" collapsible>
    <svelte:fragment slot="actions">
        {#if !readOnly}
            <span class="actions">
                <button class="action" data-title={translateText("actions.import [Ctrl+I]", $dictionary)} aria-label={translateText("actions.import", $dictionary)} on:click={() => activePopup.set("import")}>
                    <Icon id="import" size={0.95} white />
                </button>
                <button id="newShowBtn" class="action" data-title={translateText("new.show [Ctrl+N]", $dictionary)} aria-label={translateText("new.show", $dictionary)} on:click={() => activePopup.set("show")}>
                    <Icon id="add" size={1.05} white />
                </button>
            </span>
        {/if}
    </svelte:fragment>

    {#if !$simpleMode}
        <div class="categories">
            {#each items as item}
                <button class="category" class:active={activeId === item.id} on:click={() => open(item.id)}>
                    <Icon id={item.icon} custom={item.custom} size={0.8} white />
                    <span class="name">{item.name}</span>
                    <span class="count">{item.count}</span>
                </button>
            {/each}
        </div>
    {/if}

    <label class="search">
        <Icon id="search" size={0.85} white />
        <input type="text" placeholder={translateText("nt.library_search", $dictionary)} bind:value={searchValue} on:keydown={searchKeydown} />
        {#if searchValue}
            <button class="clearSearch" aria-label={translateText("clear.search", $dictionary)} on:click={() => (searchValue = "")}><Icon id="close" size={0.8} white /></button>
        {/if}
    </label>

    {#if list.length}
        <div class="songs {readOnly ? '' : 'context #drawer_show'}" style="height: {listHeight}px;">
            {#key `${activeId}_${isSearching}`}
                <VirtualList items={list} let:item={show} itemHeight={ROW_HEIGHT} activeIndex={list.findIndex((a) => a.id === $activeShow?.id)}>
                    <SelectElem id="show_drawer" data={{ id: show.id }} shiftRange={list} draggable>
                        <ShowButton id={show.id} {show} class="#drawer_show_button" match={isSearching ? show.match || null : null} searchValue={query} />
                    </SelectElem>
                </VirtualList>
            {/key}
        </div>
    {:else}
        <p class="empty">
            {#if isSearching}
                <T id="empty.search" />
            {:else}
                <T id="empty.shows" />
            {/if}
        </p>
    {/if}
</PanelSection>

<style>
    .actions {
        display: flex;
        gap: 2px;
    }
    .action {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 22px;

        color: var(--text);
        background: none;
        border: none;
        border-radius: var(--radius);
        opacity: 0.75;
        cursor: pointer;
    }
    .action:hover {
        opacity: 1;
        background-color: var(--control);
    }

    /* categories as chips */

    .categories {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        padding: 0 2px;
    }
    .category {
        display: flex;
        align-items: center;
        gap: 5px;
        max-width: 100%;
        height: 24px;
        padding: 0 8px;

        font-family: inherit;
        font-size: 12px;
        color: var(--text);
        background-color: var(--control);
        border: 1px solid transparent;
        border-radius: var(--radius);
        cursor: pointer;
    }
    .category:hover {
        background-color: var(--control-hover);
    }
    .category.active {
        font-weight: 600;
        background-color: var(--accent-fill);
        color: var(--accent-fill-text);
    }
    .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .count {
        font-size: 11px;
        color: var(--text-muted);
        font-variant-numeric: tabular-nums;
    }

    /* search */

    .search {
        display: flex;
        align-items: center;
        gap: 6px;
        height: 28px;
        margin: 0 2px;
        padding: 0 8px;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: var(--radius);
        opacity: 0.85;
    }
    .search:focus-within {
        opacity: 1;
        border-color: var(--secondary);
    }
    .search input {
        flex: 1;
        min-width: 0;
        font-family: inherit;
        font-size: 12.5px;
        color: var(--text);
        background: none;
        border: none;
        outline: none;
    }
    .clearSearch {
        display: flex;
        background: none;
        border: none;
        opacity: 0.6;
        cursor: pointer;
    }

    /* songs */

    .songs {
        display: flex;
        flex-direction: column;
        min-height: 0;
    }
    /* the name takes the whole row, there is no date column here */
    .songs :global(.cell) {
        width: 100% !important;
        max-width: 100% !important;
    }
    .songs :global(.cell + .cell) {
        display: none;
    }
    .songs :global(button) {
        min-height: 26px;
        font-size: 13px;
        border-radius: var(--radius);
    }

    /* same rows as in the playlists */
    .songs :global(button.tab.isActive) {
        background-color: var(--row-selected) !important;
        box-shadow: inset 0 0 0 1px var(--row-outline) !important;
    }
    .songs :global(button.tab.showOutline) {
        outline: none;
        box-shadow: inset 3px 0 0 var(--outline-color) !important;
    }

    .category.active .count {
        color: inherit;
        opacity: 0.8;
    }

    .empty {
        padding: 6px 8px;
        font-size: 12px;
        color: var(--text-muted);
    }
</style>
