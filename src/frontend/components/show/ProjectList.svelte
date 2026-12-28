<script lang="ts">
    import { onMount } from "svelte"
    import type { Tree } from "../../../types/Projects"
    import { activeProfile, activeProject, contentProviderData, folders, labelsDisabled, openedFolders, projects } from "../../stores"
    import { history } from "../helpers/history"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import Button from "../inputs/Button.svelte"
    import HiddenInput from "../inputs/HiddenInput.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Loader from "../main/Loader.svelte"
    import Center from "../system/Center.svelte"
    import SelectElem from "../system/SelectElem.svelte"
    import { isProjectLinked, openProject } from "./project"

    export let tree: Tree[]
    export let readOnly = false

    let visibleArchives: string[] = []

    function checkIfShown(project: any, _updater: any = null) {
        let allOpened = true
        project.path!.split("/").forEach((id: string) => {
            if (id.length && !$openedFolders.includes(id)) allOpened = false
        })
        return allOpened
    }

    let startLoading: boolean = tree.length < 50
    onMount(() => {
        // remove any deleted opened folders (and remove duplicates)
        openedFolders.set([...new Set($openedFolders.filter((id) => $folders[id]))])

        setTimeout(() => (startLoading = true), 20)
    })

    let foldersWithoutContent: string[] = []
    $: if (tree && $openedFolders) checkFolders()
    function checkFolders() {
        foldersWithoutContent = []
        // only check opened folders
        $openedFolders.forEach((folderId) => {
            if (Object.values($projects).find((a) => a.parent === folderId)) return
            if (Object.values($folders).find((a) => a.parent === folderId)) return

            foldersWithoutContent.push(folderId)
        })
    }

    let archivedCount: { [key: string]: { id: string; count: number } } = {}
    $: if (tree) checkArchivedCount()
    function checkArchivedCount() {
        archivedCount = {}
        tree.forEach((project) => {
            if (project.type === "folder" || !project.archived) return

            if (!archivedCount[project.parent]) {
                archivedCount[project.parent] = { id: project.id, count: 0 }
            }
            archivedCount[project.parent].count++
        })
    }

    // folders first, then the playlists that are not in a folder
    $: isRootProject = (a: Tree) => a.parent === "/" && a.type !== "folder"
    $: orderedTree = [...tree.filter((a) => !isRootProject(a)), ...tree.filter(isRootProject)]

    let editActive = false
    function rename(id: string, value: string) {
        // if (editActive) return

        history({ id: "UPDATE", newData: { key: "name", data: value }, oldData: { id }, location: { page: "show", id: "project_key" } })
    }
    function renameFolder(id: string, value: string) {
        // if (editActive) return

        history({ id: "UPDATE", newData: { key: "name", data: value }, oldData: { id }, location: { page: "show", id: "project_folder_key" } })
    }

    // click

    function open(e: any, id: string) {
        if (e.detail.target.closest(".edit") || e.detail.target.querySelector(".edit") || editActive) return
        if (e.detail.ctrl) return

        openProject(id, !e.detail.alt)
    }

    function toggleFolder(e: any, project: any, opened: boolean) {
        if (editActive || e.detail.ctrl || e.detail.target.classList.contains("name") || e.detail.target.classList.contains("add")) return

        if (opened) {
            let spliced = $openedFolders
            if (spliced.indexOf(project.id) > -1) {
                spliced.splice(spliced.indexOf(project.id), 1)
                openedFolders.set(spliced)
            }
        } else if (!$openedFolders.includes(project.id)) {
            openedFolders.set([...$openedFolders, project.id])
        }

        opened = !opened
    }

    ///

    let pathToActive = ""
    $: if ($activeProject || tree) updateActivePath()
    function updateActivePath() {
        let paths: string[] = []
        let currentParent = $projects[$activeProject!]?.parent

        let loopstop = 0
        while ((currentParent || "/") !== "/" && loopstop < 80) {
            loopstop++

            paths.push(currentParent)
            currentParent = $folders[currentParent]?.parent
        }
        pathToActive = paths.reverse().join("/")
    }
</script>

