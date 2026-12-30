<script lang="ts">
    import { onDestroy } from "svelte"
    import { actions, dictionary, groups, os, recordingShortcut, special } from "../../../stores"
    import { getAllActions, getAllBindings, saveBindings } from "../../../utils/keybindings/actions"
    import { assignKeys, getBindings, getConflicts, removeKeys, resetKeys, type ShortcutAction } from "../../../utils/keybindings/bindings"
    import { eventToCombo, formatCombo, isReserved } from "../../../utils/keybindings/combos"
    import { translateText } from "../../../utils/language"
    import { formatSearch } from "../../../utils/search"
    import Icon from "../../helpers/Icon.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"

    $: isMac = $os.platform === "darwin"
    $: allActions = getAllActions($actions, $os.platform || "")
    $: custom = getAllBindings($special.keybindings, $actions)

    const getName = (action: ShortcutAction, _updater: any = null) => action.name || translateText(action.label, $dictionary).trim()

    let searchValue = ""
    $: search = formatSearch(searchValue)
    // also find by the keys: "ctrl+s"
    $: keySearch = searchValue.toLowerCase().replace(/\s/g, "")
    $: found = allActions.filter((action) => !keySearch || formatSearch(getName(action, $dictionary)).includes(search || keySearch) || getBindings(action, custom).some((combo) => formatCombo(combo, isMac).toLowerCase().replace(/\s/g, "").includes(keySearch)))
    $: categories = [...new Set(found.map((a) => a.category))].map((id) => ({ id, list: found.filter((a) => a.category === id) }))

    /// RECORD ///

    let recordingId = ""
    let replacing = ""
    // keys that are used by something else, waiting for an answer
    let pending = ""
    let conflicts: ShortcutAction[] = []
    let message: { id: string; text: string } | null = null

    function record(action: ShortcutAction, replace = "") {
        stop()
        message = null
        recordingId = action.id
        replacing = replace
        recordingShortcut.set(true)
    }

    function stop() {
        recordingId = ""
        replacing = ""
        pending = ""
        conflicts = []
        recordingShortcut.set(false)
    }
    onDestroy(stop)

    function keydown(e: KeyboardEvent) {
        if (!recordingId) return

        // confirm or cancel with the buttons
        if (pending && ["Enter", " ", "Tab"].includes(e.key)) return

        e.preventDefault()
        e.stopImmediatePropagation()

        if (e.key === "Escape") return stop()
        if (e.repeat) return

        const combo = eventToCombo(e)
        if (!combo) return

        if (isReserved(combo)) {
            message = { id: recordingId, text: translateText("nt.keys_reserved", null, [formatCombo(combo, isMac)]) }
            return
        }
        message = null

        conflicts = getConflicts(recordingId, combo, allActions, custom)
        pending = combo
        if (!conflicts.length) assign()
    }

    function assign() {
        const id = recordingId
        const combo = pending
        saveBindings(assignKeys(id, combo, allActions, custom, replacing))
        stop()

        // groups can be started with a letter when they are in the open song
        const group = Object.values($groups).find((a) => typeof a.shortcut === "string" && a.shortcut.toUpperCase() === combo)
        if (group) message = { id, text: `${translateText("nt.keys_group", null, [combo])} ${group.default ? translateText("groups." + group.name) : group.name}` }
    }

    // stop when clicking anywhere else
    function mousedown(e: MouseEvent) {
        if (recordingId && !(e.target as HTMLElement)?.closest(".recording")) stop()
    }

    function remove(action: ShortcutAction, combo: string) {
        message = null
        saveBindings(removeKeys(action.id, combo, allActions, custom))
    }

    function reset(action: ShortcutAction) {
        message = null
        saveBindings(resetKeys(action.id, allActions, custom))
    }
</script>

<svelte:window on:keydown|capture={keydown} on:mousedown={mousedown} on:blur={stop} />

<MaterialTextInput label="nt.keys_find" value={searchValue} on:input={(e) => (searchValue = e.detail)} />

