<script lang="ts">
    import type { Item, ItemType, Line, Slide } from "../../../types/Show"
    import type { TabsObj } from "../../../types/Tabs"
    import { activeEdit, activeShow, copyPasteEdit, overlays, showsCache, storedEditMenuState, templates } from "../../stores"
    import { getAccess } from "../../utils/profile"
    import { simpleMode } from "../../utils/simpleMode"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import { clone } from "../helpers/array"
    import { history } from "../helpers/history"
    import { getLayoutRef, isSlideLocked } from "../helpers/show"
    import { _show } from "../helpers/shows"
    import { getStyles } from "../helpers/style"
    import FloatingInputs from "../input/FloatingInputs.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Tabs from "../main/Tabs.svelte"
    import Center from "../system/Center.svelte"
    import { getBoxStyle, getFilterStyle, getItemStyle, getSlideStyle, setBoxStyle, setFilterStyle, setItemStyle, setSlideStyle } from "./scripts/itemClipboard"
    import CloudSaved from "./CloudSaved.svelte"
    import { getEditGroup } from "./scripts/matchItems"
    import { copyItemStyleToTargets, getEditIndexes, getEditTargets } from "./scripts/multiSlide"
    import { DEFAULT_ITEM_STYLE } from "./scripts/itemHelpers"
    import { addStyleString } from "./scripts/textStyle"
    import BoxStyle from "./tools/BoxStyle.svelte"
    import ItemStyle from "./tools/ItemStyle.svelte"
    import MultiSlideBar from "./tools/MultiSlideBar.svelte"
    import OverlayStyle from "./tools/OverlayStyle.svelte"
    import SlideFilters from "./tools/SlideFilters.svelte"
    import SlideStyle from "./tools/SlideStyle.svelte"
    import ThemeTools from "./tools/ThemeTools.svelte"
    import TemplateStyle from "./tools/TemplateStyle.svelte"
    import { itemBoxes } from "./values/boxes"

    let tabs: TabsObj = {
        text: { name: "items.text", icon: "text" },
        item: { name: "nt.item_object", icon: "item" },
        slide: { name: "tools.slide", icon: "options" },
        theme: { name: "nt.theme", icon: "templates" },
        filters: { name: "edit.filters", icon: "filter", overflow: true }
    }
    let active: string = Object.keys(tabs)[0]
    $: tabs.text.icon = item?.type && itemBoxes[item.type] ? itemBoxes[item.type]!.icon : "text"
    $: tabs.slide.name = $activeEdit.type === "template" ? "nt.theme" : "tools.slide"
    $: tabs.text.name = (item?.type || "text") === "text" ? "nt.item_text" : "items." + item?.type

    $: activeId = $activeEdit.id || ""
    $: activeSlide = $activeEdit.slide ?? -1

    // is not template or overlay
    $: isShow = !activeId
    $: tabs.filters.remove = !isShow || $simpleMode // TODO: set filters in template / overlay ? ( && $activeEdit.type !== "template")
    $: tabs.theme.remove = !isShow
    $: tabs.slide.remove = (!isShow && $activeEdit.type !== "template" && $activeEdit.type !== "overlay") || templateTextMode
    $: if ((tabs.slide.remove && active === "slide") || (tabs.filters.remove && active === "filters") || (tabs.theme.remove && active === "theme")) active = "text"

    $: templateTextMode = $activeEdit.type === "template" && $templates[activeId]?.settings?.mode === "text"
    $: if (templateTextMode) {
        tabs.item.remove = true
        // tabs.slide.remove = true
    } else {
        tabs.item.remove = false
        // tabs.slide.remove = false
    }
    $: templateItemMode = $activeEdit.type === "template" && $templates[activeId]?.settings?.mode === "item"
    $: if (templateItemMode) {
        if (active === "text") active = "item"
        tabs.text.remove = true
    } else {
        tabs.text.remove = false
    }

    $: showIsActive = $activeShow && ($activeShow.type === undefined || $activeShow.type === "show")
    $: editSlideSelected = $activeEdit.slide !== null && $activeEdit.slide !== undefined
    $: activeIsShow = $activeShow && ($activeShow.type || "show") === "show"

    let slides: Slide[] = []
    $: if (allSlideItems && (($activeEdit?.id && editSlideSelected) || showIsActive))
        slides = _show($activeEdit?.id || $activeShow?.id)
            .slides()
            .get()

    $: isEmpty = !allSlideItems?.length
    $: tabs.item.disabled = isEmpty
    let previousCount = 0
    $: if (isEmpty || activeId || activeSlide) {
        previousCount = 0
    }
    $: if (item !== undefined) itemChanged()
    function itemChanged() {
        if (item === null) {
            if (active === "text" || active === "item") active = "text"
            tabs.text.disabled = true
            return
        }

        let currentCount = allSlideItems.length
        if (previousCount === currentCount) return
        previousCount = currentCount

        tabs.text.disabled = false
    }

    $: ref = getLayoutRef("active", $showsCache)

    $: if (editSlideSelected && activeIsShow && ref.length <= activeSlide && ref.length > 0) activeEdit.set({ slide: 0, items: [], showId: $activeShow?.id })

    let allSlideItems: Item[] = []
    $: {
        if ($activeEdit.type === "overlay") allSlideItems = clone($overlays[activeId]?.items || [])
        else if ($activeEdit.type === "template") allSlideItems = clone($templates[activeId]?.items || [])
        else allSlideItems = editSlideSelected && activeIsShow && ref.length > activeSlide ? clone(_show().slides([ref[activeSlide]?.id]).get("items")[0] || []) : []
    }
    const getItemsByIndex = (array: number[]): Item[] => array.map((i) => allSlideItems[i])

    // select active items or all items
    $: items = $activeEdit.items.length ? getItemsByIndex([...$activeEdit.items].sort((a, b) => a - b)) : allSlideItems
    // select last item
    $: item = items?.length ? items[items.length - 1] : null

    // COPY

    $: itemType = active === "text" ? item?.type || "text" : ""
    $: type = `${active}${itemType}`
    function copyStyle() {
        const styles = getItemsStyle()

        copyPasteEdit.update((a) => {
            a[type] = styles
            return a
        })

        console.log("COPIED STYLE", $copyPasteEdit)
    }

    function clearClipboard() {
        copyPasteEdit.update((a) => {
            delete a[type]
            return a
        })
    }

    function getItemsStyle(_updater: any = null) {
        if (!items?.length) return [getCurrentStyle()]
        return items.map((item) => getCurrentStyle(item))
    }

    function getCurrentStyle(item: Item | null = null) {
        if (active === "text" && item) return getBoxStyle(item)
        if (active === "item" && item) return getItemStyle(item)
        if (active === "slide") return getSlideStyle()
        if (active === "filters") return getFilterStyle()
        return null
    }

    // PASTE

    function pasteStyle(applyToAll = false, applyToFollowing = false) {
        let styles = $copyPasteEdit[type]
        if (!Array.isArray(styles)) return

        // get selected slide(s)
        let slides: any[] = []
        if ($activeEdit.type === "overlay") slides = [$overlays[activeId]]
        else if ($activeEdit.type === "template") slides = [$templates[activeId]]
        else {
            let activeSlides: string[] = []
            // all slides
            if (applyToAll) activeSlides = []
            // active slide & any other selected slides
            else activeSlides = getEditTargets([]).map(({ id }) => id)

            slides = _show().slides(activeSlides).get()
        }

        slides = clone(slides)

        setNewStyle()
        function setNewStyle() {
            if (active === "text") return setBoxStyle(styles, slides, itemType as ItemType)
            if (active === "item") return setItemStyle(styles, slides)
            if (active === "slide") return setSlideStyle(styles[0], slides)
            if (active === "filters") {
                let indexes: number[] = []
                if (applyToFollowing) indexes = ref.map((_, i) => i).filter((a) => a >= activeSlide)
                else if (applyToAll) indexes = ref.map((_, i) => i)
                else indexes = getEditIndexes()

                return setFilterStyle(styles[0], indexes)
            }
        }
    }

    // RESET

    function reset() {
        if (!isShow) {
            if (active === "item") {
                history({
                    id: "UPDATE",
                    oldData: { id: $activeEdit.id },
                    newData: { key: "items", subkey: "style", data: DEFAULT_ITEM_STYLE, indexes: $activeEdit.items },
                    location: { page: "edit", id: $activeEdit.type + "_items", override: true }
                })
                return
            }

            if (active === "slide") {
                if ($activeEdit.type !== "template") return

                let id = $activeEdit?.id || ""
                history({ id: "UPDATE", newData: { key: "settings", data: {} }, oldData: { id }, location: { page: "edit", id: "template_settings", override: id } })
                return
            }

            if (active !== "text") return

            if ($activeEdit.type === "overlay") overlays.update(updateItemValues)
            else if ($activeEdit.type === "template") templates.update(updateItemValues)

            function updateItemValues(a: any) {
                if (!a[$activeEdit.id!]?.items) return

                $activeEdit.items.forEach((i: number) => {
                    if (!a[$activeEdit.id!].items[i]?.lines) return

                    delete a[$activeEdit.id!].items[i].autoFontSize

                    a[$activeEdit.id!].items[i].lines.forEach((line: Line) => {
                        line.text?.forEach((text) => {
                            text.style = ""
                        })
                    })
                })

                a[$activeEdit.id!].modified = Date.now()
                return a
            }

            return
        }

        let ref = getLayoutRef()
        let slideId = ref[activeSlide]?.id
        if (!slideId) return

        storedEditMenuState.set({})

        // active slide & any other selected slides
        const pickedItems = $activeEdit.items.length ? $activeEdit.items : allSlideItems.map((_, i) => i)
        const resetItems = active === "text" ? pickedItems.filter((i) => (allSlideItems[i]?.type || "text") === (item?.type || "text")) : pickedItems
        const targets = getEditTargets(resetItems)
        const group = getEditGroup(targets, "reset_" + active)

        if (active === "item") {
            targets.forEach(({ id: slide, items }) => {
                if (!items.length) return
                history({
                    id: "setStyle",
                    newData: { style: { key: "style", values: [DEFAULT_ITEM_STYLE] } },
                    location: { page: "edit", show: $activeShow!, slide, items },
                    group
                })
            })
            return
        }

        if (active === "filters") {
            let indexes = getEditIndexes()
            if (!indexes.length) return

            const filterGroup = `reset_filters_${Date.now()}`
            history({ id: "SHOW_LAYOUT", newData: { key: "filterEnabled", data: undefined, indexes }, group: filterGroup }) // pre 1.4.4
            history({ id: "SHOW_LAYOUT", newData: { key: "filter", data: undefined, indexes }, group: filterGroup }) // pre 1.5.0
            history({ id: "SHOW_LAYOUT", newData: { key: "backdrop-filter", data: undefined, indexes }, group: filterGroup })
            return
        }

        if (active === "slide") {
            targets.forEach(({ id: slide }) => {
                history({
                    id: "slideStyle",
                    oldData: { style: _show().slides([slide]).get("settings")[0] },
                    newData: { style: {} },
                    location: { page: "edit", show: $activeShow!, slide },
                    group
                })
            })
            return
        }

        if (active !== "text") return

        let deleteKeys = ["textFit", "specialStyle", "scrolling"]
        // reset timer/icon/media/mirror etc. style
        const itemKeyReset = !!(item && item[item.type || ""])
        if (itemKeyReset) deleteKeys = [item!.type!]

        targets.forEach(({ id: slide, items }, i) => {
            // the content of e.g. media or timers is only reset on the active slide
            if (!items.length || (itemKeyReset && i > 0)) return

            const slideItems: Item[] = clone(_show().slides([slide]).get("items")[0] || [])
            const values = items.map((index) => (slideItems[index]?.lines || []).map((line) => (line.text || []).map((text) => ({ ...text, style: "" }))))
            if (values.some((lines) => lines.length)) {
                history({
                    id: "textStyle",
                    newData: { style: { key: "text", values } },
                    location: { page: "edit", show: $activeShow!, slide, items },
                    group
                })
            }

            deleteKeys.forEach((key) => {
                history({
                    id: "setItems",
                    newData: { style: { key, values: [undefined] } },
                    location: { page: "edit", show: $activeShow!, slide, items, id: key },
                    group
                })
            })
        })

        // WIP refresh edit tools after resetting
    }

    function keydown(e: KeyboardEvent) {
        if (document.activeElement?.closest(".edit")) return

        // move items with arrow keys
        if (e.key.includes("Arrow") && $activeEdit.items.length) {
            e.preventDefault()

            const key = ["ArrowLeft", "ArrowRight"].includes(e.key) ? "left" : "top"
            let value = ["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 1
            if (e.ctrlKey || e.metaKey) value *= 10

            let selectedItems: number[] = $activeEdit.items || allSlideItems.map((_, i) => i)
            if (!selectedItems.length) return

            let values: string[] = []

            selectedItems.forEach((index) => {
                let item = allSlideItems[index]
                if (!item) return

                let previousItemValue = Number(getStyles(item.style, true)?.[key] || "0")
                let newValue = previousItemValue + value + "px"

                values.push(addStyleString(item.style, [key, newValue]))
            })

            if (activeId) {
                history({
                    id: "UPDATE",
                    oldData: { id: activeId },
                    newData: { key: "items", subkey: "style", data: values, indexes: selectedItems },
                    location: { page: "edit", id: $activeEdit.type + "_items", override: true }
                })
                return
            }

            let ref = getLayoutRef()
            let slideId = ref[activeSlide ?? ""]?.id

            const targets = getEditTargets(selectedItems)
            const group = getEditGroup(targets, "arrow_" + key)
            history({
                id: "setItems",
                newData: { style: { key: "style", values } },
                location: { page: "edit", show: $activeShow!, slide: slideId, items: selectedItems, override: "slideitem_" + slideId + "_items_" + selectedItems.join(",") },
                group
            })
            copyItemStyleToTargets(targets, [key], group)
        }
    }

    $: slideActive = !!((slides?.length && showIsActive && activeSlide !== null) || activeId)
    let profile = getAccess("shows")

    $: currentShow = $showsCache[$activeShow?.id || ""]
    $: isLocked = activeId ? false : currentShow?.locked || isSlideLocked($activeShow?.id || "", ref[activeSlide]?.id || "", currentShow) || profile.global === "read" || profile[currentShow?.category || ""] === "read"
    // $: isDefault = $activeEdit.type === "overlay" ? $overlays[activeId || ""]?.isDefault : $activeEdit.type === "template" ? $templates[activeId || ""]?.isDefault : false
    $: overflowHidden = !!(isShow || $activeEdit.type === "template" || $activeEdit.type === "overlay")

    $: currentCopied = $copyPasteEdit[type]
    $: currentItemStyle = getItemsStyle($showsCache[$activeEdit?.id || $activeShow?.id || ""])
    $: copiedStyleDifferent = currentCopied && JSON.stringify(currentCopied) !== JSON.stringify(currentItemStyle)

    // function copyToCreateData() {
    //     const slide = $activeEdit?.type === "overlay" ? $overlays[activeId || ""] : $activeEdit?.type === "template" ? $templates[activeId || ""] : null
    //     if (!slide) return

    //     const newSlide = {
    //         isDefault: true,
    //         name: slide.name,
    //         color: slide.color || null,
    //         category: slide.category,
    //         items: trimItems(clone(slide.items))
    //         // settings
    //     } as typeof slide

    //     navigator.clipboard.writeText(JSON.stringify(newSlide))
    //     newToast("Copied!")

    //     function trimItems(items: Item[]) {
    //         items.forEach((item) => {
    //             if (item.type === "text") delete item.type

    //             item.lines?.forEach((line, lineIndex) => {
    //                 line.align = (line.align || "").replaceAll(";;", ";")
    //                 if (line.align === ";") line.align = ""

    //                 line.text.forEach((text) => {
    //                     text.value = text.value ? (lineIndex + 1).toString() : ""
    //                     text.style = text.style.replace("color:#FFFFFF;", "")
    //                 })
    //             })
    //         })
    //         return items
    //     }
    // }

    // custom local fonts (likely from PPT import)
    $: customLocalFonts = showIsActive ? $showsCache[$activeEdit?.id || $activeShow?.id || ""]?.settings?.customFonts || [] : []
</script>

<svelte:window on:keydown={keydown} />

<div class="main border editTools">
    {#if slideActive && !isLocked}
        <Tabs {tabs} bind:active {overflowHidden} plain />

        <!-- a theme is always for the whole song -->
        {#if isShow && active !== "theme"}
            <MultiSlideBar />
        {/if}

        {#if active === "text"}
            <div class="content">
                {#if item}
                    {#key item.type || "text"}
                        <BoxStyle id={item?.type || "text"} bind:allSlideItems bind:item {customLocalFonts} />
                    {/key}
                {:else}
                    <Center faded>
                        <T id="empty.items" />
                    </Center>
                {/if}
            </div>
        {:else if active === "item"}
            <div class="content">
                <ItemStyle bind:allSlideItems bind:item />
            </div>
        {:else if active === "theme"}
            <div class="content">
                <ThemeTools />
            </div>
        {:else if active === "filters"}
            <div class="content">
                <SlideFilters />
            </div>
        {:else if active === "slide"}
            <div class="content">
                {#if $activeEdit.type === "template"}
                    <TemplateStyle bind:allSlideItems />
                {:else if $activeEdit.type === "overlay"}
                    <OverlayStyle bind:allSlideItems />
                {:else}
                    <SlideStyle bind:allSlideItems />
                {/if}
            </div>
        {/if}

        {#if active !== "theme" && (item || active === "slide" || active === "filters")}
            <FloatingInputs>
                {#if copiedStyleDifferent}
                    <MaterialButton icon="paste" title="actions.paste" on:click={() => pasteStyle()}>
                        <T id="actions.paste" />
                    </MaterialButton>

                    <div class="divider"></div>
                {/if}
                {#if currentCopied && !copiedStyleDifferent}
                    {#if isShow}
                        {#if active === "filters"}
                            <MaterialButton icon="down" title="actions.to_following" on:click={() => pasteStyle(false, true)}>
                                <!-- <T id="actions.to_following" /> -->
                            </MaterialButton>

                            <div class="divider"></div>
                        {/if}
                        <MaterialButton icon="paste" title="actions.to_all" on:click={() => pasteStyle(true)}>
                            <T id="actions.to_all" />
                        </MaterialButton>
                    {/if}
                {:else}
                    <MaterialButton disabled={!currentItemStyle?.length} title="actions.copy" on:click={copyStyle}>
                        <Icon id="copy" white={copiedStyleDifferent} />
                        {#if !copiedStyleDifferent}<T id="actions.copy" />{/if}
                    </MaterialButton>
                {/if}

                <div class="divider"></div>

                <!-- && !copiedStyleDifferent -->
                {#if currentCopied}
                    <MaterialButton icon="clear" title="clear.general: formats.clipboard" on:click={clearClipboard}></MaterialButton>
                {:else}
                    <MaterialButton icon="reset" title="actions.reset" on:click={reset}>
                        <!-- {#if !isShow}<T id="actions.reset" />{/if} -->
                    </MaterialButton>
                {/if}
            </FloatingInputs>
        {/if}

        <!-- <span style="display: flex;flex-wrap: wrap;white-space: nowrap;">
            {#if $activeEdit.type === "template" || $activeEdit.type === "overlay"}
                <Button style="flex: 1;" title={translateText("actions.copy")} on:click={copyToCreateData} dark center>
                    <Icon id="copy" right />
                    DEV: Copy to "createData"
                </Button>
            {/if}
        </span> -->
    {:else if isLocked}
        <Center faded>
            <Icon id="lock" size={2} white />
            <p style="margin-top: 8px;"><T id="output.state_locked" /></p>
        </Center>
    {:else}
        <Center faded>
            <T id="empty.slides" />
        </Center>
    {/if}
</div>

<CloudSaved />

<style>
    .main {
        position: relative;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        height: 100%;
    }

    .content {
        height: 100%;
        overflow-y: auto;
        overflow-x: hidden;

        padding-bottom: 50px;
    }
    .content :global(section) {
        padding: 10px;
        /* flex: 1; */
        /* height: 100%; */
    }
    .content :global(section div) {
        display: flex;
        justify-content: space-between;
    }
</style>
