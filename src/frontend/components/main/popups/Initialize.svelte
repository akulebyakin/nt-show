<script lang="ts">
    import { onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain, sendMain } from "../../../IPC/main"
    import { activePopup, dataPath, dictionary, guideActive, language, popupData, timeFormat } from "../../../stores"
    import { createData } from "../../../utils/createData"
    import { getLanguageList, setLanguage, translateText } from "../../../utils/language"
    import { setSimpleMode } from "../../../utils/simpleMode"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import HRule from "../../input/HRule.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialFolderPicker from "../../inputs/MaterialFolderPicker.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"

    onMount(() => {
        if (!$dataPath) sendMain(Main.DATA_PATH)

        // check time format (based on browser language)
        const locale = navigator.language
        const use12Hour = Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions().hour12
        if (use12Hour === true) timeFormat.set("12")
    })

    // NT Show: people who come from PowerPoint start with less on the screen
    const modes = [
        { simple: true, title: "nt.simple_mode", hint: "nt.simple_choice_hint", icon: "slide" },
        { simple: false, title: "nt.full_mode", hint: "nt.full_choice_hint", icon: "options" }
    ]
    let simple = true

    function create() {
        setSimpleMode(simple)

        requestMain(Main.GET_PATHS, undefined, (a) => (a ? createData(a) : null))

        sendMain(Main.REFRESH_SHOWS)

        guideActive.set(true)
        activePopup.set(null)
    }

    function restore() {
        popupData.set({ back: "initialize" })
        activePopup.set("restore")
    }

    $: languageText = translateText("settings.language", $dictionary)
    $: languageLabel = `${languageText}${languageText === "Language" ? "" : "/Language"}`

    // same as Files.svelte
    function updateDataPath(e: any) {
        const oldPath = $dataPath
        const newPath = e.detail

        sendMain(Main.UPDATE_DATA_PATH, { newPath, oldPath })
        dataPath.set(newPath)
    }
</script>

<MaterialButton style="inset-inline-end: 0;" class="popup-options" icon="import" iconSize={1.3} title="setup.restore_data" on:click={restore} white />

<div class="main">
    <p><T id="setup.good_luck" /></p>
    <p style="opacity: 0.8;"><T id="setup.tips" /></p>

    <HRule />

    <p style="margin-bottom: 10px;font-style: italic;font-size: 0.8em;opacity: 0.5;"><T id="setup.change_later" />:</p>

    <div class="modes" role="radiogroup">
        {#each modes as mode}
            <button class="mode" class:active={simple === mode.simple} role="radio" aria-checked={simple === mode.simple} on:click={() => (simple = mode.simple)}>
                <Icon id={mode.icon} size={1.6} white />
                <span class="text">
                    <b><T id={mode.title} /></b>
                    <span class="hint"><T id={mode.hint} /></span>
                </span>
            </button>
        {/each}
    </div>

    <InputRow>
        <MaterialDropdown style="width: 50%;" label={languageLabel} value={$language} options={getLanguageList()} on:change={(e) => setLanguage(e.detail)} flags />
        <MaterialToggleSwitch style="width: 50%;" label="settings.use24hClock" checked={$timeFormat === "24"} on:change={(e) => timeFormat.set(e.detail ? "24" : "12")} />
    </InputRow>

    <MaterialFolderPicker PICK_ID="DATA_SHOWS" label={translateText("settings.data_location", $dictionary)} value={$dataPath} on:change={updateDataPath} openButton={false} />

    <MaterialButton variant="outlined" class="start" style="font-size: 1.8em;padding: 15px;margin-top: 20px;" on:click={create} white>
        <Icon id="check" size={2.5} />
        <T id="setup.get_started" />
    </MaterialButton>

    <!-- <HRule title="setup.or" />

    <MaterialButton variant="outlined" style="padding: 8px;" on:click={restore} white>
        <Icon id="import" style="margin-inline-start: 0.5em;" size={1.2} white />
        <T id="setup.restore_data" />
    </MaterialButton> -->
</div>

<style>
    .main {
        display: flex;
        flex-direction: column;

        width: 50vw;
    }

    .modes {
        display: flex;
        gap: 10px;
        margin-bottom: 14px;
    }
    .mode {
        flex: 1;
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 14px;

        font-family: inherit;
        font-size: 1em;
        text-align: start;
        color: var(--text);
        background-color: var(--control);
        border: 2px solid var(--border);
        border-radius: var(--radius);
        cursor: pointer;
    }
    .mode:hover {
        background-color: var(--control-hover);
    }
    .mode.active {
        border-color: var(--secondary);
    }
    .mode .text {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .mode .hint {
        font-size: 0.8em;
        line-height: 1.35;
        white-space: normal;
        color: var(--text-muted);
    }
</style>
