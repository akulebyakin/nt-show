<script lang="ts">
    import { EXPORT } from "../../../../../types/Channels"
    import { Main } from "../../../../../types/IPC/Main"
    import type { Project } from "../../../../../types/Projects"
    import type { Show } from "../../../../../types/Show"
    import { sendMain } from "../../../../IPC/main"
    import { activePopup, activeProject, projects, selected, shows, showsCache, special } from "../../../../stores"
    import { wait } from "../../../../utils/common"
    import { translateText } from "../../../../utils/language"
    import { registerPopupSubmit } from "../../../../utils/popup"
    import { send } from "../../../../utils/request"
    import { save } from "../../../../utils/save"
    import { exportProject } from "../../../export/project"
    import { exportProPlaylist, getSkippedItems } from "../../../export/proPlaylist"
    import { loadShows } from "../../../helpers/setShow"
    import T from "../../../helpers/T.svelte"
    import HRule from "../../../input/HRule.svelte"
    import MaterialButton from "../../../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../../inputs/MaterialDropdown.svelte"
    import MaterialToggleSwitch from "../../../inputs/MaterialToggleSwitch.svelte"
    import Center from "../../../system/Center.svelte"
    import Loader from "../../Loader.svelte"
    import FormatTile from "../transfer/FormatTile.svelte"
    import { convertShowSlidesToImages, exportFormats, getActiveShowId, getShowIdsFromType } from "./exportHelper"
    import PdfExport from "./PdfExport.svelte"

    /** the playlist to export, the open one by default */
    export let projectId = ""

    registerPopupSubmit(exportClick)

    let previewShow: Show | null = null
    let showIds: string[] = []
    let loading = false

    type ExportType = "project" | "selected_shows" | "all_shows"

    // WHAT

    const projectOptions = Object.entries($projects)
        .filter(([, project]) => !project.deleted && !project.archived)
        .sort(([, a], [, b]) => (b.used || b.created || 0) - (a.used || a.created || 0))
        .map(([value, project]) => ({ value, label: project.name || "—" }))
    let selectedProject = projectId || $activeProject || projectOptions[0]?.value || ""
    $: project = $projects[selectedProject] as Project | undefined

    // songs selected in the list, otherwise the open one
    const selectedIds = getShowIdsFromType.selected_shows().filter((id) => $shows[id])
    const allCount = getShowIdsFromType.all_shows().length

    $: types = [
        { id: "project", icon: "project", name: "nt.transfer_what_playlist", hint: project?.name || "", disabled: !projectOptions.length },
        { id: "selected_shows", icon: "slide", name: selectedIds.length > 1 ? "nt.transfer_what_selected" : "nt.transfer_what_song", hint: selectedIds.length > 1 ? selectedIds.length.toString() : $shows[selectedIds[0]]?.name || translateText("nt.transfer_no_song"), disabled: !selectedIds.length },
        { id: "all_shows", icon: "shows", name: "nt.transfer_what_all", hint: allCount.toString(), disabled: !allCount }
    ] as { id: ExportType; icon: string; name: string; hint: string; disabled: boolean }[]

    let exportType: ExportType = getDefaultType()
    function getDefaultType(): ExportType {
        if (projectId) return "project"
        if ($selected.id?.includes("show") && selectedIds.length) return "selected_shows"
        if ($activeProject) return "project"
        if (selectedIds.length) return "selected_shows"
        return projectOptions.length ? "project" : "all_shows"
    }

    // FORMAT

    const formatsByType: Record<ExportType, string[]> = {
        project: ["project", "proPlaylist", "pro", "pdf", "txt", "show"],
        selected_shows: ["show", "pro", "pdf", "txt", "image", "project"],
        all_shows: ["show", "pro", "txt"]
    }
    $: formats = formatsByType[exportType].map((id) => exportFormats.find((a) => a.id === id)!)

    let exportFormat = formatsByType[exportType][0]
    $: if (!formatsByType[exportType].includes(exportFormat)) exportFormat = formatsByType[exportType][0]

    $: skipped = exportType === "project" && exportFormat === "proPlaylist" ? getSkippedItems(project) : []
    $: nothingToExport = exportType === "project" ? (["project", "proPlaylist", "pdf"].includes(exportFormat) ? !project?.shows?.length : !showIds.length) : exportType === "all_shows" ? !allCount : !showIds.length
    $: exportCount = ["show", "txt", "pro"].includes(exportFormat) ? (exportType === "all_shows" ? allCount : showIds.length) : 0

    ///

    $: updateActive(exportType, selectedProject)
    async function updateActive(type: ExportType, currentProject: string) {
        loading = true
        // a song can be in a playlist more than once
        showIds = [...new Set((type === "project" ? getShowIdsFromType.project(true, currentProject) : type === "selected_shows" ? selectedIds : []) || [])].filter((id) => $shows[id])

        const showId = showIds[0] || getActiveShowId()
        if (showId) {
            await loadShows([showId])
            previewShow = { ...$showsCache[showId], id: showId }
        }

        loading = false
    }

    function openFolder() {
        send(EXPORT, ["OPEN_FOLDER"], {})
    }

    async function exportClick() {
        if (loading || nothingToExport) return

        // until the "Exported!" message takes the place of this window
        loading = true

        // save all shows before exporting
        save()
        await wait(500)

        if (exportType === "all_shows") {
            send(EXPORT, ["ALL_SHOWS"], { type: exportFormat })
            return
        }

        if (exportFormat === "proPlaylist") {
            if (!project) return
            await exportProPlaylist(project)
        } else if (exportFormat === "project") {
            let projectToExport = exportType === "project" ? project : undefined
            if (!projectToExport) {
                if (!showIds.length || !previewShow) return

                projectToExport = {
                    name: previewShow.name,
                    notes: "",
                    created: previewShow.timestamps?.created || Date.now(),
                    parent: "/",
                    shows: showIds.map((id) => ({ type: "show", id }))
                }
            }

            await exportProject(projectToExport, exportType === "project" ? selectedProject : "")
        } else if (exportFormat === "image") {
            // only first selected show
            const showName = $showsCache[showIds[0]]?.name
            const images = await convertShowSlidesToImages(showIds[0])
            images.forEach((base64, i) => {
                if (!base64) return
                sendMain(Main.SAVE_IMAGE, { base64, filePath: ["Images", showName, `${i + 1}.jpg`], format: "jpg", openFolder: i === 0 })
            })
            activePopup.set(null)
        } else if (exportFormat === "pdf") {
            // const ratio = getResolution() // { width: 16, height: 9 }
            // const size = { width: 1920, height: Math.round(1920 / ratio.width) * ratio.height }
            // const micronsSize = { width: Math.round((size.width / 96) * 25400), height: Math.round((size.height / 96) * 25400) }
            let finalShowIds = showIds
            const pdfProject = exportType === "project" ? project : undefined
            if (pdfProject) {
                pdfOptions.oneFile = true
                pdfOptions.name = pdfProject.name
                const items = pdfProject.shows || []
                finalShowIds = items
                    .filter((item) => {
                        const type = item.type || "show"
                        if (type === "show") return true
                        if (type === "section") return true
                        if (type === "image" || type === "video" || type === "audio") return true
                        return false
                    })
                    .map((item) => item.id)
            }
            const showNames = finalShowIds.map((id) => $shows[id]?.name || "")
            send(EXPORT, ["GENERATE"], { type: exportFormat, showIds: finalShowIds, showNames, options: pdfOptions, projectItems: pdfProject?.shows })
        } else {
            const showNames = showIds.map((id) => $shows[id]?.name || "")
            send(EXPORT, ["GENERATE"], { type: exportFormat, showIds, showNames })
        }
    }

    let pdfOptions: any = {}

    function setIncludeMedia(e: any) {
        special.update((a) => ({ ...a, projectIncludeMedia: e.detail }))
    }
