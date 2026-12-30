<script lang="ts">
    import { onMount } from "svelte"
    import { get } from "svelte/store"
    import { OUTPUT } from "../../../../types/Channels"
    import type { Transition } from "../../../../types/Show"
    import { activeEdit, activePopup, activeShow, overlays, popupData, selected, showsCache, styles, templates, transitionData } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { send } from "../../../utils/request"
    import { changeTransitionType, DEFAULT_TRANSITIONS, getShowTransition, hasOwnTransitions, type TransitionKey } from "../../../utils/showTransitions"
    import { getEffectVariant, isSlideEffect, slideEffects } from "../../../utils/slideEffects"
    import { easings, transitionTypes } from "../../../utils/transitions"
    import { clone } from "../../helpers/array"
    import { history } from "../../helpers/history"
    import { getLayoutRef } from "../../helpers/show"
    import { _show } from "../../helpers/shows"
    import T from "../../helpers/T.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialNumberInput from "../../inputs/MaterialNumberInput.svelte"
    import Tabs from "../Tabs.svelte"
    import TransitionPreview from "./TransitionPreview.svelte"

    let currentValue = $popupData.active || ""

    // UPDATE

    function changeTransition(id: TransitionTypes, key: "type" | "duration" | "easing" | "fadeInOffset" | "custom", value: any, reset = false) {
        if (key === "duration") value = Number(value)

        if ($popupData.trigger) {
            value = { ...styleTransition, [selectedType]: updateSpecific(styleTransition[selectedType] || {}, key, value, reset) }
            currentValue = value
            $popupData.trigger(value)
            return
        }

        if (isItem) {
            // WIP duplicate of SetTime.svelte ++
            let indexes = $activeEdit.items

            value = updateSpecific(slideItemTransition, key, value, reset)
            slideItemTransition = value

            slideItems.forEach((_: any, i: number) => {
                if (!indexes.includes(i)) return

                if (!slideItems[i].actions) slideItems[i].actions = {}
                slideItems[i].actions.transition = value
            })

            if (indexes.some((i) => !slideItems[i])) return
            let actions = indexes.map((i) => slideItems[i].actions)

            if ($activeEdit.type === "overlay" || $activeEdit.type === "template") {
                history({
                    id: "UPDATE",
                    oldData: { id: $activeEdit.id },
                    newData: { key: "items", subkey: "actions", data: actions, indexes },
                    location: { page: "edit", id: $activeEdit.type + "_items", override: "itemaction_" + indexes.join(",") }
                })

                return
            }

            history({
                id: "setItems",
                newData: { style: { key: "actions", values: actions } },
                location: { page: "edit", show: $activeShow!, slide: slideRef.id, items: indexes, override: "itemaction_" + slideRef.id + "_items_" + indexes.join(",") }
            })
        } else if (isSlide) {
            // set value
            value = updateSpecific(currentTransitionFull, key, value, reset)

            // update active
            if (id === "text") slideTextTransition = value
            else slideMediaTransition = value

            let globalValues = $transitionData[id]
            if (value.type === globalValues.type && value.duration === globalValues.duration && value.easing === globalValues.easing && !specificScenatios.find((a) => value[a])) value = undefined

            let type = id === "text" ? "transition" : "mediaTransition"
            let indexes = $selected.data.map((a) => a.index)
            let override = "show#" + $activeShow?.id + "layout#" + _show().get("settings.activeLayout") + "indexes#" + indexes.join(",") + type
            history({ id: "SHOW_LAYOUT", newData: { key: type, data: value, indexes }, location: { page: "show", override } })

            setTimeout(() => {
                send(OUTPUT, ["SHOWS"], get(showsCache))
            }, 500)
        } else if (isStyle) {
            value = { ...styleTransition, [selectedType]: updateSpecific(styleTransition[selectedType] || {}, key, value, reset) }
            if (!$styles[popupDataId]) return

            history({ id: "UPDATE", newData: { key: "transition", data: value }, oldData: { id: popupDataId }, location: { page: "settings", id: "settings_style", override: "style_" + key } })
        } else if (isShowScope) {
            setShowTransition(id, updateSpecific(currentTransitionFull, key, value, reset))
        } else {
            // global
            transitionData.update((a: any) => {
                a[id] = updateSpecific(a[id], key, value, reset)
                return a
            })
        }
    }

    // let updated: string[] = []
    // let updatedTimeout: NodeJS.Timeout | null = null
    function updateSpecific(data: Transition, key: "type" | "duration" | "easing" | "fadeInOffset" | "custom", value: any, reset = false) {
        if (!enableSpecific) return setValue(data, key, value)

        // change all matches if changing "in"
        let changeSpecific = [selectedSpecific]
        if (selectedSpecific === "in") {
            specificScenatios
                .filter((a) => a !== selectedSpecific)
                .forEach((sKey) => {
                    if (!data[sKey] || JSON.stringify(data[sKey]) === JSON.stringify(data[selectedSpecific])) changeSpecific.push(sKey)
                })
        }

        // set data
        changeSpecific.forEach((sKey) => {
            if (reset) {
                delete data[sKey]
            } else {
                if (!data[sKey]) data[sKey] = copyTransition(data)
                data[sKey] = setValue(data[sKey], key, value)
            }
        })

        if (reset) data = { ...data, [key]: value }

        // visually show updated
        // updated = changeSpecific
        // if (updatedTimeout) clearTimeout(updatedTimeout)
        // updatedTimeout = setTimeout(() => {
        //     updated = []
        // }, 800)

        return data
    }

    function setValue(data: any, key: string, value: any) {
        if (key === "type") return changeTransitionType(data, value, DEFAULT_TRANSITIONS[selectedType].duration)
        return { ...data, [key]: value }
    }

    function copyTransition(data: Transition) {
        let delay = data.delay
        data = { type: data.type, duration: data.duration, easing: data.easing }
        if (delay) data.delay = delay
        return clone(data)
    }

    let isItem: boolean = $popupData.action === "transition"
    let isStyle: boolean = $popupData.action === "style_transition" || $popupData.id === "style"
    let popupDataId: string = $popupData.id
    let isSlide: boolean = $selected.id === "slide" && !$popupData.wholeShow
    let ref = isSlide || isItem ? getLayoutRef() : []

    onMount(() => {
        if ($popupData.trigger) return
        popupData.set({})
    })

    // SLIDE/ITEM TRANSITION

    let slideIndex = isItem ? $activeEdit.slide : $selected.data?.[0]?.index
    let slideRef = ref?.[slideIndex] || {}

    let slideItems: any[] = []
    if (isItem) {
        if ($activeEdit.type === "overlay") slideItems = $overlays[$activeEdit.id || ""]?.items || []
        else if ($activeEdit.type === "template") slideItems = $templates[$activeEdit.id || ""]?.items || []
        else slideItems = _show().get("slides")?.[slideRef.id]?.items || []
    }
    let firstItem = slideItems[$activeEdit.items[0]] || {}
    $: slideItemTransition = isItem ? clone(firstItem.actions?.transition || $transitionData.text || clone(DEFAULT_TRANSITIONS.text)) : {}

    let firstSlide = slideRef.data || {}
    $: slideTextTransition = isSlide ? clone(firstSlide.transition || $transitionData.text || clone(DEFAULT_TRANSITIONS.text)) : {}
    $: slideMediaTransition = isSlide ? clone(firstSlide.mediaTransition || $transitionData.media || clone(DEFAULT_TRANSITIONS.media)) : {}

    // STYLE TRANSITION

    let styleTransition: any = { text: {}, media: {} }
    $: styleTransition = currentValue || $styles[popupDataId]?.transition || { text: clone(DEFAULT_TRANSITIONS.text), media: clone(DEFAULT_TRANSITIONS.media) }
    $: styleTextTransition = styleTransition.text || {}
    $: styleMediaTransition = styleTransition.media || {}

    // SCOPE (NT Show): the open presentation or everywhere

    const openShowId = !isItem && !isSlide && !isStyle && !$popupData.trigger && $activeShow && ($activeShow.type || "show") === "show" ? $activeShow.id : ""
    $: showRef = $showsCache[openShowId] ? _show(openShowId).layouts("active").ref()[0] || [] : []
    $: showText = getShowTransition(showRef, "transition")
    $: showMedia = getShowTransition(showRef, "mediaTransition")
    $: showOwn = selectedType === "text" ? showText : showMedia

    // the common transition does nothing in a presentation with its own ones, so start where a choice works
    let scope: string = openShowId && ($popupData.scope === "show" || hasOwnTransitions(getLayoutRef(openShowId))) ? "show" : "all"
    $: isShowScope = scope === "show" && !!showRef.length

    const scopeTabs = {
        show: { id: "show", name: translateText("nt.transition_scope_show"), icon: "show" },
        all: { id: "all", name: translateText("nt.transition_scope_all"), icon: "screen" }
    }

    // sets all slides, or removes their own transitions when there is no value
    function setShowTransition(id: TransitionTypes, value: Transition | undefined) {
        const key: TransitionKey = id === "text" ? "transition" : "mediaTransition"
        const override = "show#" + openShowId + "layout#" + _show().get("settings.activeLayout") + "all#" + key
        history({ id: "SHOW_LAYOUT", newData: { key, data: value }, location: { page: "show", override } })
    }

    // CURRENT TRANSITION

    $: currentTextTransition = clone(isItem ? slideItemTransition : isSlide ? slideTextTransition : isStyle ? styleTextTransition : (isShowScope && showText.first) || $transitionData.text)
    $: currentMediaTransition = clone(isSlide ? slideMediaTransition : isStyle ? styleMediaTransition : (isShowScope && showMedia.first) || $transitionData.media)

    type TransitionTypes = "text" | "media"
    const slideLabel = isSlide ? translateText(" transition.current_slide") : ""
    const transitionTabs = {
        text: { id: "text", name: translateText("transition.slide_transition") + slideLabel, icon: "slide" },
        media: { id: "media", name: translateText("transition.background_transition") + slideLabel, icon: "image" }
    }
    let selectedType: TransitionTypes = "text"

    $: currentTransitionFull = selectedType === "text" ? currentTextTransition : currentMediaTransition
    let currentTransition = currentTransitionFull
    $: if (currentTransitionFull && enableSpecific !== undefined && selectedSpecific) updateTransition()
    function updateTransition() {
        currentTransition = currentTransitionFull
        if (enableSpecific) currentTransition = currentTransitionFull[selectedSpecific] || currentTransitionFull
    }

    $: isDisabled = currentTransition.type === "none"
    $: durationValue = currentTransition.duration ?? 0.5
    $: easingValue = currentTransition.easing ?? "sine"

    // SPECIFIC

    const SPECIFIC_SCENARIOS = ["in", "out", "between"]
    const specificTabs = {
        in: { id: "in", name: translateText("transition.in"), icon: "down" },
        out: { id: "out", name: translateText("transition.out"), icon: "up" },
        between: { id: "between", name: translateText("transition.between"), icon: "arrow_forward" }
    }
    const specificTabsMedia = {
        in: specificTabs.in,
        out: specificTabs.out
    }
    let specificScenatios = clone(SPECIFIC_SCENARIOS)
    $: if (isItem || selectedType === "media") specificScenatios = specificScenatios.slice(0, 2)
    else specificScenatios = clone(SPECIFIC_SCENARIOS)

    let enableSpecific = false
    let selectedSpecific: string = specificScenatios[0]
    $: if (specificScenatios.find((a) => currentTransitionFull?.[a]) || showMore) {
        enableSpecific = true
    } else {
        selectedSpecific = specificScenatios[0]
        enableSpecific = false
    }

    // RESET

    function reset() {
        if (isShowScope) {
            setShowTransition(selectedType, undefined)
            return
        }

        // delete any custom slide transitions
        if (isSlide) {
            let type = selectedType === "text" ? "transition" : "mediaTransition"
            let indexes = $selected.data.map((a) => a.index)
            let override = "show#" + $activeShow?.id + "layout#" + _show().get("settings.activeLayout") + "indexes#" + indexes.join(",") + type
            if (selectedType === "text") slideTextTransition = {}
            else slideMediaTransition = {}

            history({ id: "SHOW_LAYOUT", newData: { key: type, data: undefined, indexes }, location: { page: "show", override } })

            setTimeout(() => activePopup.set(null))
            return
        }

        const defaults = DEFAULT_TRANSITIONS[selectedType]

        Object.keys(defaults).forEach((key) => {
            let defaultValue = defaults[key]
            // @ts-ignore
            changeTransition(selectedType, key, isItem ? $transitionData[selectedType][key] || defaultValue : defaultValue, true)
        })
    }

    // CUSTOM VALUES

    const SLIDE_DIRECTIONS = ["left_right", "right_left", "bottom_top", "top_bottom"]
    const directionLabels = { left_right: "edit.left_right", right_left: "edit.right_left", bottom_top: "edit.bottom_top", top_bottom: "edit.top_bottom" }

    $: variants = currentTransition.type === "slide" ? SLIDE_DIRECTIONS : slideEffects[currentTransition.type]?.variants || []
    $: variantOptions = variants.map((value) => ({ value, label: translateText(directionLabels[value] || `transition.variant_${value}`) }))

    $: slideDirection = currentTransition.type === "slide" ? currentTransition.custom?.direction || SLIDE_DIRECTIONS[0] : getEffectVariant(currentTransition.type, currentTransition.custom)
    const getCorrectedDirection = (value: string, _updater: any = null) => {
        // Svelte uses the inverse of the In for the out, so it makes sense to invert this
        if (selectedSpecific === "out" && currentTransition.type === "slide") {
            if (value === "left_right") return "right_left"
            if (value === "right_left") return "left_right"
            if (value === "bottom_top") return "top_bottom"
            if (value === "top_bottom") return "bottom_top"
        }
        return value
    }
    $: correctedSlideDirection = getCorrectedDirection(slideDirection, selectedSpecific)

    // GROUPS (NT Show), the same as in PowerPoint

    const GROUPS = [undefined, "subtle", "exciting", "dynamic"] as const
    const groupedTypes = GROUPS.map((group) => ({ name: `transition.group_${group || "basic"}`, types: transitionTypes.filter((a) => a.group === group) }))
    let hoveredType = ""

    let showMore = false