{#each categories as category (category.id)}
    <h4>{translateText(category.id, $dictionary)}</h4>

    <div class="list">
        {#each category.list as action (action.id)}
            {@const isRecording = recordingId === action.id}
            <div class="row" class:recording={isRecording} data-action={action.id}>
                <div class="line">
                    <p>{getName(action, $dictionary)}</p>

                    <div class="keys">
                        {#each getBindings(action, custom) as combo (combo)}
                            {#if !isRecording || replacing !== combo}
                                <span class="combo">
                                    <button class="key" data-title={translateText("nt.keys_change", $dictionary)} on:click={() => record(action, combo)}>{formatCombo(combo, isMac)}</button>
                                    <button class="remove" aria-label={translateText("nt.keys_remove", $dictionary)} data-title={translateText("nt.keys_remove", $dictionary)} on:click={() => remove(action, combo)}>
                                        <Icon id="close" size={0.7} white />
                                    </button>
                                </span>
                            {/if}
                        {/each}

                        {#if isRecording}
                            <span class="combo waiting">{pending ? formatCombo(pending, isMac) : translateText("nt.keys_press", $dictionary)}</span>
                        {/if}
                    </div>

                    <div class="buttons">
                        <MaterialButton icon="reset" title="nt.keys_reset" style={custom[action.id] && !action.single ? "" : "visibility: hidden;"} small white on:click={() => reset(action)} />
                        <MaterialButton icon="add" title="nt.keys_add" small white on:click={() => record(action)} />
                    </div>
                </div>

                {#if isRecording && conflicts.length}
                    <div class="message">
                        <p>{translateText("nt.keys_used", $dictionary, [formatCombo(pending, isMac)])} <b>{conflicts.map((a) => getName(a, $dictionary)).join(", ")}</b></p>
                        <MaterialButton variant="contained" small on:click={assign}>{translateText("nt.keys_move", $dictionary)}</MaterialButton>
                        <MaterialButton variant="outlined" small on:click={stop}>{translateText("popup.cancel", $dictionary)}</MaterialButton>
                    </div>
                {:else if message?.id === action.id}
                    <div class="message"><p>{message.text}</p></div>
                {/if}
            </div>
        {/each}
    </div>
{:else}
    <p class="empty">{translateText("nt.keys_none", $dictionary)}</p>
{/each}

<style>
    h4 {
        margin: 22px 0 8px;

        font-size: 0.85em;
        font-weight: 600;
        color: var(--text);
        opacity: 0.7;
    }

    .list {
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: var(--radius);
        overflow: hidden;
    }

    .row:not(:last-child) {
        border-bottom: 1px solid var(--primary-lighter);
    }
    .row.recording {
        background-color: var(--focus);
    }

    .line {
        display: flex;
        align-items: center;
        gap: 10px;

        min-height: 42px;
        padding: 4px 6px 4px 14px;
    }
    .line p {
        flex: 1;
        min-width: 120px;
        white-space: normal;
    }

    .keys {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 6px;
    }

    .combo {
        display: flex;
        align-items: center;

        background-color: var(--primary-lighter);
        border-radius: var(--radius);

        font-size: 0.85em;
        white-space: nowrap;
    }
    .combo.waiting {
        padding: 4px 10px;
        background-color: transparent;
        outline: 1px dashed var(--secondary);
        color: var(--secondary);
    }

    .combo button {
        background: none;
        border: none;
        color: inherit;
        font: inherit;
        cursor: pointer;
    }
    .key {
        padding: 4px 2px 4px 10px;
    }
    .remove {
        display: flex;
        align-items: center;
        align-self: stretch;
        padding: 0 7px 0 4px;
        opacity: 0.45;
    }
    .combo button:hover {
        opacity: 1;
        color: var(--secondary);
    }

    .buttons {
        display: flex;
        flex-shrink: 0;
    }

    .message {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 8px;

        padding: 0 10px 8px 14px;
        font-size: 0.9em;
    }
    .message p {
        white-space: normal;
        opacity: 0.85;
    }

    .empty {
        padding: 30px;
        text-align: center;
        opacity: 0.6;
    }
</style>
