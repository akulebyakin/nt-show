<!-- NT Show: choose a function for a macro or a slide: groups on the left, their functions on the right -->

<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { matchesSearch } from "../../audio/musicControl"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialTextInput from "../inputs/MaterialTextInput.svelte"
    import { getActionGroupId, groupActions, searchActions, type PickerItem } from "./actionGroups"

    export let available: { id: string; name: string; icon: string }[] = []
    /** the function that is being replaced */
    export let current = ""
    /** functions that are already in the macro */
    export let used: string[] = []

    const dispatch = createEventDispatcher<{ choose: { id: string; name: string; presetValue?: any } }>()

    $: groups = groupActions(available, (key) => translateText(key))

    let openedId = current ? getActionGroupId(current) : ""
    $: opened = groups.find((a) => a.id === openedId) || groups[0]

    let search = ""
    $: isSearching = search.trim().length > 0
    $: found = isSearching ? searchActions(groups, (text) => matchesSearch(text, search.trim())) : []
    $: items = (isSearching ? found : opened?.id === "popular" ? opened.items.map(withGroup) : opened?.items || []) as (PickerItem & { group?: string })[]

    // "Current and next text" alone does not say that it is about the stage
    function withGroup(item: PickerItem) {
        const groupId = getActionGroupId(item.key)
        return { ...item, group: groups.find((a) => a.id === groupId)?.name }
    }

    function choose({ id, name, presetValue }: PickerItem) {
        dispatch("choose", { id, name, presetValue })
    }

    function open(id: string) {
        search = ""
        openedId = id
    }

    function keydown(e: KeyboardEvent) {
        if (e.key !== "Enter" || !isSearching || !items[0]) return
        // a focused function is chosen by its own click
        if ((e.target as HTMLElement | null)?.closest?.(".functions")) return
        e.preventDefault()
        choose(items[0])
    }
</script>

<svelte:window on:keydown={keydown} />

<MaterialTextInput label="main.search" value={search} on:input={(e) => (search = e.detail || "")} autofocus />

<div class="picker">
    <div class="groups" role="tablist" aria-orientation="vertical">
        {#each groups as group (group.id)}
            {@const isOpen = !isSearching && group.id === opened?.id}
            <button role="tab" aria-selected={isOpen} class:isOpen on:click={() => open(group.id)}>
                <Icon id={group.icon} size={0.9} white />
                <span class="name">{group.name}</span>
            </button>
        {/each}
    </div>

    {#key isSearching ? "" : opened?.id}
        <div class="functions">
            {#each items as item, i (item.key)}
                <button class="function" class:isFirst={isSearching && i === 0} class:isUsed={!item.presetValue && (used.includes(item.id) || current === item.id)} on:click={() => choose(item)}>
                    <Icon id={item.icon} size={0.9} white />
                    <span class="name">{item.name}</span>
                    {#if item.group}<span class="group">{item.group}</span>{/if}
                </button>
            {:else}
                <p class="empty"><T id="empty.search" /></p>
            {/each}
        </div>
    {/key}
</div>

<style>
    .picker {
        display: flex;
        gap: 10px;
        height: min(460px, 55vh);
        margin-top: 10px;
    }

    .groups,
    .functions {
        display: flex;
        flex-direction: column;
        gap: 1px;
        overflow-y: auto;
    }
    .groups {
        flex: 0 0 230px;
    }
    .functions {
        flex: 1;
        min-width: 0;
        padding: 6px;
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: var(--radius, 3px);
    }

    button {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 12px;
        width: 100%;
        min-height: 32px;
        padding: 0 12px;

        font-family: inherit;
        font-size: 0.95em;
        text-align: start;
        color: var(--text);
        background: none;
        border: 1px solid transparent;
        border-radius: var(--radius, 3px);
        cursor: pointer;
    }
    button:hover {
        background-color: var(--hover);
    }
    button:focus-visible {
        outline: 2px solid var(--secondary);
        outline-offset: -2px;
    }

    .isOpen {
        background-color: var(--focus);
    }
    .isFirst {
        background-color: var(--primary-lighter);
    }
    .isUsed {
        border-color: var(--secondary);
    }

    .name {
        flex: 1;
        min-width: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .group {
        flex-shrink: 0;
        font-size: 0.85em;
        color: var(--text-muted);
    }

    .empty {
        padding: 30px 10px;
        text-align: center;
        color: var(--text-muted);
    }
</style>
