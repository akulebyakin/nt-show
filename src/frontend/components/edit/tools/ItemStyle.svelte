<script lang="ts">
    import type { Item } from "../../../../types/Show"
    import { activeEdit, activeShow, showsCache } from "../../../stores"
    import { wait } from "../../../utils/common"
    import { clone } from "../../helpers/array"
    import { history } from "../../helpers/history"
    import { percentageToAspectRatio, stylePosToPercentage } from "../../helpers/output"
    import { getLayoutRef } from "../../helpers/show"
    import { getStyles } from "../../helpers/style"
    import { addFilterString, addStyleString } from "../scripts/textStyle"
    import { getEditGroup, getMatchingPositions } from "../scripts/matchItems"
    import { getEditTargets } from "../scripts/multiSlide"
    import { setBoxInputValue } from "../values/boxes"
    import { itemSections } from "../values/item"
    import EditValues from "./EditValues.svelte"

    export let allSlideItems: Item[]
    export let item: Item | null

    let currentItemSections = clone(itemSections)
    $: isTextbox = (item?.type || "text") === "text"
    $: {
        currentItemSections = clone(itemSections)
        if (!isTextbox) delete currentItemSections.shape_outside
        dataChanged()
    }

    let data: { [key: string]: string } = {}

    $: if (item !== undefined) updateData()
    function updateData() {
        data = getStyles(item?.style, true)
        dataChanged()
    }

    // $: if (data) dataChanged()
    function dataChanged() {
        // gradient
        const styles = getStyles(item?.style)
        const isGradient = styles.background?.includes("gradient")
        if (isGradient) data["background-color"] = styles.background

        // setBoxInputValue({ icon: "", edit: itemEditValues }, "default", "background-opacity", "hidden", isGradient || !data["background-color"])

        const transform = data["transform"] || ""
        const showPerspective = transform.includes("rotateX") && !transform.includes("rotateX(0deg)")
        setBoxInputValue(currentItemSections, "transform", "perspective", "hidden", !showPerspective)

        data = stylePosToPercentage(data)
    }

    $: itemBackFilters = getStyles(item?.style)["backdrop-filter"]
    // $: if (itemBackFilters) getItemFilters()
    // function getItemFilters() {
    //     if (!item) return

    //     itemEditValues.backdrop_filters?.inputs.forEach((a) => {
    //         a.flat().forEach((filter) => {
    //             let value = backdropFilters?.[filter.key || ""]
    //             if (value) filter.values.value = value
    //         })
    //     })
    // }

    async function updateStyle(e: any) {
        let input = e.detail
        input = percentageToAspectRatio(input)

        if (input.id === "backdrop-filter" || input.id === "transform") {
            let oldString = input.id === "backdrop-filter" ? itemBackFilters : data[input.id]
            input.value = addFilterString(oldString || "", [input.key, input.value])
            input.key = input.id
        }

        // gradient colors
        if (input.id === "style" && input.key === "background-color") {
            // set "background" value instead of "background-color"
            if (typeof input.value !== "string") input.value = ""
            if (input.value.includes("gradient")) input.key = "background"
            // reset "background" value
            else if (data.background) {
                updateStyle({ detail: { ...input, key: "background", value: "" } })
                await wait(10)
            }
        }

        let allItems: number[] = clone($activeEdit.items)

        // update all items if nothing is selected
        if (!allItems.length) allSlideItems.forEach((_item, i) => allItems.push(i))

        /////

        let ref = getLayoutRef()
        let slides: string[] = [ref[$activeEdit.slide ?? ""]?.id]
        let slideItems: number[][] = [allItems]
        let showSlides = $showsCache[$activeShow?.id || ""]?.slides || {}

        // get all selected slides
        const targets = $activeEdit.id || input.id.includes("CSS") ? [] : getEditTargets(allItems)
        const group = getEditGroup(targets, `item_${input.id}_${input.key || ""}`)
        if (targets.length > 1) {
            slides = targets.map((a) => a.id)
            slideItems = targets.map((a) => a.items)
        }

        /////

        let values: { [key: string]: string[] } = {}

        // get relative value
        let relativeValue = 0
        const openedItems = ($activeEdit.id ? null : showSlides[slides[0]]?.items) || allSlideItems
        const getNumber = (item: Item | undefined) => Number(getStyles(item?.style, true)?.[input.key] || "0")
        if (input.relative) {
            // the value in the input is from the last item
            relativeValue = Number(input.value.replace("px", "")) - getNumber(openedItems[Math.max(...allItems)])
        }

        slides.forEach((slide, i) => {
            if (!slideItems[i].length) return
            values[slide] = []

            // the other slides get the same position as the opened one, no matter where their items were
            const positions = input.relative && i > 0 ? getMatchingPositions(openedItems, showSlides[slide].items, slideItems[i], getNumber, (index) => getNumber(openedItems[index]) + relativeValue) : null

            // loop through all items
            slideItems[i].forEach((itemIndex, j) => {
                let currentSlideItem = showSlides[slide]?.items?.[itemIndex] || allSlideItems[itemIndex]
                if (!currentSlideItem) return

                let newValue = input.value
                if (input.relative) newValue = (positions ? positions[j] : getNumber(currentSlideItem) + relativeValue) + "px"

                values[slide].push(addStyleString(currentSlideItem.style, [input.key, newValue]))
            })
        })

        if (input.id.includes("CSS")) {
            values = { [slides[0]]: [input.value] }
            // only change one selected
            allItems = [allItems[0]]
        }

        if (!Object.values(values).length) return

        if ($activeEdit.id) {
            history({
                id: "UPDATE",
                oldData: { id: $activeEdit.id },
                newData: { key: "items", subkey: "style", data: Object.values(values)[0], indexes: allItems },
                location: { page: "edit", id: $activeEdit.type + "_items", override: true }
            })
            return
        }

        slides.forEach((slide, i) => {
            if (!slideItems[i].length) return
            history({
                id: "setItems",
                newData: { style: { key: "style", values: values[slide] } },
                location: { page: "edit", show: $activeShow!, slide, items: slideItems[i], override: "slideitem_" + slide + "_items_" + slideItems[i].join(",") },
                group
            })
        })
    }

    function updateStyle2(e: any) {
        const input = e.detail
        input.value = input.values.value
        input.input = input.type

        if (input.key === "left" || input.key === "top" || input.key === "width" || input.key === "height") input.relative = true

        updateStyle({ detail: input })
    }
</script>

<EditValues sections={currentItemSections} {item} styles={data} type="item" on:change={updateStyle2} />
