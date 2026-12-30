<script lang="ts">
    import { fade } from "svelte/transition"
    import { uid } from "uid"
    import { Main } from "../../../types/IPC/Main"
    import type { ProjectShowRef, Tree } from "../../../types/Projects"
    import { AudioPlayer } from "../../audio/audioPlayer"
    import { sendMain } from "../../IPC/main"
    import { activePopup, activeProject, activeRename, contentProviderData, dictionary, editingProjectTemplate, focusMode, folders, openedFolders, pcoPlansWithUpdates, popupData, projects, projectTemplates, projectView, providerConnections, shows, sorted, special } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import { exportProject } from "../export/project"
    import { shareProjectLink } from "../export/projectLink"
    import { clone, keysToID, removeDuplicateValues, sortByName } from "../helpers/array"
    import { duplicateShow } from "../helpers/clipboard"
    import { history } from "../helpers/history"
    import { getDefaultProjectName, getProjectName, projectReplacers } from "../helpers/historyHelpers"
    import Icon from "../helpers/Icon.svelte"
    import { getVideoDuration } from "../helpers/media"
    import { checkInput } from "../helpers/showActions"
    import T from "../helpers/T.svelte"
    import HiddenInput from "../inputs/HiddenInput.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../inputs/MaterialTextInput.svelte"
    import MaterialToggleSwitch from "../inputs/MaterialToggleSwitch.svelte"
    import HeightHandle from "../main/HeightHandle.svelte"
    import Autoscroll from "../system/Autoscroll.svelte"
    import DropArea from "../system/DropArea.svelte"
    import { countItems, DEFAULT_LISTS_HEIGHT, formatLength, limitListsHeight } from "./playlistSummary"
    import ProjectContentList from "./ProjectContentList.svelte"
    import ProjectList from "./ProjectList.svelte"

    let tree: Tree[] = []

    if (Object.keys($projects).length) deleteDuplicatedProjects()
    function deleteDuplicatedProjects() {
        projects.set(removeDuplicateValues($projects))
    }

    let profile = getAccess("projects")
    let readOnly = profile.global === "read"

    $: f = Object.entries($folders)
        .filter(([id, a]) => !a.deleted && profile[id] !== "none")
        .map(([id, folder]) => ({ ...folder, id, type: "folder" as const }))
    $: p = Object.entries($projects)
        .filter(([_, a]) => !a.deleted)
        .map(([id, project]) => ({ ...project, parent: $folders[project.parent] ? project.parent : "/", id, shows: [] as any }))
    $: templates = sortByName(keysToID($projectTemplates)).filter((a) => !a.deleted)

    $: {
        let sortType = $sorted.projects?.type || "name"
        // sort by name regardless because project folders <= 0.9.5 doesn't have created date
        let sortedFolders = sortByName(f)
        let sortedProjects = sortByName(p)
        if (sortType === "created") {
            sortedFolders = sortedFolders.sort((a, b) => (b.created || 0) - (a.created || 0))
            sortedProjects = sortedProjects.sort((a, b) => (b.created || 0) - (a.created || 0))
        } else if (sortType === "modified") {
            sortedProjects = sortedProjects.sort((a, b) => (b.modified || 0) - (a.modified || 0))
        } else if (sortType === "name_des") {
            sortedFolders = sortedFolders.reverse()
            sortedProjects = sortedProjects.reverse()
        }

        // sort by archived state
        sortedProjects = sortedProjects.sort((a, b) => (!!a.archived === !!b.archived ? 0 : a.archived ? 1 : -1))

        tree = [...(sortedFolders as any), ...sortedProjects]

        // update parents (if folders are missing)
        tree = tree.map((a) => ({ ...a, parent: !$folders[a.parent] || $folders[a.parent].deleted ? "/" : a.parent }))

        folderSorted = []
        sortFolders()
        tree = folderSorted
    }

    let folderSorted: Tree[] = []
    function sortFolders(parent = "/", index = 0, path = "") {
        let filtered = tree.filter((a) => a.parent === parent).map((a) => ({ ...a, index, path }))
        filtered.forEach((folder) => {
            const rootParentId = path.split("/")[0] || folder.id
            if (profile[rootParentId] === "none") return

            const isReadOnly = profile[rootParentId] === "read"
            folder.readOnly = isReadOnly

            folderSorted.push(folder)
            if (folder.type !== "folder") return

            sortFolders(folder.id, index + 1, path + folder.id + "/")
        })
    }

    // the open playlist is below the list of playlists, only the focus mode has room for just one of them
    $: projectActive = $activeProject !== null && (!$projectView || !$focusMode)
    $: currentProject = $activeProject ? $projects[$activeProject] : null
    $: currentProjectPcoFolderId = $activeProject ? ($contentProviderData?.planningcenter?.availablePlans as { planId: string; serviceTypeId: string }[] | undefined)?.find((p) => p.planId === $activeProject)?.serviceTypeId : undefined
    $: currentProjectIsOnStage = !!$providerConnections.onstage && (currentProject?.origin === "onstage" || $activeProject?.startsWith("onstage_"))

    function createProject(folder = false) {
        let parent = interactedFolder || ($folders[currentProject?.parent || ""] ? currentProject?.parent || "/" : "/")
        if (profile[parent] === "none" || tree.find((a) => a.id === parent)?.readOnly) parent = "/"
        history({ id: "UPDATE", newData: { replace: { parent } }, location: { page: "show", id: `project${folder ? "_folder" : ""}` } })
    }

    function createProjectTemplate() {
        const id = uid()
        const project = { name: "", parent: "/", shows: [], created: 0 }

        activeRename.set("project_" + id)

        history({ id: "UPDATE", newData: { data: project }, oldData: { id }, location: { page: "show", id: "project_template" } })
    }

    // autoscroll
    let listScrollElem: HTMLElement | undefined
    let listOffset = -1
    $: if (listScrollElem) {
        let time = tree.length * 0.5 + 20
        setTimeout(() => {
            if (!listScrollElem) return
            const projectElements = [...(listScrollElem.querySelector(".fullTree")?.querySelectorAll("button") || [])]
            const activeProject = projectElements.reverse().find((a) => a?.classList.contains("isActive"))
            if (!activeProject) return

            listOffset = Math.max(0, ((activeProject.closest(".projectItem") as HTMLElement)?.offsetTop || 0) + listScrollElem.offsetTop - 60)
        }, time)
    } else {
        listOffset = -1
    }

    function closeTemplate() {
        projectView.set(true)
        editingProjectTemplate.set("")
    }
    // a playlist is opened in the list while a template is open
    $: if ($activeProject) editingProjectTemplate.set("")

    // most recently interacted with folder (to put new project inside)
    // if no project is opened this will also select an opened folder if any
    let interactedFolder = ""
    let previouslyOpened: string[] = []
    $: if ($openedFolders) checkInteraction()
    function checkInteraction() {
        if ($openedFolders.length > previouslyOpened.length) {
            $openedFolders.forEach((folderId) => {
                if (!previouslyOpened.includes(folderId)) interactedFolder = folderId
            })
        }
        previouslyOpened = clone($openedFolders)
    }
    $: if (!$folders[interactedFolder]) interactedFolder = ""

    // TEMPLATE

    async function createFromTemplate(e: any, id: string) {
        // prevent extra single click on (template) double click
        let { ctrl, doubleClick, target } = e.detail

        if (target.closest(".edit") || target.querySelector(".edit") || editActive || doubleClick) return

        let project = clone($projectTemplates[id])
        if (!project) return

        project.parent = interactedFolder || ($folders[currentProject?.parent || ""] ? currentProject?.parent || "/" : "/")

        if (project.name.includes("{") ? !ctrl : ctrl)
            project.name = getProjectName(project.parent, { default_project_name: project.name }) // replace actual name values
        else project.name = getProjectName(project.parent) // use default (auto) project name

        let projectId = uid()

        // duplicate any placeholder shows
        if (project.shows?.length) {
            project.shows = await Promise.all(
                project.shows.map(async (item) => {
                    if (item.type === "show_placeholder" && item.data?.showId) {
                        // const customName = getProjectName(item.name) - allow {} values...?
                        const newShowId = await duplicateShow(item.data.showId)
                        return { id: newShowId, type: "show" }
                    }
                    return item
                })
            )
        }

        history({ id: "UPDATE", newData: { data: project }, oldData: { id: projectId }, location: { page: "show", id: "project" } })
        setTimeout(() => activeRename.set("project_" + projectId))
    }

    let editActive = false
    function rename(value: string, id: string) {
        // if (editActive) return

        history({ id: "UPDATE", newData: { key: "name", data: value }, oldData: { id }, location: { page: "show", id: "project_template" } })

        // open template when renamed if empty
        if (!$projectTemplates[id]?.shows?.length) {
            activeProject.set(null)
            editingProjectTemplate.set(id)
            projectView.set(false)
        }
    }

    function openExport() {
        popupData.set({ projectId: $activeProject || "" })
        activePopup.set("export")
    }

    function importProject() {
        activePopup.set("import")
    }

    // content of the opened project or template
    $: showsContent = projectActive || !!$editingProjectTemplate
    let addMenuOpen = false
    let contentMenuOpen = false
    let canAddContent = false
    $: if ($activeProject || $editingProjectTemplate) contentMenuOpen = false

    let showProjectsOptions = false
    let showProjectDropdown = false

    function mousedown(e: any) {
        if (!e.target.closest(".projectDropdown") && !e.target.closest(".moreButton")) showProjectDropdown = false
        if (!e.target.closest(".addMenu") && !e.target.closest(".addButton")) addMenuOpen = false
    }

    // HEIGHT

    let split: HTMLElement | undefined
    let dragHeight: number | null = null
    $: listsHeight = dragHeight ?? limitListsHeight($special.ntPlaylistsHeight)

    function saveHeight(value: number) {
        special.update((a) => ({ ...a, ntPlaylistsHeight: value }))
        dragHeight = null
    }

    // COUNT AND LENGTH

    $: contentItems = ($editingProjectTemplate ? $projectTemplates[$editingProjectTemplate]?.shows : currentProject?.shows) || []
    let contentLength = 0
    let lengthRequest = 0
    $: if ($shows) updateLength(contentItems)
    async function updateLength(items: ProjectShowRef[]) {
        const request = ++lengthRequest
        const lengths = await Promise.all(items.map(getItemLength))
        if (request === lengthRequest) contentLength = lengths.reduce((sum, a) => sum + (Number.isFinite(a) ? a : 0), 0)
    }
    async function getItemLength(item: ProjectShowRef) {
        if (typeof item !== "object" || !item) return 0
        if (item.type === "video") return getVideoDuration(item.id)
        if (item.type === "audio") return AudioPlayer.getDuration(item.id)
        return Number($shows[item.id]?.quickAccess?.duration || item.scheduleLength || 0)
    }

    $: summary = [`${translateText("nt.items_count", $dictionary)}: ${countItems(contentItems)}`, formatLength(contentLength, translateText("nt.hours_short", $dictionary), translateText("nt.minutes_short", $dictionary))].filter(Boolean).join(" · ")

    // options

    function updateSpecial(value: any, key: string, allowEmpty = false) {
        special.update((a) => {
            if (!allowEmpty && !value) delete a[key]
            else a[key] = value

            return a
        })
    }

    $: projectName = $special.default_project_name ?? getDefaultProjectName()

    let projectReplacerTitle = getReplacerTitle()
    function getReplacerTitle() {
        let titles: string[] = []
        projectReplacers.forEach((a) => {
            if (a.id === "D0") titles.push("")
            else titles.push(`• <b>${a.title}:</b> {${a.id}}`)
        })

        return titles.join("<br>")
    }

    function toggleSectionsCollapsed() {
        updateProject("sectionsCollapsed", !currentProject?.sectionsCollapsed)
    }
    function lockSections() {
        updateProject("sectionsLocked", !currentProject?.sectionsLocked)
    }

    function updateProject(key: string, value: any) {
        const projectId = $activeProject || ""
        projects.update((a) => {
            if (!a[projectId]) return a

            a[projectId][key] = value
            return a
        })
    }

    // PCO Live

    function openPcoPicker() {
        addMenuOpen = false
        activePopup.set("pco_picker")
    }

    function refreshPcoProject(serviceTypeId: string, planId: string) {
        sendMain(Main.PCO_LOAD_PLAN, { serviceTypeId, planId })
    }

    function refreshOnStageProject(projectId: string) {
        const serviceId = projectId.replace("onstage_", "")
        sendMain(Main.ONSTAGE_LOAD_SERVICE, { serviceId, data: $contentProviderData.onstage })
    }

    function handleKeydown(e: KeyboardEvent) {
        if ((addMenuOpen || contentMenuOpen) && e.key === "Escape") {
            addMenuOpen = false
            contentMenuOpen = false
            e.preventDefault()
            e.stopPropagation()
        }
    }
