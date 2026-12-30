<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import { fade } from "svelte/transition"
    import type { ProjectShowRef, Tree } from "../../../types/Projects"
    import type { ShowType } from "../../../types/Show"
    import { matchesSearch } from "../../audio/musicControl"
    import { addProjectItem, addToProject, updateRecentlyAddedFiles } from "../../converters/project"
    import { actions, activeFocus, activePopup, activeProject, activeShow, contentProviderData, contextActive, drawerTabsData, editingProjectTemplate, focusMode, overlays, playerVideos, popupData, projects, projectTemplates, providerItemLinks, recentFiles, selected, shows, special } from "../../stores"
    import { triggerFunction } from "../../utils/common"
    import { getAccess } from "../../utils/profile"
    import { isProjectItemLinked } from "../../utils/providerItemLinks"
    import { getActionIcon } from "../actions/actions"
    import { getTimeUntilClock } from "../drawer/timers/timers"
    import { openDrawer } from "../edit/scripts/edit"
    import { clone } from "../helpers/array"
    import { getCalmColor } from "../helpers/color"
    import { history } from "../helpers/history"
    import { loadShows } from "../helpers/setShow"
    import Icon from "../helpers/Icon.svelte"
    import { getExtension, getFileName, getMediaType, removeExtension } from "../helpers/media"
    import T from "../helpers/T.svelte"
    import { joinTimeBig } from "../helpers/time"
    import FilterInput from "../inputs/FilterInput.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import ShowButton from "../inputs/ShowButton.svelte"
    import Autoscroll from "../system/Autoscroll.svelte"
    import Center from "../system/Center.svelte"
    import DropArea from "../system/DropArea.svelte"
    import SelectElem from "../system/SelectElem.svelte"
    import { clipboardToProject, isProjectLinked } from "./project"
    import ServicePart from "./ServicePart.svelte"
    import { isServicePart } from "./servicePart"

    export let tree: Tree[]
    export let isTemplate: boolean = false
    // the add button is in the title above the list
    export let addMenuOpen = false
    export let canAdd = false

    let profile = getAccess("projects")
    let readOnly = profile.global === "read"
    const canCreateShow = getAccess("shows").global !== "read"

    // autoscroll
    let scrollElem: HTMLElement | undefined
    let offset = -1
    $: if (scrollElem) {
        let time = tree.length * 0.5 + 20
        setTimeout(() => {
            if (!scrollElem) return
            const projectElements = [...(scrollElem.querySelectorAll(".listSection") || [])].map((a) => a?.querySelectorAll("button") || [])
            const flattened = projectElements.flatMap((item) => Array.from(item))
            const activeProjectItem = flattened.findLast((a) => a?.classList.contains("isActive"))
            if (!activeProjectItem) return

            offset = Math.max(0, ((activeProjectItem.closest("#show") as HTMLElement)?.offsetTop || 0) + scrollElem.offsetTop - 60)
        }, time)
    }

    $: projectId = isTemplate ? $editingProjectTemplate : $activeProject

    $: currentProject = isTemplate ? $projectTemplates[$editingProjectTemplate] : $activeProject ? $projects[$activeProject] : null
    $: isProviderProject = !isTemplate && isProjectLinked(currentProject, $activeProject, $contentProviderData)

    // close if not existing
    $: if ($activeProject && !currentProject) activeProject.set(null) // projectView.set(true)
    // get pos if clicked in drawer, or position moved
    $: if ($activeProject && $activeShow?.index !== undefined && currentProject?.shows?.[$activeShow.index]?.id !== $activeShow?.id) findShowInProject()

    function findShowInProject() {
        if (!currentProject?.shows) return

        let i = currentProject.shows.findIndex((p) => p.id === $activeShow?.id)
        let pos: number = i > -1 ? i : ($activeShow?.index ?? -1)

        // ($activeShow?.type !== "video" && $activeShow?.type !== "image")
        if (pos < 0 || $activeShow?.index === pos) return

        activeShow.update((a) => {
            a!.index = pos
            return a
        })
    }

    function getContextMenuId(type: ShowType | undefined) {
        if ((type || "show") === "show") return "show"
        if (type === "video" || type === "image") return "media"
        if (type === "show_placeholder") return isTemplate ? "show_placeholder_template" : "show_placeholder"
        return type
    }

    function addSection() {
        let activeShowIndex = $activeShow?.index !== undefined ? $activeShow?.index + 1 : null
        let index: number = activeShowIndex ?? projectItemsList.length ?? 0
        history({ id: "UPDATE", newData: { key: "shows", index }, oldData: { id: projectId }, location: { page: "show", id: "section" + (isTemplate ? "_template" : "") } })
    }

    function addShowPlaceholder() {
        let activeShowIndex = $activeShow?.index !== undefined ? $activeShow?.index + 1 : null
        let index: number = activeShowIndex ?? projectItemsList.length ?? 0
        history({ id: "UPDATE", newData: { key: "shows", index }, oldData: { id: projectId }, location: { page: "show", id: "project_show_placeholder" } })
    }

    $: activeProjectParent = $activeProject ? currentProject?.parent || "" : ""
    $: projectReadOnly = readOnly || profile[activeProjectParent] === "read" || tree.find((a) => a.id === activeProjectParent)?.readOnly

    $: projectItemsList = currentProject?.shows || []

    // NT Show: songs in the playlist show their key, which is only in the full show
    let loadedFor = ""
    $: if (projectId && projectItemsList.length && loadedFor !== projectId) loadPlaylistShows()
    function loadPlaylistShows() {
        loadedFor = projectId || ""
        const ids = projectItemsList.filter((a) => a && (a.type || "show") === "show").map((a) => a.id)
        if (ids.length) loadShows(ids)
    }

    $: lessVisibleSection = projectItemsList.length > 10 || projectItemsList.length < 1 || projectItemsList.some((a) => a.type === "section")

    let shouldPasteText = false
    $: if (currentProject && !currentProject.shows?.length && !isTemplate) checkClipboard()
    function checkClipboard() {
        shouldPasteText = false
        navigator.clipboard
            .readText()
            .then((text) => {
                const lines = text.split("\n")
                if (lines.length > 2 && lines.length <= 30) shouldPasteText = true
            })
            .catch(() => {
                shouldPasteText = false
            })
    }

    $: projectSelectData = projectItemsList.map((show, index) => (typeof show === "object" ? { ...show, name: show.name || removeExtension(getFileName(show.id)), index } : null))

    let splittedProjectsList: { color: string; items: ProjectShowRef[]; isPart?: boolean }[] = []
    $: if (projectItemsList) splitProjectItemsToSections()
    function splitProjectItemsToSections() {
        splittedProjectsList = []

        projectItemsList.forEach((a, index) => {
            // Cannot create property 'index' on string 'uid'
            if (typeof a !== "object") return

            const previousItem = projectItemsList[index - 1]
            const nextItem = projectItemsList[index + 1]

            let previousType = previousItem?.type || "show"
            let currentType = a.type || "show"
            let nextType = nextItem?.type || "show"

            // media as same type
            if (previousType === "image" || previousType === "video") previousType = "image"
            if (currentType === "image" || currentType === "video") currentType = "image"

            if (!splittedProjectsList.at(-1)) newSection()
            else if (isServicePart(projectItemsList, index)) newSection()
            else if (currentType === "section" && (a.color || previousType === "section" || nextType === "section")) newSection()
            else if (currentType !== "section" && previousType !== "section" && projectItemsList[index - 2]?.type !== "section" && currentType !== previousType) {
                if (splittedProjectsList.at(-1)?.color === "") newSection()
                else splittedProjectsList.at(-1)!.items.push({ type: "DIVIDER", id: "" })
            }

            a.index = index
            splittedProjectsList.at(-1)!.items.push(a)

            function newSection() {
                splittedProjectsList.push({ color: a.color || "", items: [], isPart: isServicePart(projectItemsList, index) })
            }
        })
    }

    function openSearch(page: string) {
        openDrawer(page)
        triggerFunction("drawer_search")
    }

    onMount(() => {
        // convert section times in title to actual times
        projects.update((a) => {
            if (!a[$activeProject || ""]?.shows) return a

            a[$activeProject!].shows = a[$activeProject!].shows.map((item) => {
                if (item.type !== "section") return item

                // prefixed clock time, like "12:00 Title"
                const regex = /^(\d{1,2}:\d{2})\s+(.*)$/
                const match = (item.name || "").match(regex)
                if (match) {
                    item.data = { ...(item.data || {}), time: match[1] }
                    item.name = match[2]
                }

                return item
            })

            return a
        })
    })

    // FILTER

    let filter = ""
    let filteredProject = projectId
    $: if (projectId !== filteredProject) {
        filteredProject = projectId
        filter = ""
    }
    $: query = filter.trim()
    $: visibleSections = splittedProjectsList.map((section) => filterSection(section, query)).filter((a) => a.items.length)
    function filterSection(section: { color: string; items: ProjectShowRef[]; isPart?: boolean }, search: string) {
        if (!search) return section
        const items = section.items.filter((a) => a.type !== "DIVIDER" && matchesSearch(((a.type || "show") === "show" ? $shows[a.id]?.name : $overlays[a.id]?.name) || a.name || removeExtension(getFileName(a.id)), search))
        // the heading stays above what is found in it
        const heading = section.items[0]
        return { ...section, items: items.length && heading.type === "section" && items[0] !== heading ? [heading, ...items] : items }
    }

    // update today
    let today = new Date()
    const interval = setInterval(() => {
        today = new Date()
    }, 1000)
    onDestroy(() => clearInterval(interval))

    let closestTime = 0
    $: {
        closestTime = 0
        projectItemsList?.find((a) => {
            const timeLeft = getTimeUntilClock(a.data?.time, today)
            if (timeLeft > 0 && (!closestTime || timeLeft < closestTime)) closestTime = timeLeft
        })
    }

    // remove files already in project - max 5
    $: recommended = $recentFiles.projectMedia
        .filter((a) => !projectItemsList.find((b) => b.id === a || b.name === removeExtension(getFileName(a))))
        .sort((a, b) => a.localeCompare(b))
        .slice(0, 5)

    // "Add to project" button

    let canAddToProject = false
    $: if ($contextActive && $selected) checkCanAddToProject()
    else canAddToProject = false
    const validIds = ["show_drawer", "player", "media", "audio", "overlay", "effect"]

    function checkCanAddToProject() {
        canAddToProject = false
        if (readOnly || !projectId || !validIds.includes($selected?.id || "")) return
        canAddToProject = true
    }

    function addSelectedToProject() {
        if (readOnly || !projectId || !validIds.includes($selected.id || "")) return

        let data = clone($selected.data)
        if (!data?.length) return

        if ($selected.id === "overlay") data = data.map((id: string) => ({ id, type: "overlay" }))
        else if ($selected.id === "effect") data = data.map((id: string) => ({ id, type: "effect" }))
        else if ($selected.id === "player") data = data.map((id: string) => ({ id, type: "player", data: { type: $playerVideos[id]?.type, id: $playerVideos[id]?.id, name: $playerVideos[id]?.name } }))
        else if ($selected.id === "audio") data = data.filter((a) => a.path).map(({ path, name }) => ({ id: path, name, type: "audio" }))
        else if ($selected.id === "media")
            data = data
                .filter((a) => a.path)
                .map(({ path, name }) => ({
                    id: path,
                    name,
                    type: getMediaType(path.slice(path.lastIndexOf(".") + 1, path.length))
                }))

        data.forEach(addProjectItem)
        contextActive.set(false)
    }

    $: canAdd = !!projectId && !$focusMode && !projectReadOnly

    function mousedown(e: any) {
        if (!e.target.closest(".addMenu") && !e.target.closest(".addButton")) addMenuOpen = false
    }

    function handleKeydown(e: KeyboardEvent) {
        if (addMenuOpen && e.key === "Escape") {
            addMenuOpen = false
            e.preventDefault()
            e.stopPropagation()
        }
    }

    $: activeIndex = $focusMode ? $activeFocus.index : $activeShow?.index
    $: activeId = $focusMode ? $activeFocus.id : $activeShow?.id