</script>

<MaterialButton class="popup-options {showMore ? 'active' : ''}" icon="options" iconSize={1.3} title={showMore ? "actions.close" : "create_show.more_options"} on:click={() => (showMore = !showMore)} white />

{#if showMore}
    <MaterialButton class="popup-reset" icon="reset" iconSize={1.1} title="actions.reset" on:click={reset} white />
{/if}

<!-- SCOPE -->
{#if showRef.length}
    <Tabs tabs={scopeTabs} bind:active={scope} style="font-weight: normal;margin-bottom: 10px;" />
{/if}

<!-- ITEM (TEXT) / MEDIA -->
{#if !isItem}
    <Tabs tabs={transitionTabs} bind:active={selectedType} style="font-weight: normal;" />
{/if}

{#if showOwn.first && (!isShowScope || showOwn.mixed)}
    <div class="note">
        <p><T id={isShowScope ? "nt.transition_mixed" : "nt.transition_own"} /></p>
        {#if !isShowScope}
            <MaterialButton variant="outlined" on:click={() => setShowTransition(selectedType, undefined)}>
                <T id="nt.transition_use_common" />
            </MaterialButton>
        {/if}
    </div>
{/if}

<!-- SPECIFIC -->

{#if enableSpecific}
    <Tabs tabs={selectedType === "media" ? specificTabsMedia : specificTabs} bind:active={selectedSpecific} style="font-weight: normal;" />
{:else if showMore}
    <MaterialButton variant="outlined" style="font-weight: normal;" on:click={() => (enableSpecific = true)}>
        <T id="transition.specific" />
    </MaterialButton>
{/if}

<!-- TYPE -->

<div class="groups">
    {#each groupedTypes as group}
        <p class="group"><T id={group.name} /></p>
        <div class="types">
            {#each group.types as type}
                {@const isActive = type.id === currentTransition.type}
                <div role="none" on:mouseenter={() => (hoveredType = type.id)} on:mouseleave={() => (hoveredType = "")}>
                    <MaterialButton showOutline={isActive} {isActive} style={type.id === "none" ? "font-style: italic;" : ""} on:click={() => changeTransition(selectedType, "type", type.id)}>
                        <TransitionPreview type={type.id} custom={isActive ? currentTransition.custom : undefined} playing={hoveredType === type.id} />
                        <span class="name"><T id={type.name} /></span>
                    </MaterialButton>
                </div>
            {/each}
        </div>
    {/each}
</div>

{#if variantOptions.length}
    <MaterialDropdown label="transition.{SLIDE_DIRECTIONS.includes(variants[0]) ? 'direction' : 'variant'}" style="margin-bottom: 10px;" options={variantOptions} value={correctedSlideDirection} on:change={(e) => changeTransition(selectedType, "custom", { ...(currentTransition.custom || {}), direction: getCorrectedDirection(e.detail) })} />
{/if}

<InputRow>
    <!-- defaultValue={selectedType === "media" ? 0.8 : 0.5} -->
    <MaterialNumberInput label="transition.duration" disabled={isDisabled} value={durationValue / 1000} max={20} step={0.1} on:change={(e) => changeTransition(selectedType, "duration", e.detail * 1000)} />
    <!-- defaultValue="sine" -->
    <MaterialDropdown label="transition.easing" disabled={isDisabled} options={easings.map((a) => ({ ...a, label: translateText(a.label) }))} value={easingValue} on:change={(e) => changeTransition(selectedType, "easing", e.detail)} />
</InputRow>

{#if showMore && selectedType === "text" && !isSlideEffect(currentTransition.type)}
    <MaterialNumberInput label="transition.fade_in_offset (%)" disabled={isDisabled} value={currentTransition?.fadeInOffset ?? 50} defaultValue={50} max={100} step={10} on:change={(e) => changeTransition(selectedType, "fadeInOffset", e.detail)} />
{/if}

<style>
    .note {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-top: 10px;
    }
    .note p {
        opacity: 0.8;
        font-size: 0.9em;
        white-space: normal;
    }
    .note :global(button) {
        flex-shrink: 0;
        font-weight: normal;
    }

    .groups {
        max-height: 45vh;
        margin: 10px 0;
        overflow-y: auto;
    }
    .group {
        padding: 5px 0;
        font-size: 0.85em;
        opacity: 0.7;
    }

    .types {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
        gap: 5px;
        padding-bottom: 8px;
    }

    .types :global(button) {
        width: 100%;
        height: 100%;
        font-weight: normal;
        border: 2px solid var(--primary-lighter) !important;

        padding: 6px 4px;
        flex-direction: column;
        justify-content: flex-start;
        gap: 5px;
    }
    .name {
        font-size: 0.8em;
        line-height: 1.2;
        text-align: center;
        white-space: normal;
    }
</style>
