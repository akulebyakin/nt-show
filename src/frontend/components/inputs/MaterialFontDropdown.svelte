<script lang="ts">
    import { createEventDispatcher, onMount } from "svelte"
    import type { DropdownOptions } from "../../../types/Input"
    import { customFonts, special } from "../../stores"
    import type { CustomFont } from "../../../types/Show"
    import { getFontName, getFontStyleList, getSystemFontsList, mergeCustomFonts } from "../helpers/fonts"
    import { favoritesFirst, toggleFavorite } from "../helpers/favoriteFonts"
    import MaterialDropdown from "./MaterialDropdown.svelte"
    import InputRow from "../input/InputRow.svelte"
    export let label: string
    export let value: string
    export let fontStyleValue = ""
    export let enableFontStyles = false
    export let allowEmpty = false
    export let customLocalFonts: CustomFont[] = []

    let allFontsList: DropdownOptions = []
    let fontsStylesList: DropdownOptions = []

    onMount(async () => {
        const systemFontsList = await getSystemFontsList()
        allFontsList = mergeCustomFonts(systemFontsList, [...$customFonts, ...customLocalFonts])
    })

    // FAVORITES

    let open = false
    $: favorites = ($special.favoriteFonts || []) as string[]
    // keep the order while the list is open, so rows don't move under the cursor when starring
    let sortedFavorites: string[] = []
    $: if (!open) sortedFavorites = favorites
    $: options = favoritesFirst(allFontsList, sortedFavorites)

    function favoriteChange(e) {
        special.update((a) => ({ ...a, favoriteFonts: toggleFavorite(a.favoriteFonts || [], e.detail) }))
    }

    let defaultFontStyleValue = ""
    $: if (value && enableFontStyles) updateStyles()
    function updateStyles() {
        const { fontStyles, defaultValue } = getFontStyleList(value)
        fontsStylesList = fontStyles
        defaultFontStyleValue = defaultValue
    }

    const dispatch = createEventDispatcher()
    function change(e) {
        let value = e.detail
        fontStyleValue = ""
        dispatch("change", value)
    }
    function styleChange(e) {
        fontStyleValue = e.detail
        dispatch("fontStyle", fontStyleValue)
    }

    $: fontStylesVisible = enableFontStyles && value !== "CMGSans"

    $: quotedValue = getFontName(value)
</script>

<InputRow style={$$props.style || ""}>
    <MaterialDropdown {label} {options} value={quotedValue} style={fontStylesVisible ? "max-width: 85%;" : ""} on:change={change} {allowEmpty} {favorites} bind:open on:favorite={favoriteChange} />
    {#if fontStylesVisible}
        <MaterialDropdown label="settings.font_style" disabled={fontsStylesList.length < 2} options={fontsStylesList} value={fontStyleValue || defaultFontStyleValue} on:change={styleChange} onlyArrow />
    {/if}
</InputRow>
