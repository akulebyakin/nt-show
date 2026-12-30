<script lang="ts">
    import { onDestroy } from "svelte"
    import { activeDrawerTab, activeEdit, activeFocus, activePage, activePopup, activeProject, activeShow, activeTriggerFunction, dictionary, drawer, drawerOpenedInEdit, drawerTabsData, focusMode, mediaOptions, os, previousShow, projects, quickTextCache, scriptureSettings, selected, showsCache, special } from "../../stores"
    import { DEFAULT_DRAWER_HEIGHT, DEFAULT_WIDTH, MENU_BAR_HEIGHT, PANEL_WIDTHS } from "../../utils/common"
    import { startResizing, stopResizing } from "../../utils/cursor"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import { isShortcutBlocked } from "../../utils/keybindings/bindings"
    import { getNormalizedKey, shouldOpenReplace } from "../../utils/shortcuts"
    import { isTypingTarget } from "../../utils/shortcutsHelper"
    import { binTabs, getActiveBinTab, openBinTab, type BinTab } from "../../utils/binTabs"
    import { simpleMode } from "../../utils/simpleMode"
    import { isHiddenBinTab } from "../../utils/simpleModeParts"
    import { viewMode } from "../../utils/viewModes"
    import Content from "../drawer/Content.svelte"
    import Navigation from "../drawer/Navigation.svelte"
    import { history } from "../helpers/history"
    import { setDrawerTabData } from "../helpers/historyHelpers"
    import Icon from "../helpers/Icon.svelte"
    import { selectTextOnFocus } from "../helpers/inputActions"
    import { setOutput } from "../helpers/output"
    import { loadShows } from "../helpers/setShow"
    import { getLayoutRef } from "../helpers/show"
    import { updateOut } from "../helpers/showActions"
    import Resizeable from "../system/Resizeable.svelte"
    import Info from "./info/Info.svelte"

    const minHeight = 40
    const topHeight = 40
    let maxHeight = window.innerHeight - topHeight - ($os.platform === "win32" ? MENU_BAR_HEIGHT - 0.3 : 0)
    $: height = $drawer.height

    let move = false
    let mouse: null | { x: number; y: number; offsetY: number } = null
    function mousedown(e: any) {
        if (e.target.closest(".search")) return

        startResizing("ns-resize")

        maxHeight = window.innerHeight - topHeight - ($os.platform === "win32" ? MENU_BAR_HEIGHT - 0.3 : 0)
        mouse = {
            x: e.clientX,
            y: e.clientY,
            offsetY: window.innerHeight - height - e.clientY
        }
    }

    // open drawer if autoclosed
    $: if ($activePage === "show" && $drawer.autoclosed) setTimeout(() => drawer.set({ height: $drawer.stored ?? DEFAULT_DRAWER_HEIGHT, stored: null }), 100)

    let animFrame: number | null = null
    function mousemove(e: any) {
        if (!mouse) return

        if ($selected?.id || $selected?.data?.length) selected.set({ id: null, data: [] })

        if (animFrame) return
        animFrame = requestAnimationFrame(() => {
            animFrame = null
            if (!mouse) return

            const newHeight = getHeight(window.innerHeight - e.clientY - mouse.offsetY)
            if (newHeight !== $drawer.height) {
                drawer.set({ height: newHeight, stored: null })

                const isClosed = newHeight <= minHeight
                if (isClosed) drawerOpenedInEdit.set(false)
                else if ($activePage === "edit") drawerOpenedInEdit.set(true)
            }
        })
    }

    function getHeight(height: number) {
        if (height < minHeight * 2) return minHeight
        if (height > maxHeight) return maxHeight
        move = true
        return height
    }

    $: storeHeight = $drawer.stored
    function click(e: any) {
        if ((height > minHeight && e?.target?.closest("button")) || move || e?.target instanceof HTMLInputElement) {
            move = false
            return
        }

        if (height > minHeight) {
            // close drawer
            if (e === null || e?.target.classList.contains("top") || e?.target?.closest(".tab.active")) closeDrawer()
            drawerOpenedInEdit.set(false)
            return
        }

        // open drawer
        drawer.set({ height: storeHeight === null || storeHeight < DEFAULT_DRAWER_HEIGHT ? DEFAULT_DRAWER_HEIGHT : storeHeight, stored: null })
        if ($activePage === "edit") drawerOpenedInEdit.set(true)

        // if drawer is closed when searching, set category to "all"
        if (e === null && ["shows", "overlays", "templates", "media", "audio"].includes($activeDrawerTab)) {
            if ($activeDrawerTab === "media") mediaOptions.update((a) => ({ ...a, view: "all" }))
            setDrawerTabData($activeDrawerTab, "all")
        }
    }

    function closeDrawer() {
        drawer.set({ height: minHeight, stored: height })
        drawerOpenedInEdit.set(false)
    }

    function mouseup(e: any) {
        if (!e.target.closest("input") && !e.target.closest(".contextMenu") && !searchValue.length) searchActive = false

        if (animFrame) {
            cancelAnimationFrame(animFrame)
            animFrame = null
        }
        if (mouse) {
            stopResizing()
            mouse = null
        }
        if (!e.target.closest(".top")) move = false
    }

    onDestroy(() => {
        if (animFrame) cancelAnimationFrame(animFrame)
        if (mouse) stopResizing()
    })

    // songs are in the library in the left column, the bin opens on media instead
    $: if ($activeDrawerTab === "shows") activeDrawerTab.set("media")

    $: activeBinTab = getActiveBinTab($activeDrawerTab, $drawerTabsData[$activeDrawerTab]?.activeSubTab)
    $: activeTab = activeBinTab?.id
    $: visibleTabs = binTabs.filter((a) => $drawerTabsData[a.drawerTab]?.enabled !== false && getAccess(a.drawerTab).global !== "none" && (!$focusMode || !hiddenInFocusMode.includes(a.id)) && (!$simpleMode || !isHiddenBinTab(a.id)))
    function openTab(tab: BinTab) {
        if (activeTab === tab.id) return

        // open visually immediately
        activeTab = tab.id

        // allow click event first
        setTimeout(() => {
            openBinTab(tab)

            // remove focus for search function to work
            setTimeout(() => (document.activeElement as any)?.blur(), 10)
        }, 10)
    }

    // details of the selected item, only open from the start where they are needed all the time
    const infoOpenByDefault = ["scripture", "calendar"]
    $: infoHidden = $simpleMode && !infoOpenByDefault.includes($activeDrawerTab)
    $: infoOpen = !infoHidden && ($special.ntBinInfo?.[$activeDrawerTab] ?? infoOpenByDefault.includes($activeDrawerTab))
    function toggleInfo() {
        // when closed, the click opens the bin
        const open = height <= minHeight ? true : !infoOpen
        special.update((a) => ({ ...a, ntBinInfo: { ...(a.ntBinInfo || {}), [$activeDrawerTab]: open } }))
    }

    // the Bible uses the full height
    $: isFull = $viewMode === "scripture"

    let searchValue = ""
    $: if ($activeDrawerTab) searchValue = ""
    // single space normalization for search input
    const removeWhitespace = (v: string) => v.trim().replace(/\s+/g, " ")
    $: searchValue = removeWhitespace(searchValue) + (searchValue.endsWith(" ") ? " " : "")
    function search() {
        if (storeHeight === null && $drawer.height > minHeight) return

        click(null)
        // if ($activeDrawerTab === "shows") {
        // }
    }

    let firstMatch: null | any = null
    let searchElem: HTMLInputElement | undefined
    async function keydown(e: KeyboardEvent) {
        if (e.shiftKey || e.altKey || isShortcutBlocked(e, "drawer")) return

        const ctrlKey = e.ctrlKey || e.metaKey ? getNormalizedKey(e) : ""

        if (ctrlKey === "f") {
            if ($activePopup === "show" || shouldOpenReplace()) return
            focusSearch()
        } else if (ctrlKey === "d" && !isTypingTarget(document.activeElement)) {
            if (!$selected?.id && !$activeEdit.items.length) click(null)
        } else if (e.key === "Enter") {
            if (document.activeElement !== searchElem || !searchValue.trim().length || !firstMatch) return
            if ($activeDrawerTab !== "shows") return

            let match = $activeShow?.data?.searchInput === true ? { id: $activeShow.id } : firstMatch

            // create from search
            if (match === "SEARCH_CREATE") {
                const name = searchValue.trim()
                quickTextCache.set({ name: name[0]?.toUpperCase() + name.slice(1), text: "", fromSearch: true })
                activePopup.set("show")
                return
            }

            if (!$activeProject) {
                // open the show
                if ($focusMode) activeFocus.set({ id: match.id, type: "show" })
                else activeShow.set({ id: match.id, type: "show" })
                return
            }

            // play
            if (e.ctrlKey || e.metaKey) {
                const showId = match.id
                await loadShows([showId])
                if (!$showsCache[showId]) return

                let layoutRef = getLayoutRef(showId)
                let firstEnabledIndex = layoutRef.findIndex((a) => !a.data.disabled)
                if (firstEnabledIndex === -1) return

                updateOut("active", firstEnabledIndex, layoutRef)
                setOutput("slide", { id: showId, layout: $showsCache[showId].settings.activeLayout, index: firstEnabledIndex })
                return
            }

            searchElem.select()
            const currentIndex = $focusMode ? $activeFocus?.index : $activeShow?.index
            let newIndex = (currentIndex ?? $projects[$activeProject]?.shows?.length - 1) + 1
            if ($activePage === "show") history({ id: "UPDATE", newData: { key: "shows", index: newIndex, data: { id: match.id } }, oldData: { id: $activeProject }, location: { page: "show", id: "project_ref" } })
            if ($focusMode) activeFocus.set({ ...match, index: newIndex, type: "show" })
            else activeShow.set({ ...match, index: newIndex })
            searchValue = ""
        }
    }

    function searchKeydown(e: KeyboardEvent) {
        if (e.key === "Escape") {
            searchActive = false
            searchValue = ""
        }
    }

    $: if ($activeShow?.type === undefined || $activeShow?.type === "show") previousShow.set(JSON.stringify($activeShow))

    let searchActive = false
    $: if (searchActive) {
        setTimeout(() => {
            searchElem?.focus()
        }, 10)
    }
    $: if ($activeTriggerFunction === "drawer_search") focusSearch()
    $: if ($activeTriggerFunction === "drawer_toggle") setTimeout(() => click(null))
    function focusSearch() {
        searchActive = false
        setTimeout(() => (searchActive = true))
    }

    const hiddenInFocusMode = ["templates", "calendar"]
