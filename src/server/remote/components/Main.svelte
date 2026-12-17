<script lang="ts">
    import { onMount } from "svelte"
    import Button from "../../common/components/Button.svelte"
    import Icon from "../../common/components/Icon.svelte"
    import Textarea from "../../common/components/Textarea.svelte"
    import TextInput from "../../common/components/TextInput.svelte"
    import Center from "../../common/components/Center.svelte"
    import Loading from "../../common/components/Loading.svelte"
    import { translate } from "../util/helpers"
    import { send } from "../util/socket"
    import { createShow, dictionary } from "../util/stores"

    // Phone mode component (always loaded - small footprint)
    import PhoneMode from "./phone/PhoneMode.svelte"

    // Tablet mode component (lazy-loaded for performance)
    let TabletMode: any = null

    // keyboard shortcuts
    function keydown(e: KeyboardEvent) {
        // don't trigger shortcuts when typing in an input or textarea
        if ((e.target as HTMLElement)?.closest("textarea, input, select")) return

        if (e.key === " " || e.key.startsWith("Arrow") || e.key.startsWith("Page")) e.preventDefault()

        // WIP keyboard shortcuts same as main app
        if ([" ", "ArrowRight", "PageDown"].includes(e.key)) send("API:next_slide")
        else if (["ArrowLeft", "PageUp"].includes(e.key)) send("API:previous_slide")
        else if (e.key === "Escape") send("API:clear_all")
    }

    let newShowName = ""
    let newShowText = ""
    let previousCreateShow = false
    $: {
        // Set initial name when dialog opens with a string value
        if ($createShow && typeof $createShow === "string" && !previousCreateShow) {
            newShowName = $createShow
        }
        previousCreateShow = !!$createShow
    }
    function newShow() {
        if (!newShowText) {
            newShowFinish()
            return
        }

        send("API:create_show", { text: newShowText, name: newShowName })
        // WIP open show
        newShowFinish()
    }
    const updateName = (e: any) => (newShowName = e.target?.value)

    function newShowFinish() {
        newShowName = ""
        newShowText = ""
        createShow.set(false)
    }

    let isTablet = false
    let tabletLoading = false

    onMount(() => {
        const media = window.matchMedia("(min-width: 1000px)")
        isTablet = media.matches
        const listener = (e: MediaQueryListEvent) => {
            isTablet = e.matches
            if (e.matches && !TabletMode) loadTabletMode()
        }
        media.addEventListener("change", listener)

        // Load tablet components if needed
        if (isTablet) loadTabletMode()

        return () => media.removeEventListener("change", listener)
    })

    async function loadTabletMode() {
        if (TabletMode || tabletLoading) return
        tabletLoading = true
        const module = await import("./tablet/TabletMode.svelte")
        TabletMode = module.default
        tabletLoading = false
    }
</script>

<svelte:window on:keydown={keydown} />

{#if isTablet}
    <section class="tabletMode">
        {#if TabletMode}
            <svelte:component this={TabletMode} />
        {:else}
            <Center><Loading /></Center>
        {/if}
    </section>
{:else}
    <PhoneMode />
{/if}

{#if $createShow}
    <div class="fullscreen">
        <div style="display: flex;height: 50px;">
            <Button on:click={() => createShow.set(false)} variant="outlined" style="margin-right: 8px;">
                <Icon id="back" size={2} />
            </Button>
            <TextInput placeholder={translate("main.unnamed", $dictionary)} value={newShowName} on:change={updateName} />
        </div>

        <Textarea style="width: 100%;height: calc(100% - 90px - 6px);" bind:value={newShowText} />

        <div style="display: flex;height: 40px;">
            <Button on:click={newShow} variant="contained" style="width: 100%;" center>
                <Icon id="add" right />
                <p style="font-size: 0.8em;">{translate("new.show", $dictionary)}</p>
            </Button>
        </div>
    </div>
{/if}

<style>
    .tabletMode {
        display: flex;
        height: 100%;
        justify-content: space-between;
    }

    .fullscreen {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;

        background-color: var(--primary);
        z-index: 99;
        display: flex;
        flex-direction: column;
        padding: 16px;
        gap: 16px;
    }
</style>