</script>

<p class="step"><T id="export.option_type" /></p>
<div class="grid">
    {#each types as type}
        <FormatTile name={translateText(type.name)} hint={type.hint} title={type.hint} icon={type.icon} active={exportType === type.id} disabled={type.disabled} on:click={() => (exportType = type.id)} />
    {/each}
</div>

{#if exportType === "project" && projectOptions.length > 1}
    <MaterialDropdown label="nt.transfer_what_playlist" style="margin-top: 6px;" options={projectOptions} value={selectedProject} on:change={(e) => (selectedProject = e.detail)} />
{/if}

<p class="step" style="margin-top: 20px;"><T id="export.option_format" /></p>
<div class="grid">
    {#each formats as format}
        <FormatTile name={translateText(format.name)} hint={format.hint} icon={format.icon || ""} logo={format.logo} active={exportFormat === format.id} on:click={() => (exportFormat = format.id)} />
    {/each}
</div>

{#if exportFormat === "pdf"}
    <HRule />
    {#key exportType}
        <PdfExport bind:pdfOptions {previewShow} showCount={showIds.length} {exportType} />
    {/key}
{:else if exportFormat === "project" || exportFormat === "proPlaylist"}
    <MaterialToggleSwitch label="export.include_media" style="margin-top: 16px;" checked={$special.projectIncludeMedia ?? true} defaultValue={true} on:change={setIncludeMedia} />
{/if}

{#if skipped.length}
    <p class="note"><T id="nt.transfer_skipped" /> {skipped.join(", ")}</p>
{/if}

{#if loading}
    <Center padding={10}>
        <Loader />
    </Center>
{/if}

<div class="buttons">
    <MaterialButton variant="contained" style="flex: 1;" icon="export" info={exportCount > 1 ? exportCount.toString() : ""} disabled={nothingToExport} on:click={exportClick}>
        <T id="export.export" />
    </MaterialButton>
    <MaterialButton variant="outlined" icon="folder" title="nt.transfer_folder_tip" on:click={openFolder} white>
        <T id="nt.transfer_folder" />
    </MaterialButton>
</div>

<style>
    .step {
        margin-bottom: 8px;
        font-size: 0.85em;
        opacity: 0.8;
    }

    .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
        gap: 6px;
    }

    .note {
        margin-top: 12px;
        font-size: 0.8em;
        opacity: 0.8;
        white-space: normal;
    }

    .buttons {
        display: flex;
        gap: 6px;
        margin-top: 20px;
    }
</style>
