<script lang="ts">
    import { sanitizeHtml } from "../../utils/sanitize"
    import { uid } from "uid"
    import { Main } from "../../../types/IPC/Main"
    import { sendMain } from "../../IPC/main"
    import { activePopup, activeProject, activeShow, editingProjectTemplate, focusMode, openToolsTab, outputs, projects, projectTemplates, selected, shows, showsCache, slidesOptions, special, styles, templates } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import { simpleMode } from "../../utils/simpleMode"
    import { clone, keysToID, sortByName } from "../helpers/array"
    import { duplicate } from "../helpers/clipboard"
    import { history } from "../helpers/history"
    import Icon from "../helpers/Icon.svelte"
    import { allOutputsHasStyleTemplate, getFirstActiveOutput } from "../helpers/output"
    import { removeTemplatesFromShow } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../inputs/MaterialDropdown.svelte"
    import Arrangement from "../edit/Arrangement.svelte"
    import HeaderTools from "./HeaderTools.svelte"
    import { arrangementOpen } from "./headerTools"

    export let showId: string
    export let hideOptions = false
    export let projectIndex: number | undefined = undefined

    let profile = getAccess("shows")
    $: isLocked = currentShow?.locked || profile.global === "read" || profile[currentShow?.category || ""] === "read"

    $: currentShow = $showsCache[showId]
    $: hasReference = !!currentShow?.reference
    $: layouts = currentShow?.layouts

    $: isTemplate = !!$editingProjectTemplate
    $: projectId = isTemplate ? $editingProjectTemplate : $activeProject
    $: store = isTemplate ? projectTemplates : projects
    $: project = $store[projectId!]

    let notes: { text: string; id: string; title: string; icon: string; tab: string } | null = null
    $: if (layouts || currentShow) updateNotes()
    function updateNotes() {
        notes = null

        const metadataValues = Object.values(currentShow.meta || {}).filter((a) => a !== currentShow?.name)
        const metadataText = metadataValues.reduce((v, a) => (v += a), "")
        if (metadataText.length) {
            const divider = "; "
            const text = metadataValues
                .filter((a) => a?.length)
                .join(divider)
                .replaceAll("<br>", " ")
            notes = { text: text, id: "metadata", title: "tools.metadata", icon: "info", tab: "metadata" }
            return
        }
    }

    const openTab = (e: Event, id: string) => {
        if (e.target?.closest("a")) {
            e.preventDefault()
            const url = (e.target as HTMLElement).closest("a")?.getAttribute("href") || ""
            sendMain(Main.URL, url)
            return
        }

        openToolsTab.set(id)
    }

    let listScrollY = 0

    function toggleShowLock() {
        const shouldBeLocked = !currentShow?.locked

        showsCache.update((a) => {
            if (!a[showId]) return a
            a[showId].locked = shouldBeLocked

            removeTemplatesFromShow(showId)
            return a
        })
        shows.update((a) => {
            if (shouldBeLocked) a[showId].locked = true
            else delete a[showId].locked
            return a
        })
    }

    // LAYOUT

    $: projectLayout = $focusMode && projectIndex !== undefined ? project?.shows?.[projectIndex]?.layout : undefined
    $: activeLayout = projectLayout || currentShow?.settings?.activeLayout
    $: activeLayoutData = layouts?.[activeLayout] || Object.values(layouts || {})[0]

    $: sortedLayouts = sortByName(keysToID(layouts || {}))
    $: multipleLayouts = sortedLayouts.length > 1

    function setLayout(layoutId: string) {
        if (!$showsCache[showId]) return

        let layoutInfo: any = clone(sortedLayouts.find((layout) => layout.id === layoutId))
        if (layoutInfo?.id) delete layoutInfo.id

        showsCache.update((a) => {
            if (a[showId]) {
                if (!a[showId].settings) a[showId].settings = { activeLayout: "", template: null }
                a[showId].settings.activeLayout = layoutId
            }
            return a
        })

        // set active layout in project
        if (sortedLayouts?.length < 2) return
        const showIndex = projectIndex !== undefined ? projectIndex : $activeShow?.index
        if (($focusMode || $activeShow?.type === undefined || $activeShow?.type === "show") && showIndex !== undefined && projectId && project?.shows?.[showIndex]) {
            store.update((a) => {
                if (a[projectId!]?.shows?.[showIndex]) {
                    a[projectId!].shows[showIndex].layout = layoutId
                    a[projectId!].shows[showIndex].layoutInfo = layoutInfo
                }
                return a
            })
        }
    }

    function addLayout(e: any = null) {
        const layoutId = uid()
        const name = e === null ? "" : e.detail

        if (!name) {
            setTimeout(() => {
                selected.set({ id: "layout", data: [{ id: layoutId }] })
                activePopup.set("rename")
            })
        }

        const ctrlKey = false // e.detail.ctrl
        if (!ctrlKey) {
            duplicate({ id: "layout", data: [{ name, newId: layoutId }] })
            return
        }

        // create empty
        history({ id: "UPDATE", newData: { key: "layouts", subkey: layoutId }, oldData: { id: showId }, location: { page: "show", id: "show_layout" } })

        // set name
        showsCache.update((a) => {
            if (a[showId]?.layouts?.[layoutId]) {
                a[showId].layouts[layoutId] = { ...a[showId].layouts[layoutId], name }
            }
            return a
        })
    }

    $: layoutSlides = layouts?.[activeLayout]?.slides || []
    $: disabledLayouts = !layoutSlides.length || isLocked || !layoutSlides.some((a) => a && currentShow?.slides?.[a.id]?.group !== null && currentShow?.slides?.[a.id]?.group !== ".")

    $: showArrangement = !!activeLayoutData && (multipleLayouts || (!disabledLayouts && !hasReference && !$focusMode && !$simpleMode))

    $: canEditArrangement = !!activeLayoutData && !disabledLayouts && !hasReference && !$focusMode && !$simpleMode

    // SIZE
    // fewer columns = bigger slides, so the slider goes the opposite way

    const MIN_COLUMNS = 2
    const MAX_COLUMNS = 10
    function setSize(e: any) {
        const columns = MIN_COLUMNS + MAX_COLUMNS - Number(e.target.value)
        slidesOptions.set({ ...$slidesOptions, columns })
    }

    // TEMPLATE

    $: referenceType = currentShow?.reference?.type
    $: outputStyleId = getFirstActiveOutput($outputs)?.style || ""
    $: outputStyleTemplate = allOutputsHasStyleTemplate(referenceType === "scripture") ? $styles[outputStyleId]?.[referenceType === "scripture" ? "templateScripture" : "template"] || "" : ""
    $: enableStylePreview = !!(outputStyleTemplate && $special.styleTemplatePreview !== false && $templates[outputStyleTemplate])

    $: showTemplateId = currentShow?.settings?.template || ""
    $: showTemplateIcon = !!(showTemplateId && $templates[showTemplateId])
    $: enableShowTemplate = showTemplateIcon && (!referenceType || referenceType === "scripture" || open)
