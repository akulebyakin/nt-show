<script lang="ts">
    import { Main } from "../../../../types/IPC/Main"
    import { importFromClipboard } from "../../../converters/importHelpers"
    import { sendMain } from "../../../IPC/main"
    import { activePopup, activeProject, editingProjectTemplate, os, projects } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { simpleMode } from "../../../utils/simpleMode"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import HRule from "../../input/HRule.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import Tip from "../Tip.svelte"
    import ChurchPlanningSongs from "./transfer/ChurchPlanningSongs.svelte"
    import FormatTile from "./transfer/FormatTile.svelte"
    import { chooseAndImport, getHint, partFormats, popularFormats, powerkeyFormat, programFormats, type ImportFormat } from "./transfer/importFormats"

    export let fromPlaylist = false

    $: project = $editingProjectTemplate ? null : $projects[$activeProject || ""]
    let addToPlaylist = fromPlaylist

    const powerpoint = popularFormats.find((a) => a.id === "powerpoint")!

    // the formats of office programs
    const simpleFormats = popularFormats.filter((a) => ["powerpoint", "pdf", "word", "txt"].includes(a.id))

    const allSections: { title: string; formats: ImportFormat[] }[] = [
        { title: "nt.transfer_popular", formats: popularFormats },
        { title: "nt.transfer_programs", formats: programFormats },
        { title: "nt.transfer_parts", formats: partFormats }
    ]

    $: sections = $simpleMode ? [{ title: "nt.transfer_popular", formats: simpleFormats }] : allSections

    const powerpointOptions = [
        { name: "info.slides", description: "Imperfect formatting.", icon: "txt", click: () => choose(powerpoint) },
        { name: "PDF", description: `Requires LibreOffice${$os.platform === "linux" ? "" : " or PowerPoint"} installed.`, icon: "pdf", click: () => sendMain(Main.PPT_TO_PDF) },
        { name: "PDF (Online)", description: "Requires network connection, and manual steps.", icon: "pdf", click: onlineConvert },
        { name: "Controller (Deprecated)", description: "Requires PowerPoint/Keynote installed. Useful for live streams, but buggy.", icon: "powerkey", click: () => choose(powerkeyFormat) }
    ]
    let powerpointPage = false
    let churchPlanningPage = false

    function choose(format: ImportFormat | null) {
        chooseAndImport(format, project && addToPlaylist ? $activeProject : null)
    }

    function onlineConvert() {
        sendMain(Main.URL, "https://www.ilovepdf.com/powerpoint_to_pdf")
        activePopup.set(null)
    }

    function pasteText() {
        importFromClipboard()
        activePopup.set(null)
    }
</script>

{#if powerpointPage}
    <MaterialButton class="popup-back" icon="back" iconSize={1.3} title="actions.back" on:click={() => (powerpointPage = false)} />

    <div class="list">
        {#each powerpointOptions as option}
            <FormatTile name={translateText(option.name)} hint={option.description} logo={option.icon} on:click={option.click} />
        {/each}
    </div>

    <Tip value="The best option would generally be to get a hold of the presentation as PDF format in the first place." top={20} />
{:else if churchPlanningPage}
    <MaterialButton class="popup-back" icon="back" iconSize={1.3} title="actions.back" on:click={() => (churchPlanningPage = false)} />

    <ChurchPlanningSongs projectId={project && addToPlaylist ? $activeProject : null} />
{:else}
    <button class="any" on:click={() => choose(null)}>
        <Icon id="import" size={2} white />
        <span>
            <b><T id="nt.transfer_choose" /></b>
            <span class="tip"><T id="nt.transfer_choose_tip" /></span>
        </span>
    </button>

    {#if project}
        <MaterialToggleSwitch label="{translateText('nt.transfer_to_playlist')} «{project.name}»" style="margin-top: 10px;" checked={addToPlaylist} on:change={(e) => (addToPlaylist = e.detail)} />
    {/if}

    {#each sections as section}
        <HRule title={section.title} />
        <div class="grid">
            {#if section.formats === programFormats}
                <FormatTile name="Church Planning" hint={translateText("nt.church_planning_hint")} icon="calendar" on:click={() => (churchPlanningPage = true)} />
            {/if}
            {#each section.formats as format}
                <FormatTile name={translateText(format.name)} hint={getHint(format)} title={getHint(format)} icon={format.icon} logo={format.id} on:click={() => choose(format)} />
            {/each}
        </div>

        {#if section.formats === popularFormats}
            <div class="extra">
                <MaterialButton variant="outlined" on:click={pasteText} title="actions.paste [Ctrl+Alt+I]" small>
                    <Icon id="paste" size={1} white />
                    <T id="nt.transfer_clipboard" />
                </MaterialButton>
                <MaterialButton variant="outlined" on:click={() => (powerpointPage = true)} small>
                    <Icon id="options" size={1} white />
                    <T id="nt.transfer_powerpoint_more" />
                </MaterialButton>
            </div>
        {/if}
    {/each}
{/if}

<style>
    .any {
        display: flex;
        align-items: center;
        gap: 16px;
        width: 100%;
        padding: 16px 20px;

        font-family: inherit;
        font-size: 0.95em;
        text-align: start;

        color: white;
        /* the accent, darker: white text stays easy to read */
        background-color: color-mix(in srgb, var(--secondary) 72%, black);
        border: none;
        border-radius: var(--radius);
        cursor: pointer;
    }
    .any:hover {
        filter: brightness(1.1);
    }
    .any > span {
        display: flex;
        flex-direction: column;
        gap: 3px;
    }
    .any .tip {
        font-size: 0.82em;
        opacity: 0.9;
    }

    .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
        gap: 6px;
    }
    .list {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }
    .extra {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 6px;
    }
</style>
