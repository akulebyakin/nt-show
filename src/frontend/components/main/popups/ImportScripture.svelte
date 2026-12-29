<script lang="ts">
    import type { CustomBibleListContent } from "json-bible/lib/api/ApiBible"
    import { uid } from "uid"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain, sendMain } from "../../../IPC/main"
    import { drawerTabsData, language, scriptures } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { addBuiltinBible, builtinBibles, getBibleLanguage, getLanguageName, MAIN_LANGUAGES, normalizeLanguage, sortLanguages } from "../../drawer/bible/bibleLanguages"
    import { customBibleData, getApiBiblesList } from "../../drawer/bible/scripture"
    import { sortByName } from "../../helpers/array"
    import T from "../../helpers/T.svelte"
    import HRule from "../../input/HRule.svelte"
    import Link from "../../inputs/Link.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialCheckbox from "../../inputs/MaterialCheckbox.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import Center from "../../system/Center.svelte"
    import Loader from "../Loader.svelte"

    let page: "translations" | "file" = "translations"

    // LANGUAGE

    // start with the language of the open Bible
    const activeId = $drawerTabsData.scripture?.activeSubTab || ""
    const activeLanguage = $scriptures[activeId]?.collection ? "" : getBibleLanguage(activeId, $scriptures[activeId])
    const appLanguage = normalizeLanguage($language)
    let selectedLanguage = MAIN_LANGUAGES.includes(appLanguage) ? appLanguage : MAIN_LANGUAGES.includes(activeLanguage) ? activeLanguage : "en"

    $: otherLanguages = sortLanguages(onlineBibles.map((a) => a.languageCode))
        .filter((a) => a && !MAIN_LANGUAGES.includes(a))
        .map((value) => ({ value, label: getLanguageName(value, $language) }))
        .sort((a, b) => a.label.localeCompare(b.label))

    // ONLINE

    type OnlineBible = CustomBibleListContent & { languageCode: string }
    let onlineBibles: OnlineBible[] = []
    let isLoading = true
    let hasError = false

    loadOnlineBibles()
    async function loadOnlineBibles() {
        isLoading = true
        hasError = false

        try {
            const list = (await getApiBiblesList()).map((a) => {
                const bible = customBibleData(a)
                const name = bible.nameLocal || bible.name
                let description = bible.nameLocal && bible.nameLocal !== bible.name ? bible.name : bible.description
                if (description?.toLowerCase() === "common" || description === "Holy Bible" || name.includes(description)) description = ""
                return { ...bible, name, description, languageCode: normalizeLanguage(bible.language) }
            })

            // if it needs attribution, it's probably more in demand!
            const isWanted = (a: OnlineBible) => Number(!!(a.attributionRequired || a.attributionString))
            onlineBibles = sortByName(list).sort((a, b) => isWanted(b) - isWanted(a))
        } catch (err) {
            console.error("Could not load the list of Bibles:", err)
            hasError = true
        }

        isLoading = false
    }

    // SEARCH

    let searchValue = ""
    $: searchWords = searchValue.toLowerCase().split(" ").filter(Boolean)
    $: isSearching = searchValue.trim().length > 1

    // search in all languages
    function isShown(bible: { name: string; description?: string; abbreviation?: string }, code: string, _updater: any) {
        if (!isSearching) return code === selectedLanguage
        const text = [bible.name, bible.description, bible.abbreviation].join(" ").toLowerCase()
        return searchWords.every((word) => text.includes(word))
    }

    $: shownBuiltin = builtinBibles.filter((a) => isShown(a, a.language, [selectedLanguage, searchValue]))
    $: shownOnline = onlineBibles.filter((a) => isShown(a, a.languageCode, [selectedLanguage, searchValue]))

    // ADD

    function toggleBuiltin(id: string) {
        if (!$scriptures[id]) {
            addBuiltinBible(id)
            return
        }

        scriptures.update((a) => {
            delete a[id]
            return a
        })
    }

    $: addedOnline = Object.values($scriptures).map((a: any) => a.id)
    function toggleOnline(bible: OnlineBible) {
        scriptures.update((a) => {
            const id = bible.sourceKey
            const existingId = Object.entries(a).find(([_key, value]: any) => value.id === id)?.[0]

            if (existingId) delete a[existingId]
            else a[uid()] = { name: bible.name, api: true, id, language: bible.languageCode, metadata: { copyright: bible.copyright }, attributionRequired: bible.attributionRequired, attributionString: bible.attributionString } as any

            return a
        })
    }

    // FILE

    let localBibles: { path: string; name: string }[] = []
    $: if (page === "file") getLocalBibles()
    async function getLocalBibles() {
        localBibles = (await requestMain(Main.READ_BIBLES_FOLDER)) || []
        const existingBibles = Object.values($scriptures).map((a) => a.name.replace(/\.fsb$/i, ""))
        // remove already existing
        localBibles = localBibles.filter((a) => !existingBibles.includes(a.name))
    }
    function importBible(path: string) {
        sendMain(Main.IMPORT_FILES, { id: "BIBLE", paths: [path] })
    }