</script>

<svelte:window on:mouseup={mouseup} on:mousemove={mousemove} on:keydown={keydown} />

<!-- <Resizeable id="drawer" side="bottom" minWidth={50}> -->
<section class="drawer" class:isFull style={isFull ? "" : `height: ${height}px;`}>
    <div
        class="top context #drawer_top"
        on:mousedown={mousedown}
        on:click={click}
        on:keydown={() => {
            // does not work and prevents search input keys
            // if (e.key === "Enter" || e.key === " ") {
            //     e.preventDefault()
            //     click(e)
            // }
        }}
    >
        <!-- role="button"
        tabindex="0" -->
        <div class="tabs">
            {#each visibleTabs as tab, i (tab.id)}
                {#if tab.secondary && !visibleTabs[i - 1]?.secondary}<span class="divider"></span>{/if}
                <button id={tab.id} class="tab {tab.subTab ? '' : 'context #drawer_top'}" class:active={activeTab === tab.id} class:iconOnly={tab.secondary} data-title="{translateText(tab.label, $dictionary)} <span style='opacity: 0.7;'>[Ctrl+{binTabs.indexOf(tab) + 1}]</span>" on:click={() => openTab(tab)} on:dblclick={closeDrawer}>
                    {#if tab.secondary}<Icon id={tab.icon} size={1.1} white />{:else}{translateText(tab.label, $dictionary)}{/if}
                </button>
            {/each}
        </div>

        <div class="options">
            {#if searchActive || searchValue.length}
                <div class="searchInput">
                    <input bind:this={searchElem} class="search edit drawer_search" type="text" placeholder={translateText("main.search...", $dictionary)} bind:value={searchValue} on:input={search} on:keydown={searchKeydown} use:selectTextOnFocus />

                    {#if $activeDrawerTab === "scripture"}
                        <span class="autocomplete"><Icon id="autofill" white /></span>
                        <button class="tab iconOnly" data-title={translateText("edit.options")} on:mousedown|stopPropagation on:mouseup|stopPropagation on:click={() => activePopup.set("drawer_search_options")}>
                            <Icon id="options" white={!$scriptureSettings.enterSwapped} />
                        </button>
                    {/if}
                    <button
                        class="tab iconOnly"
                        data-title={translateText("clear.search")}
                        on:click={() => {
                            searchActive = !!searchValue
                            searchValue = ""
                            searchElem?.focus()
                        }}
                    >
                        <Icon id="clear" white />
                    </button>
                </div>
            {:else}
                <button class="tab iconOnly search" data-title={translateText("tabs.search_tip [Ctrl+F]")} on:click={() => (searchActive = true)}>
                    <Icon id="search" size={1.1} white />
                </button>
            {/if}

            {#if !infoHidden}
                <button class="tab iconOnly" class:active={infoOpen && height > minHeight} data-title={translateText("nt.bin_info", $dictionary)} on:click={toggleInfo}>
                    <Icon id="info" size={1.1} white />
                </button>
            {/if}
        </div>
    </div>

    <div class="content">
        {#if !activeBinTab?.subTab}
            <Resizeable id="leftPanelDrawer" defaultWidth={PANEL_WIDTHS.leftPanelDrawer}>
                <Navigation id={$activeDrawerTab} />
            </Resizeable>
        {/if}
        <Content id={$activeDrawerTab} bind:searchValue bind:firstMatch />
        {#if infoOpen}
            <Resizeable id="rightPanelDrawer" defaultWidth={PANEL_WIDTHS.rightPanelDrawer} let:width side="right">
                <div class="right" class:row={width > DEFAULT_WIDTH * 1.8}>
                    <Info id={$activeDrawerTab} />
                </div>
            </Resizeable>
        {/if}
    </div>
</section>

<style>
    section {
        display: flex;
        flex-direction: column;
        width: 100%;
        flex-shrink: 0;
        z-index: 20;

        background-color: var(--primary);

        /* box-shadow: 0 -2px 14px rgb(0 0 0 / 0.12); */
    }

    section.isFull {
        flex: 1;
        min-height: 0;
    }
    .isFull .top {
        cursor: default;
    }

    .top {
        position: relative;
        height: 40px;
        display: flex;
        justify-content: space-between;
        padding-top: 4px;

        border-bottom: 1px solid var(--primary-lighter);
        z-index: 1;
    }
    .top::after {
        content: "";
        background-color: var(--primary-lighter);
        position: absolute;
        top: 0;
        width: 100%;
        height: 4px;
        cursor: ns-resize;
    }

    .tabs,
    .options {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 0 8px;
    }
    .tabs {
        flex: 1;
        min-width: 0;
        overflow-x: auto;
        overflow-y: hidden;
    }
    .tabs::-webkit-scrollbar {
        display: none;
    }

    .divider {
        flex-shrink: 0;
        width: 1px;
        height: 16px;
        margin: 0 4px;
        background-color: var(--border);
    }

    .tab {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        height: 26px;
        padding: 0 12px;

        font: inherit;
        font-size: 13px;
        white-space: nowrap;
        color: var(--text-muted);
        background: none;
        border: none;
        border-radius: var(--radius);
        cursor: pointer;
    }
    .tab.iconOnly {
        padding: 0 7px;
        opacity: 0.75;
    }
    .tab:hover {
        background-color: var(--hover);
    }
    .tab.active {
        font-weight: 600;
        color: var(--text);
        background-color: var(--primary-lighter);
        opacity: 1;
    }

    .searchInput {
        position: relative;
        display: flex;
        align-items: center;
        gap: 2px;
    }
    input.search {
        width: 220px;
        height: 26px;
        padding: 0 10px;

        font: inherit;
        font-size: 13px;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--border);
        border-radius: var(--radius);
    }
    input.search:focus {
        outline: none;
        border-color: var(--secondary);
    }
    input.search::placeholder {
        color: inherit;
        opacity: 0.4;
    }
    .autocomplete {
        display: flex;
        opacity: 0.3;
        pointer-events: none;
    }

    .content {
        display: flex;
        height: calc(100% - 40px);
        justify-content: space-between;
    }

    .right {
        display: contents;
    }
    .right.row :global(.scroll.split) {
        flex-direction: row-reverse;
    }
    .right.row :global(.scroll.split .border) {
        border-inline-end: 2px solid var(--primary-lighter);
        overflow-y: auto;
    }
    /* scripture preview */
    .right.row :global(.scroll.split .zoomed) {
        flex: 1;
    }
</style>