{#if tree.length}
    {#if startLoading}
        <div class="fullTree">
            {#each orderedTree as project}
                {@const opened = $openedFolders.includes(project.id)}
                {@const shown = checkIfShown(project, $openedFolders)}
                {@const isArchivedShown = !project.archived || visibleArchives.includes(project.parent)}
                {@const isEmpty = project.type === "folder" && foldersWithoutContent.includes(project.id)}
                {@const isReadOnly = readOnly || project.readOnly}
                {@const noEditing = !!($activeProfile && project.parent === "/" && project.name)}

                <div class="projectItem" style="--level: {project.index || 0};">
                    <!-- , path: project.path -->
                    <SelectElem id={project.type || "project"} data={{ type: project.type || "project", id: project.id }} draggable={!isReadOnly && !noEditing} trigger="column" borders="center">
                        {#if project.type === "folder" && (project.parent === "/" || shown)}
                            <MaterialButton title="{opened ? 'actions.close' : 'main.open'}: <b>{project.name}</b>" on:click={(e) => toggleFolder(e, project, opened)} class="folder context #folder{isReadOnly ? '_readonly' : noEditing ? '_noediting' : ''}" isActive={pathToActive.includes(project.id)} tab>
                                <span class="arrow" class:opened><Icon id="arrow_right" size={0.9} white /></span>
                                <Icon id="folder" class="glyph" size={1.2} white />
                                <HiddenInput value={project.name} id={"folder_" + project.id} on:edit={(e) => renameFolder(project.id, e.detail.value)} bind:edit={editActive} allowEdit={!isReadOnly && !noEditing} />
                            </MaterialButton>
                        {:else if project.id && shown && isArchivedShown}
                            <MaterialButton title="actions.id_select_project: <b>{project.name}</b>" on:click={(e) => open(e, project.id)} class="context #project_button{isReadOnly ? '_readonly' : ''}" isActive={$activeProject === project.id} tab>
                                <Icon id={isProjectLinked($projects[project.id], project.id, $contentProviderData) ? "cloud" : "project"} class="glyph {$projects[project.id]?.archived ? 'archived' : ''}" size={1.2} white />
                                <HiddenInput value={project.name} id={"project_" + project.id} on:edit={(e) => rename(project.id, e.detail.value)} bind:edit={editActive} allowEdit={!isReadOnly} />
                            </MaterialButton>
                        {/if}
                    </SelectElem>
                </div>

                {#if shown && project.archived && !visibleArchives.includes(project.parent) && project.id === archivedCount[project.parent].id}
                    <div style="margin-inline-start: {16 * (project.index || 0)}px;display: flex;align-items: center;flex-direction: column;">
                        <Button
                            on:click={() => {
                                visibleArchives.push(project.parent)
                                visibleArchives = visibleArchives
                            }}
                            style="width: 100%;border-top: 1px solid var(--primary-lighter);font-size: 0.9em;"
                            center
                        >
                            <Icon id="archive" size={0.8} white right />
                            <p style="display: flex;align-items: center;gap: 6px;"><T id="actions.show_archived" /> <span style="opacity: 0.4;font-size: 0.9em;">{archivedCount[project.parent].count}</span></p>
                        </Button>
                    </div>
                {/if}

                {#if shown && isEmpty && !isReadOnly}
                    <div style="margin-inline-start: {16 * ((project.index || 0) + 1)}px;display: flex;align-items: center;flex-direction: column;padding: 12px;">
                        <p style="opacity: 0.5;padding-bottom: 8px;"><T id="empty.general" /></p>

                        <MaterialButton variant="outlined" icon="add" title="new.project" style="justify-content: start;padding: 6px 14px;" on:click={() => history({ id: "UPDATE", newData: { replace: { parent: project.id } }, location: { page: "show", id: "project" } })}>
                            {#if !$labelsDisabled}<p><T id="new.project" /></p>{/if}
                        </MaterialButton>
                    </div>
                {/if}
            {/each}
        </div>
    {:else}
        <Center>
            <Loader />
        </Center>
    {/if}
{:else}
    <Center faded>
        <T id="empty.general" />
    </Center>
{/if}

<style>
    .fullTree {
        display: flex;
        flex-direction: column;
    }

    .projectItem :global(button.tab) {
        width: 100%;
        min-height: 25px;
        /* 14px for the arrow of a folder */
        padding: 0 10px 0 calc(24px + var(--level) * 16px);
        justify-content: flex-start !important;
        gap: 6px;

        font-size: 13px;
        font-weight: normal;
        border: none !important;
        box-shadow: none !important;
    }
    .projectItem :global(button.tab.folder) {
        padding-inline-start: calc(10px + var(--level) * 16px);
        gap: 0;
    }
    .projectItem :global(button.folder .glyph) {
        margin-inline-end: 6px;
    }
    .projectItem :global(button:hover:not(.isActive)) {
        background-color: var(--hover) !important;
    }
    .projectItem :global(button.tab.isActive) {
        background-color: transparent !important;
        cursor: pointer;
    }
    /* the open playlist */
    .projectItem :global(button.tab.isActive:not(.folder)) {
        background-color: var(--row-selected) !important;
        box-shadow: inset 0 0 0 1px var(--row-outline) !important;
        border-radius: var(--radius);
    }

    .projectItem :global(p) {
        margin: 0;
    }
    .projectItem :global(.glyph) {
        padding: 0.18em;
        color: #ffffff;
        background-color: var(--accent-fill);
        border-radius: var(--radius);
    }
    .projectItem :global(.glyph.archived) {
        background-color: var(--control-hover);
    }

    .arrow {
        display: flex;
        width: 14px;
        opacity: 0.7;
    }
    .arrow.opened {
        transform: rotate(90deg);
    }
</style>