</script>

<svelte:window on:mousedown={mousedown} on:keydown|capture={handleKeydown} />

<div id="projectArea" class="list {projectReadOnly ? '' : 'context #project'}">
    <Autoscroll {offset} bind:scrollElem timeout={150}>
        <!-- WIP dragging content to this sometimes does not drop it -->
        <DropArea id="project" selectChildren hoverTimeout={150} let:fileOver file>
            {#if projectItemsList.length}
                {#each visibleSections as splittedItemsList}
                    {@const isCollapsed = !query && currentProject?.sectionsCollapsed && splittedItemsList.items?.[0]?.type === "section" && !splittedItemsList.items?.some((a) => (activeIndex === undefined ? a.id === activeId : a.index === activeIndex))}

                    <div class="listSection">
                        {#each splittedItemsList.items as show, i}
                            {@const index = show.index ?? 0}
                            {@const triggerAction = show.data?.settings?.triggerAction || $special.sectionTriggerAction}
                            {@const providerLink = isProviderProject && isProjectItemLinked(currentProject, show, $providerItemLinks)}
                            {@const isFirst = i === 0}
                            {@const sectionTime = show.data?.time ? getTimeUntilClock(show.data.time, today) : 0}
                            {@const isActive = show.type === "section" ? ($focusMode ? $activeFocus.id === show.id : $activeShow?.id === show.id) : false}
                            {@const isLocked = show.type === "section" && currentProject?.sectionsLocked}

                            {#if isCollapsed && i > 0}
                                <!-- hide collapsed items (except for the section itself) -->
                            {:else if show.type === "DIVIDER"}
                                <div class="divider"></div>
                            {:else}
                                <SelectElem id="show" dropAbove={isFirst} triggerOnHover data={projectSelectData[index]} shiftRange={projectSelectData} {fileOver} borders={show.type === "show_placeholder" ? "all" : "edges"} trigger="column" draggable={!isLocked} selectable={!isLocked}>
                                    {#if show.type === "section" && splittedItemsList.isPart}
                                        <ServicePart
                                            {show}
                                            {isActive}
                                            action={triggerAction}
                                            timeLeft={sectionTime > 0 && closestTime === sectionTime ? sectionTime : 0}
                                            class={projectReadOnly || isLocked ? "" : "context #project_section"}
                                            on:click={(e) => {
                                                if (e.detail.ctrl) return
                                                if ($focusMode) activeFocus.set({ id: show.id, index, type: show.type })
                                                else activeShow.set({ ...show, index })
                                            }}
                                        />
                                    {:else if show.type === "section"}
                                        <MaterialButton
                                            {isActive}
                                            class="section {projectReadOnly || isLocked ? '' : `context #project_section ${show.color ? 'color-border' : ''}`}"
                                            style="--section-line: {show.color ? getCalmColor(show.color) : 'var(--primary-lighter)'};{(triggerAction && $actions[triggerAction]) || isActive || (isCollapsed && splittedItemsList.items.length > 1) ? 'padding-inline-end: 30px !important;' : ''}"
                                            on:click={(e) => {
                                                if (e.detail.ctrl) return
                                                if ($focusMode) activeFocus.set({ id: show.id, index, type: show.type })
                                                else activeShow.set({ ...show, index })
                                            }}
                                            tab
                                        >
                                            {#if sectionTime}
                                                <span style="font-weight: normal;">
                                                    <span style="opacity: 0.7;">{show.data.time}</span>
                                                    <!-- && sectionTime < 3600 -->
                                                    {#if sectionTime > 0 && closestTime === sectionTime}
                                                        <span style="color: var(--secondary);">{joinTimeBig(sectionTime)}</span>
                                                    {/if}
                                                </span>
                                            {/if}

                                            <p style="min-height: 10px;max-width: 97%;">
                                                {#if show.name?.length}
                                                    {show.name}
                                                {:else}
                                                    <span style="opacity: 0.5;"><T id="main.unnamed" /></span>
                                                {/if}
                                            </p>

                                            {#if show.notes?.length}
                                                <p style="opacity: 0.5;font-weight: normal;font-size: 0.9em;max-width: 50%;">{show.notes}</p>
                                            {/if}

                                            {#if triggerAction && $actions[triggerAction]}
                                                <span style="display: flex;position: absolute;inset-inline-end: 7px;" data-title={$actions[triggerAction].name}>
                                                    <Icon id={getActionIcon(triggerAction)} size={0.8} white />
                                                </span>
                                            {/if}

                                            {#if isActive}
                                                <span class="arrow">
                                                    <Icon id="next" white />
                                                </span>
                                            {:else if isCollapsed && splittedItemsList.items.length > 1}
                                                <span class="arrow">
                                                    <Icon id="add" size={0.8} white />
                                                </span>
                                            {/if}
                                        </MaterialButton>
                                    {:else}
                                        <ShowButton id={show.id} {show} {index} class={projectReadOnly ? "" : `context #${isProviderProject ? `provider_item${providerLink ? "" : "_unlinked"}` : `project_${getContextMenuId(show.type)}`}`} icon isProject />
                                    {/if}
                                </SelectElem>
                            {/if}
                        {/each}
                    </div>
                {/each}

                <!-- suggestions -->
                {#if recommended.length}
                    <div class="section" style="margin-top: 24px;border-top: 1px solid var(--primary-lighter);background-color: var(--primary-darkest);padding: 2px 18px;display: flex;justify-content: space-between;align-items: center;">
                        <T id="media.recommended" />

                        <MaterialButton
                            class="show"
                            style="padding: 0.2em;border-radius: 2px;border-left: none;min-height: unset;"
                            on:click={() => {
                                recentFiles.update((a) => {
                                    a.cleared = [...a.cleared, ...recommended]
                                    return a
                                })
                                updateRecentlyAddedFiles()
                            }}
                            title="clear.general"
                            tab
                        >
                            <Icon id="clear" size={0.9} white />
                        </MaterialButton>
                    </div>

                    <div class="recommended">
                        <div class="listSection">
                            {#each recommended as path}
                                {@const name = getFileName(path)}
                                {@const type = getMediaType(getExtension(name))}
                                {@const icon = type === "audio" ? "music" : type}

                                <MaterialButton
                                    class="show context #recent_file__project"
                                    style="justify-content: space-between;padding: 0.35em 0.8em;font-weight: normal;"
                                    on:click={() => {
                                        // convert to image? - probably better not to, this can be done via import
                                        // if (type === "pdf") sendMain(Main.PDF_TO_IMAGE, { filePath: path })
                                        addToProject(null, [path])

                                        // mark as cleared so it does not show in the list again
                                        recentFiles.update((a) => {
                                            a.cleared = [...a.cleared, path]
                                            return a
                                        })
                                        updateRecentlyAddedFiles()
                                    }}
                                    title="context.addToProject: <b>{name}</b>"
                                    tab
                                >
                                    <span style="display: flex;align-items: center;gap: 8px;">
                                        <Icon id={icon} size={0.9} white right />
                                        <p style="min-height: 10px;">{removeExtension(name)}</p>
                                    </span>
                                    <Icon id="add" size={0.9} white right />
                                </MaterialButton>
                            {/each}
                        </div>
                    </div>
                {/if}
            {:else}
                <Center absolute>
                    <span style="opacity: 0.5;"><T id="empty.general" /></span>

                    {#if shouldPasteText}
                        <span style="padding-top: 20px" class="buttons">
                            <MaterialButton variant="outlined" title="actions.import: formats.clipboard" on:click={clipboardToProject}>
                                <Icon id="paste" white />
                                <T id="formats.clipboard" />
                            </MaterialButton>
                        </span>
                    {/if}
                </Center>
            {/if}
        </DropArea>
    </Autoscroll>

    {#if projectItemsList.length && !$focusMode}
        <FilterInput bind:value={filter} />
    {/if}

    {#if canAddToProject}
        <div class="addToProject" role="none" on:mousedown={addSelectedToProject} transition:fade={{ duration: 50 }}>
            <Icon id="add" size={2} white />
            <T id="context.addToProject" />
        </div>
    {/if}
</div>

{#if canAdd}
    {#if addMenuOpen}
        <!-- new show, new media, new PDF/PPT?, new scripture, new section -->
        <div class="addMenu" transition:fade={{ duration: 80 }} role="none" on:click={() => (addMenuOpen = false)}>
            <!-- a new show goes into the open playlist, never into a template: that one has placeholders -->
            {#if !isTemplate}
                <MaterialButton variant="outlined" icon="slide" title="nt.new_presentation_tip" disabled={!canCreateShow} on:click={() => activePopup.set("show")}>
                    <div class="label">
                        <p><T id="nt.new_presentation" /></p>
                    </div>
                </MaterialButton>
            {:else}
                <MaterialButton variant="outlined" icon="slide" title="new.placeholder" on:click={addShowPlaceholder} white>
                    <div class="label">
                        <p><T id="new.placeholder" /></p>
                    </div>
                </MaterialButton>
            {/if}

            {#if $drawerTabsData.scripture?.enabled !== false}
                <MaterialButton variant="outlined" icon="scripture" title="new.scripture" on:click={() => openSearch("scripture")} white>
                    <div class="label">
                        <p><T id="tabs.scripture" /></p>
                    </div>

                    <div class="actionType">
                        <Icon id="search" size={0.7} white />
                    </div>
                </MaterialButton>
            {/if}

            <!-- WIP popup -->
            <!-- images/videos, (audio), YouTube, webpages? -->
            <MaterialButton variant="outlined" icon="image" title="guide_description.media" on:click={() => openSearch("media")} white>
                <div class="label">
                    <p><T id="items.media" /></p>
                </div>

                <div class="actionType">
                    <Icon id="search" size={0.7} white />
                </div>
            </MaterialButton>

            <div class="group-spacer" />

            <MaterialButton
                variant="outlined"
                icon="import"
                title="popup.import"
                on:click={() => {
                    popupData.set({ mode: "project" })
                    activePopup.set("import")
                }}
                white
            >
                <div class="label">
                    <p><T id="popup.import" /></p>
                </div>
            </MaterialButton>

            <div class="group-spacer" />

            <MaterialButton variant="outlined" icon="section" title="new.section" disabled={currentProject?.sectionsLocked} on:click={addSection} white={lessVisibleSection}>
                <div class="label">
                    <p><T id="new.section" /></p>
                    <!-- <p class="description" data-title={translateText("tabs.sections_info")}><T id="tabs.sections_info" /></p> -->
                </div>
            </MaterialButton>
        </div>
    {/if}
{/if}

<style>
    .list {
        position: relative;
        display: flex;
        flex-direction: column;
        /* overflow-y: auto;
    overflow-x: hidden; */
        overflow: hidden;
        /* height: 100%; */
        flex: 1;
    }

    .listSection {
        display: flex;
        flex-direction: column;
    }
    .divider {
        margin: 3px 0;
        border-top: 1px solid var(--primary-lighter);
    }

    .list#projectArea :global(.droparea) {
        padding: 0 0 12px;
    }

    .listSection :global(button) {
        outline-offset: -2px;
    }

    /* section title: a small caption with a thin line in its color */
    .listSection:not(:first-child) :global(button.section) {
        margin-top: 6px;
    }
    .listSection :global(button.section) {
        justify-content: flex-start !important;
        gap: 8px;
        min-height: 24px;
        padding: 0 14px;

        font-size: 11px !important;
        font-weight: 700;
        letter-spacing: 0.04em;
        background-color: transparent !important;
        border: none !important;
        box-shadow: none !important;
    }
    .listSection :global(button.section p) {
        margin: 0;
    }
    .listSection :global(button.section::after) {
        content: "";
        flex: 1;
        min-width: 12px;
        height: 1px;
        background-color: var(--section-line);
    }
    .listSection :global(button.section:not(.isActive):hover) {
        background-color: var(--hover) !important;
    }
    .listSection :global(button.section.isActive) {
        background-color: var(--row-selected) !important;
        box-shadow: inset 0 0 0 1px var(--row-outline) !important;
    }

    .list :global(.section) {
        padding: 4px 40px;
        font-size: 0.8em;
        /* font-weight: bold; */
        width: 100%;
    }
    .list :global(.section.active) {
        outline-offset: -2px;
        outline: 2px solid var(--primary-lighter);
    }

    /* #projectArea :global(button.color-border) {
        border-bottom: 2px solid var(--border-color);
        outline-color: var(--border-color);
    } */

    .buttons {
        display: flex;
        flex-direction: column;
        gap: 3px;
    }
    .buttons :global(button) {
        justify-content: start;
        padding: 8px 14px;
        background-color: var(--primary-darker) !important;
    }

    .addToProject {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;

        background-color: rgba(0, 0, 0, 0.3);
        cursor: pointer;

        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;

        z-index: 200;
    }

    .arrow {
        position: absolute;
        right: 8px;
        top: 50%;
        transform: translateY(-50%);

        opacity: 0.4;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    /* add menu */

    .addMenu {
        position: absolute;
        /* below the number of items */
        top: 30px;
        right: 8px;
        z-index: 201;

        display: flex;
        flex-direction: column;
        gap: 2px;

        max-height: calc(100% - 36px);
        overflow-y: auto;
        overflow-x: hidden;

        background-color: var(--primary-darkest);
        border-radius: var(--radius);
        border: 1px solid var(--border);
        padding: 6px;
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.4);
    }

    .addMenu :global(button) {
        flex-shrink: 0;
        justify-content: start;
        min-height: 32px;
        padding: 6px 36px 6px 12px;

        border: none;
        border-radius: var(--radius);
    }
    .addMenu :global(button:hover) {
        background-color: var(--control) !important;
    }

    .group-spacer {
        height: 6px;
    }

    .addMenu .label {
        display: flex;
        flex-direction: column;
        gap: 2px;

        align-items: flex-start;
    }
    /* .addMenu .description {
        font-size: 0.8em;
        opacity: 0.7;

        max-width: 180px;
    } */

    .actionType {
        position: absolute;
        top: 50%;
        right: 14px;
        transform: translateY(-50%);

        display: flex;
        align-items: center;

        opacity: 0.2;
    }

    .recommended {
        display: flex;
        flex-direction: column;

        background-color: var(--primary-darker);
    }
</style>