</script>

<div class="header context #default" class:shadow={listScrollY > 0} class:focusMode={$focusMode}>
    <div class="name-notes" data-title={currentShow?.name}>
        <div class="name">
            {#if $focusMode}
                <Icon id="slide" style="margin-right: 4px;" white />
            {/if}

            <span class="title">
                {#if currentShow?.name}
                    {currentShow.name}
                {:else}
                    <span style="opacity: 0.5;font-style: italic;"><T id="main.unnamed" /></span>
                {/if}
            </span>
        </div>

        {#if showArrangement}
            <div class="arrangement">
                <span class="arrangement-label"><T id="nt.arrangement" />:</span>
                <MaterialDropdown label="show.arrangement" options={sortedLayouts.map((layout) => ({ value: layout.id, label: layout.name }))} value={activeLayout} class="context #layout" on:change={(e) => setLayout(e.detail)} addNew={disabledLayouts ? "" : "show.new_arrangement"} on:new={addLayout} inline />
            </div>
        {/if}

        {#if notes}
            <span class="notes" role="none" data-title={translateText(notes.title)} on:click={(e) => openTab(e, notes?.tab || "")}>
                <Icon id={notes.icon} size={0.8} right white />
                <p>{@html sanitizeHtml(notes.text)}</p>
            </span>
        {/if}
    </div>

    {#if !$focusMode}
        <div class="right">
            {#if !hideOptions && $slidesOptions.mode !== "lyrics"}
                <label class="size" data-title={translateText("actions.zoom")}>
                    <T id="nt.slide_size" />
                    <input type="range" tabindex="-1" min={MIN_COLUMNS} max={MAX_COLUMNS} value={MIN_COLUMNS + MAX_COLUMNS - $slidesOptions.columns} on:input={setSize} />
                </label>
            {/if}

            <!-- template icon -->
            {#if enableStylePreview}
                <MaterialButton style="width: 32px;height: 100%;padding: 0.3em 0.5em;" title="formats.template: <b>{$templates[outputStyleTemplate]?.name || ''}</b>" on:click={() => activePopup.set("template_info")}>
                    <Icon size={0.8} id="styles" white />
                </MaterialButton>
            {:else if enableShowTemplate}
                <MaterialButton style="width: 32px;height: 100%;padding: 0.3em 0.5em;" class="context #show_template" title="formats.template: <b>{$templates[showTemplateId]?.name || 'info.template'}</b>" on:click={() => activePopup.set("template_info")}>
                    <Icon size={0.8} id="templates" white />
                </MaterialButton>
            {/if}

            <!-- zoom icon ? -->
            <!-- <MaterialButton style="width: 32px;height: 100%;padding: 0.3em 0.5em;" title="actions.zoom" on:click={() => }>
            <Icon size={0.9} id="zoomIn" white />
        </MaterialButton> -->

            {#if !hideOptions}
                <HeaderTools {showId} {isLocked} canArrange={canEditArrangement} toggleLock={toggleShowLock} />
            {/if}
        </div>
    {/if}
</div>

{#if canEditArrangement && $arrangementOpen && !hideOptions}
    <div class="arrangementStrip">
        <Arrangement {showId} {isLocked} strip />
    </div>
{/if}

<style>
    .arrangementStrip {
        position: sticky;
        top: 44px;
        z-index: 199;
        background-color: var(--primary-darker);
        border-bottom: 1px solid var(--border);
    }

    /* header */

    .header {
        position: sticky;
        top: 0;
        left: 0;
        width: 100%;
        height: 44px;
        padding: 0 8px 0 16px;
        container-type: inline-size;

        display: flex;
        align-items: center;
        gap: 14px;

        font-weight: 600;
        background-color: var(--primary-darker);
        border-bottom: 1px solid var(--border);

        z-index: 200;
        transition: box-shadow 0.2s ease;
    }
    .header.shadow {
        box-shadow: 0 2px 6px rgb(0 0 0 / 0.35);
    }

    .arrangement {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        height: 28px;
        padding-left: 10px;

        font-size: 12px;
        font-weight: normal;
        background-color: var(--control);
        border-radius: var(--radius);
    }
    .arrangement:hover {
        background-color: var(--control-hover);
    }
    .arrangement-label {
        color: var(--text-muted);
    }
    .arrangement :global(.textfield.inline .background),
    .arrangement :global(.textfield.inline .underline) {
        display: none;
    }
    .arrangement :global(.textfield.inline .input) {
        padding: 5px 6px;
        font-size: 12px;
        border-radius: var(--radius);
    }

    .size {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-right: 6px;

        font-size: 12px;
        font-weight: normal;
        color: var(--text-muted);
    }
    @container (max-width: 800px) {
        .size {
            display: none !important;
        }
    }
    @container (max-width: 520px) {
        .notes {
            display: none !important;
        }
    }
    @container (max-width: 320px) {
        .arrangement-label {
            display: none;
        }
    }
    .arrangement :global(.dropdown li) {
        white-space: nowrap;
    }
    .size input {
        width: 90px;
        height: 3px;
        appearance: none;
        background-color: var(--border);
        border-radius: 2px;
        cursor: pointer;
    }
    .size input::-webkit-slider-thumb {
        appearance: none;
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background-color: #d0d0d6;
    }
    .size input:hover::-webkit-slider-thumb {
        background-color: white;
    }

    .header .right {
        height: 100%;

        display: flex;
        align-items: center;
        flex-shrink: 0;
        margin-left: auto;
    }

    /* name and notes */

    .name {
        display: flex;
        align-items: center;
        gap: 1px;
    }

    .name-notes {
        flex: 1;
        display: flex;
        align-items: center;
        gap: 14px;
        font-size: 14px;
        min-width: 0;
    }

    .name-notes .name {
        display: flex;
        align-items: center;
        gap: 1px;
        flex-shrink: 1;
        min-width: 60px;
    }

    .name-notes .title {
        display: inline-block;
        max-width: 100%;
        min-width: 0;

        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    /* notes */

    .notes {
        padding: 0 8px;
        min-height: 30px;

        display: flex;
        align-items: center;
        justify-content: start;

        opacity: 0.7;
        font-size: 0.7em;
        font-weight: normal;
        flex: 1;
        min-width: 0;
    }

    .notes p {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .notes p :global(*) {
        display: inline;
    }

    .notes :global(a) {
        color: var(--text);
        opacity: 0.7;

        display: inline-flex;
        gap: 5px;
        align-items: flex-end;

        -webkit-user-drag: none;
    }
    .notes :global(a:hover) {
        opacity: 0.75;
    }
    .notes :global(a:active) {
        opacity: 0.9;
    }
</style>
