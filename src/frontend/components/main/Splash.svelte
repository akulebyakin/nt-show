<!-- NT Show: when nothing is open, a short hint takes the place of the slides (the version is in "About") -->

<script lang="ts">
    import { getActionKeys } from "../../utils/keybindings/listener"
    import { activePage, quickSearchActive, special } from "../../stores"
    import { simpleMode } from "../../utils/simpleMode"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import Link from "../inputs/Link.svelte"
    import Center from "../system/Center.svelte"
    import SimpleStart from "./SimpleStart.svelte"

    let links: string[] = []
    function extractLinksAndCleanText(text: string) {
        links = []

        // extract and remove links from <a> tags
        const textWithoutATags = text.replace(/<a\s[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>.*?<\/a>/gi, (_match, url) => {
            links.push(url)
            return ""
        })
        // extract and remove raw links from plain text
        const finalText = textWithoutATags.replace(/https?:\/\/[^\s<>"']+/gi, (url) => {
            links.push(url)
            return ""
        })

        return finalText.replaceAll("\n", "<br>").replace(/\s+/g, " ").trim()
    }

    $: isEdit = $activePage === "edit"

    $: quickSearchKeys = getActionKeys("quick_search", $special)
</script>

{#if $simpleMode}
    <SimpleStart />
{:else}
    <Center class="context #splash">
        <div class="hint">
            <div class="icon"><Icon id={isEdit ? "edit" : "slide"} size={2.2} white /></div>
            <h2><T id={isEdit ? "nt.splash_edit_title" : "nt.splash_title"} /></h2>
            <p class="sub"><T id={isEdit ? "nt.splash_edit_hint" : "nt.splash_hint"} /></p>

            <button class="search" on:click={() => quickSearchActive.set(true)}>
                <Icon id="search" size={0.9} white />
                <T id="nt.splash_search" />
                {#if quickSearchKeys}<span class="key">{quickSearchKeys}</span>{/if}
            </button>

            {#if $special.splashText}
                <p class="custom">
                    {@html extractLinksAndCleanText($special.splashText)}
                    <span class="links">
                        {#each links as link}
                            <Link url={link}>
                                {link.replace(/^(https?:\/\/)/, "")}
                                <Icon id="launch" white />
                            </Link>
                        {/each}
                    </span>
                </p>
            {/if}
        </div>
    </Center>
{/if}

<style>
    .hint {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        max-width: 380px;
        padding: 20px;
        text-align: center;
    }

    .icon {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 64px;
        height: 64px;
        margin-bottom: 6px;

        background-color: var(--primary-lighter);
        border-radius: 16px;
        opacity: 0.6;
    }

    h2 {
        font-size: 1.15em;
        font-weight: 600;
        color: var(--text);
        overflow: initial;
    }

    p {
        overflow: initial;
        white-space: normal;
    }
    .sub {
        font-size: 0.9em;
        line-height: 1.45;
        color: var(--text-muted, rgb(255 255 255 / 0.55));
    }

    .search {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 10px;
        height: 30px;
        padding: 0 12px;

        font-family: inherit;
        font-size: 0.85em;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 8px;
        cursor: pointer;
    }
    .search:hover {
        border-color: rgb(255 255 255 / 0.2);
    }
    .search .key {
        opacity: 0.45;
    }

    .custom {
        padding-top: 20px;
        font-size: 0.9em;
    }
    .links {
        display: flex;
        flex-direction: column;
        align-items: center;
    }
</style>