</script>

{#if page === "file"}
    <MaterialButton class="popup-back" icon="back" iconSize={1.3} title="actions.back" on:click={() => (page = "translations")} />

    {#if localBibles.length}
        <div class="existingBiblesList">
            {#each localBibles as localBible}
                <MaterialButton variant="outlined" icon="import" style="justify-content: left;" on:click={() => importBible(localBible.path)} white>
                    {localBible.name}
                </MaterialButton>
            {/each}
        </div>

        <HRule />
    {/if}

    <p style="font-size: 1.1em;"><T id="scripture.supported_formats" /></p>
    <ul style="list-style: inside;">
        <li>
            <span style="font-size: 0.9em;font-weight: bold;">XML</span>
            <span style="font-size: 0.8em;opacity: 0.8;margin-left: 10px;">Zefania/OSIS/Beblia/OpenSong</span>
        </li>
        <li>
            <span style="font-size: 0.9em;font-weight: bold;">JSON</span>
            <span style="font-size: 0.8em;opacity: 0.8;margin-left: 10px;">FreeShow</span>
        </li>
    </ul>

    <p style="margin: 20px 0;opacity: 0.9;">Find some available <Link url="https://freeshow.app/resources#scriptures">Bible versions</Link>.</p>

    <MaterialButton variant="outlined" icon="import" on:click={() => sendMain(Main.IMPORT, { channel: "BIBLE", format: { name: "Bible", extensions: ["xml", "xmm", "json", "fsb"] } })}>
        <T id="scripture.local" />
    </MaterialButton>
{:else}
    <div class="languages">
        {#each MAIN_LANGUAGES as code}
            <MaterialButton variant="outlined" isActive={!isSearching && selectedLanguage === code} on:click={() => (selectedLanguage = code)}>{getLanguageName(code)}</MaterialButton>
        {/each}
        <MaterialDropdown style="flex: 1;" label="scripture.other_languages" disabled={!otherLanguages.length} options={otherLanguages} value={MAIN_LANGUAGES.includes(selectedLanguage) ? "" : selectedLanguage} on:change={(e) => (selectedLanguage = e.detail)} />
    </div>

    <MaterialTextInput label="main.search" id="scriptureApiSearchInput" value={searchValue} on:input={(e) => (searchValue = e.detail)} autofocus />

    <div class="list">
        {#if shownBuiltin.length}
            <p class="title"><T id="scripture.without_internet" /></p>
            {#each shownBuiltin as bible (bible.id)}
                <MaterialCheckbox label={bible.name} checked={!!$scriptures[bible.id]} on:change={() => toggleBuiltin(bible.id)} />
            {/each}
        {/if}

        {#if isLoading || hasError || shownOnline.length || !shownBuiltin.length}
            <p class="title">
                <T id="scripture.with_internet" />
                <span class="source">API.Bible, YouVersion</span>
            </p>
        {/if}

        {#if isLoading}
            <Center padding={20}><Loader /></Center>
        {:else if hasError}
            <div class="message">
                <p><T id="scripture.list_error" /></p>
                <MaterialButton variant="outlined" icon="refresh" on:click={loadOnlineBibles}><T id="scripture.try_again" /></MaterialButton>
            </div>
        {:else}
            {#each shownOnline as bible (bible.sourceKey)}
                <MaterialCheckbox label={bible.name} title="{bible.source === 'youversion' ? '[YouVersion] ' : ''}{bible.name}" data={bible.description} checked={addedOnline.includes(bible.sourceKey)} on:change={() => toggleOnline(bible)} />
            {:else}
                <p class="message"><T id="empty.search" /></p>
            {/each}
        {/if}
    </div>

    <MaterialButton variant="outlined" icon="folder" style="margin-top: 10px;" on:click={() => (page = "file")} white>
        <T id="scripture.local" />
    </MaterialButton>
{/if}

<style>
    .languages {
        display: flex;
        align-items: stretch;
        gap: 5px;
        margin-bottom: 5px;
        min-width: 620px;
    }

    .list {
        display: flex;
        flex-direction: column;
        height: 45vh;
        margin-top: 10px;
        overflow: auto;

        background-color: var(--primary-darker);
        border-radius: var(--radius);
        padding-bottom: 10px;
    }

    .title {
        display: flex;
        flex-shrink: 0;
        justify-content: space-between;
        padding: 14px 20px 6px;
        font-size: 0.8em;
        opacity: 0.7;
    }
    .source {
        opacity: 0.7;
    }

    .message {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 10px;
        padding: 10px 20px;
        opacity: 0.8;
    }

    .existingBiblesList {
        display: flex;
        flex-direction: column;
        gap: 5px;
    }
</style>