</script>

<svelte:window on:keydown={checkInput} on:keydown|capture={handleKeydown} on:mousedown={mousedown} />

<div class="main" class:focusMode={$focusMode}>
    {#if !$focusMode}
        <div class="sectionTitle">
            <p>{translateText("nt.playlists", $dictionary)}</p>

            {#if !readOnly}
                <MaterialButton title="edit.options" style="width: 22px;height: 22px;min-height: 0;padding: 0;margin-left: auto;" isActive={showProjectsOptions} on:click={() => (showProjectsOptions = !showProjectsOptions)}>
                    <Icon id="options" size={0.8} white />
                </MaterialButton>
                <MaterialButton
                    class="addButton"
                    title={addMenuOpen ? "actions.close" : "nt.add_playlist"}
                    style="width: 22px;height: 22px;min-height: 0;padding: 0;"
                    on:click={() => {
                        addMenuOpen = !addMenuOpen
                        contentMenuOpen = false
                        showProjectsOptions = false
                    }}
                    on:dblclick={() => (addMenuOpen ? null : createProject())}
                >
                    <Icon id="add" size={1.1} style={addMenuOpen ? "transform: rotate(135deg);" : ""} white />
                </MaterialButton>
            {/if}
        </div>
    {/if}

    <div class="split" bind:this={split}>
        {#if !$focusMode || !showsContent}
            <div class="lists" style={showsContent ? `height: ${listsHeight * 100}%;` : "flex: 1;"}>
                {#if showProjectsOptions}
                    <div class="options">
                        <MaterialTextInput label="settings.default_project_name<span style='opacity: 0.5;padding-left: 8px;font-size: 0.8em;color: var(--text);'>{getProjectName('', $special)}</span>" title={projectReplacerTitle} value={projectName} defaultValue={getDefaultProjectName()} on:change={(e) => updateSpecial(e.detail, "default_project_name", true)} />
                        <MaterialToggleSwitch label="settings.startup_projects_list" checked={$special.startupProjectsList} defaultValue={false} on:change={(e) => updateSpecial(e.detail, "startupProjectsList")} />
                    </div>
                {:else}
                    <div id="projectsArea" class:float={!templates.length} class="list projects {readOnly ? '' : 'context #projects'}">
                        <Autoscroll offset={listOffset} bind:scrollElem={listScrollElem} timeout={150} smoothTimeout={0}>
                            <DropArea id="projects">
                                <ProjectList {tree} {readOnly} />
                            </DropArea>
                        </Autoscroll>

                        {#if addMenuOpen}
                            <div class="addMenu" transition:fade={{ duration: 80 }} role="none" on:click={() => (addMenuOpen = false)}>
                                <MaterialButton variant="outlined" icon="project" title="<b>new.project</b><br>tooltip.project" on:click={() => createProject()}>
                                    <T id="formats.project" />
                                </MaterialButton>

                                <MaterialButton variant="outlined" icon="folder" title="new.folder" on:click={() => createProject(true)} white>
                                    <T id="media.folder_type" />
                                </MaterialButton>

                                <div class="group-spacer" />

                                <MaterialButton variant="outlined" icon="templates" title="actions.project_template" on:click={createProjectTemplate} white>
                                    <T id="actions.project_template" />
                                </MaterialButton>

                                <div class="group-spacer" />

                                <MaterialButton variant="outlined" icon="import" title="nt.transfer_import_tip" on:click={importProject} white>
                                    <T id="actions.import" />

                                    <div class="actionType">
                                        <Icon id="folder" size={0.7} white />
                                    </div>
                                </MaterialButton>

                                {#if $providerConnections.planningcenter}
                                    <div class="group-spacer" />
                                    <MaterialButton variant="outlined" icon="list" title="Planning Center" on:click={openPcoPicker} white>Planning Center</MaterialButton>
                                {/if}
                            </div>
                        {/if}
                    </div>

                    {#if templates.length}
                        <div class="projectTemplates">
                            <div class="title">{translateText("tabs.templates", $dictionary)}</div>
                            <div class="scroll">
                                {#each templates as project}
                                    <MaterialButton id={project.id} style="width: 100%;padding: 0.1rem 0.65rem;font-weight: normal;" on:click={(e) => createFromTemplate(e, project.id)} class="context #project_template{readOnly ? '_readonly' : ''}" isActive={$activeProject === project.id} tab>
                                        <Icon id="templates" white={$projects[project.id]?.archived} />
                                        <HiddenInput value={project.name} id={"project_" + project.id} on:edit={(e) => rename(e.detail.value, project.id)} bind:edit={editActive} />
                                    </MaterialButton>
                                {/each}
                            </div>
                        </div>
                    {/if}
                {/if}

                {#if showsContent}
                    <HeightHandle container={split} edge="bottom" on:drag={(e) => (dragHeight = limitListsHeight(e.detail))} on:drop={() => saveHeight(listsHeight)} on:reset={() => saveHeight(DEFAULT_LISTS_HEIGHT)} />
                {/if}
            </div>
        {/if}

        {#if showsContent}
            <div class="content">
                {#if !$focusMode}
                    <div class="header context #projectTab" data-title={translateText("remote.project: ", $dictionary) + `<b>${($editingProjectTemplate ? $projectTemplates[$editingProjectTemplate]?.name : currentProject?.name) || ""}</b>`}>
                        {#if $editingProjectTemplate}
                            <Icon id="templates" size={0.8} white />
                            <span class="name">{$projectTemplates[$editingProjectTemplate]?.name || ""}</span>
                        {:else if currentProjectPcoFolderId}
                            {@const hasUpdates = $pcoPlansWithUpdates.includes($activeProject || "")}
                            <Icon id={hasUpdates ? "cloud_download" : "cloud"} title={hasUpdates ? "Changes available" : "Planning Center"} size={0.9} white />
                        {/if}

                        <p class="summary">{summary}</p>

                        {#if $editingProjectTemplate}
                            <MaterialButton title="actions.close" style="width: 22px;height: 22px;min-height: 0;padding: 0;" on:click={closeTemplate}>
                                <Icon id="close" size={0.9} white />
                            </MaterialButton>
                        {:else}
                            {#if contentItems.length}
                                <MaterialButton title="popup.service_check" style="width: 22px;height: 22px;min-height: 0;padding: 0;" on:click={() => activePopup.set("service_check")}>
                                    <Icon id="check" size={0.9} white />
                                </MaterialButton>
                            {/if}
                            <MaterialButton class="moreButton" title="create_show.more_options" style="width: 22px;height: 22px;min-height: 0;padding: 0;" on:click={() => (showProjectDropdown = !showProjectDropdown)}>
                                <Icon id="more" size={0.9} white />
                            </MaterialButton>
                        {/if}

                        {#if canAddContent}
                            <MaterialButton
                                class="addButton"
                                title={contentMenuOpen ? "actions.close" : "nt.add_to_playlist"}
                                style="width: 22px;height: 22px;min-height: 0;padding: 0;"
                                on:click={() => {
                                    contentMenuOpen = !contentMenuOpen
                                    addMenuOpen = false
                                }}
                            >
                                <Icon id="add" size={1.1} style={contentMenuOpen ? "transform: rotate(135deg);" : ""} white />
                            </MaterialButton>
                        {/if}

                        {#if showProjectDropdown && currentProject}
                            <!-- WIP use context menu style -->
                            <div class="projectDropdown" transition:fade={{ duration: 100 }} role="none" on:click={() => (showProjectDropdown = false)}>
                                {#if currentProjectIsOnStage && $activeProject}
                                    <MaterialButton title="Sync with OnStage" icon="refresh" on:click={() => refreshOnStageProject($activeProject || "")} white>
                                        <T id="cloud.sync" />
                                    </MaterialButton>

                                    <div class="DIVIDER"></div>
                                {/if}

                                {#if currentProjectPcoFolderId && $activeProject}
                                    <MaterialButton title="Sync with Planning Center" icon="refresh" on:click={() => refreshPcoProject(currentProjectPcoFolderId || "", $activeProject || "")} white>
                                        <T id="cloud.sync" />
                                    </MaterialButton>

                                    <div class="DIVIDER"></div>
                                {/if}

                                {#if currentProject.sourcePath}
                                    <MaterialButton title="actions.save_to_file" icon="save" on:click={() => currentProject && exportProject(currentProject, $activeProject || "", currentProject.sourcePath)} white>
                                        <T id="actions.save_to_file" />
                                    </MaterialButton>
                                {/if}

                                <!-- export -->
                                <MaterialButton title="actions.export" icon="export" on:click={openExport} white>
                                    <T id="actions.export" />
                                </MaterialButton>

                                <MaterialButton title="export.data_link" icon="bind" on:click={() => currentProject && shareProjectLink(currentProject, $activeProject || "")} white>
                                    <T id="export.data_link" />
                                </MaterialButton>

                                <div class="DIVIDER"></div>

                                <MaterialButton title="timeline.toggle_timeline" on:click={() => special.update((a) => ({ ...a, projectTimelineActive: !a.projectTimelineActive }))}>
                                    <Icon id="timeline" white={!$special.projectTimelineActive} />

                                    {#if $special.projectTimelineActive}<Icon id="check" size={0.7} white />{/if}

                                    <p><T id="timeline.toggle_timeline" /></p>
                                </MaterialButton>

                                {#if currentProject.shows?.some((a) => a.type === "section")}
                                    <div class="DIVIDER"></div>

                                    <MaterialButton title="actions.collapsed" icon="collapse" on:click={() => toggleSectionsCollapsed()} white={!currentProject.sectionsCollapsed}>
                                        {#if currentProject.sectionsCollapsed}<Icon id="check" size={0.7} white />{/if}

                                        <T id="actions.collapsed" />
                                    </MaterialButton>

                                    <MaterialButton title="actions.lock_sections" icon="lock" on:click={() => lockSections()} white={!currentProject.sectionsLocked}>
                                        {#if currentProject.sectionsLocked}<Icon id="check" size={0.7} white />{/if}

                                        <T id="actions.lock_sections" />
                                    </MaterialButton>
                                {/if}
                            </div>
                        {/if}
                    </div>
                {/if}

                {#if $editingProjectTemplate}
                    <ProjectContentList bind:addMenuOpen={contentMenuOpen} bind:canAdd={canAddContent} tree={[]} isTemplate />
                {:else}
                    <ProjectContentList bind:addMenuOpen={contentMenuOpen} bind:canAdd={canAddContent} {tree} />
                {/if}
            </div>
        {/if}
    </div>
</div>

<style>
    .main {
        /* max-height: 50%; */
        /* width: 100%; */
        position: relative;
        display: flex;
        flex-direction: column;
        flex: 1;
        overflow-y: auto;
    }

    .split {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
    }
    .lists,
    .content {
        position: relative;
        display: flex;
        flex-direction: column;
        min-height: 0;
    }
    .lists {
        flex-shrink: 0;
    }
    /* above the header of the content */
    .lists > :global(.handle) {
        z-index: 201;
    }
    .content {
        flex: 1;
    }

    .sectionTitle {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
        height: 24px;
        margin: 4px 8px 4px 14px;

        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--text-muted);
    }

    /* number of items, length, menu */
    .header {
        position: relative;
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
        height: 28px;
        padding: 0 8px 0 14px;

        font-size: 11px;
        font-weight: 600;
        background-color: var(--primary-darkest);
        border-top: 1px solid var(--primary-lighter);

        z-index: 200;
    }
    .header .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .header .summary {
        flex: 1;
        min-width: 0;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        font-variant-numeric: tabular-nums;
        color: var(--text-muted);
    }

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

    .list.projects :global(.droparea) {
        padding: 0 0 12px;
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

    .projectTemplates {
        display: flex;
        flex-direction: column;

        border-top: 1px solid var(--primary-lighter);
        box-shadow: 0 -3px 5px rgb(0 0 0 / 0.05);

        background-color: var(--primary-darker);

        overflow: hidden;
    }
    .projectTemplates .scroll {
        max-height: calc(33px * 3.6);
        overflow-y: auto;
    }

    .title {
        font-weight: 500;
        padding: 4px 14px;
        font-size: 0.8rem;
        opacity: 0.8;
        background: var(--primary-darkest);
        border-bottom: 1px solid var(--primary-lighter);
    }

    /* add menu */

    /* +/x rotate */
    .main :global(svg) {
        transition: transform 0.2s ease;
    }

    .addMenu {
        position: absolute;
        top: 0;
        right: 10px;
        z-index: 201;

        display: flex;
        flex-direction: column;
        gap: 2px;

        max-height: calc(100% - 10px);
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

    .actionType {
        position: absolute;
        top: 50%;
        right: 14px;
        transform: translateY(-50%);

        display: flex;
        align-items: center;

        opacity: 0.2;
    }

    /* options */

    .options {
        padding: 8px;
        padding-top: 10px;
    }

    /* dropdown */

    .projectDropdown {
        position: absolute;
        top: 28px;
        right: 8px;
        overflow: hidden;

        display: flex;
        flex-direction: column;
        align-items: flex-start;

        /* backdrop-filter: blur(10px);
        background-color: rgb(0 0 10 / 0.3); */

        background-color: var(--primary-darkest);
        border-radius: var(--radius);

        border: 1px solid var(--primary-lighter);

        z-index: 1;
        box-shadow: 0 2px 5px rgb(0 0 0 / 0.3);
    }

    .projectDropdown :global(button) {
        width: 100%;
        justify-content: start;
        padding: 8px 12px;
        border-radius: 0;

        font-weight: normal;
        font-size: 0.9em;
    }

    .projectDropdown .DIVIDER {
        width: 100%;
        height: 1px;
        background-color: var(--primary-lighter);
    }
</style>
