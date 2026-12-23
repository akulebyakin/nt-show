<!-- NT Show: run macros (actions) without opening the bin, drag one onto a slide to run it with the slide -->

<script lang="ts">
    import { actions, activePopup, os, popupData, runningActions, timelineRecordingAction } from "../../../stores"
    import { formatCombo } from "../../../utils/keybindings/combos"
    import { translateText } from "../../../utils/language"
    import { getAccess } from "../../../utils/profile"
    import { getActionIcon, runAction } from "../../actions/actions"
    import { convertOldMidiToNewAction, receivedMidi } from "../../actions/midi"
    import { keysToID, sortByName } from "../../helpers/array"
    import Icon from "../../helpers/Icon.svelte"
    import PanelSection from "../../main/PanelSection.svelte"
    import SelectElem from "../../system/SelectElem.svelte"

    const profile = getAccess("actions")
    const readOnly = profile.global === "read"

    $: macros = sortByName(keysToID($actions), "name", true)
        .map(convertOldMidiToNewAction)
        .filter((a) => !a.tags?.some((tagId) => profile[tagId] === "none"))

    function newMacro() {
        popupData.set({})
        activePopup.set("action")
    }

    function run(e: MouseEvent, action: any) {
        // used to select multiple
        if (e.ctrlKey || e.metaKey) return
        // the space key should change slide, not run the macro again
        ;(e.currentTarget as HTMLElement | null)?.blur()

        if (action.shows?.length) {
            receivedMidi({ id: action.id, bypass: true })
            return
        }

        runAction(action, { source: "click" })
        timelineRecordingAction.set({ id: "run_action", data: { id: action.id } })
    }
</script>

{#if profile.global !== "none"}
    <PanelSection id="macros" title="nt.macros" collapsible>
        <button slot="actions" class="add" disabled={readOnly} data-title={translateText("new.action")} on:click={newMacro}>
            <Icon id="add" size={0.9} white />
        </button>

        {#if macros.length}
            <div class="list">
                {#each macros as action (action.id)}
                    {@const isReadOnly = readOnly || action.tags?.some((tagId) => profile[tagId] === "read")}

                    <div class="context #action{isReadOnly ? '_readonly' : ''}">
                        <SelectElem id="action" data={action} draggable>
                            <button class="macro" class:running={$runningActions.includes(action.id)} data-title="{action.name}<br>{translateText('nt.macro_hint')}{action.keypressActivate ? `<br><b>${formatCombo(action.keypressActivate, $os.platform === 'darwin')}</b>` : ''}" on:click={(e) => run(e, action)}>
                                {#if action.customIcon}
                                    <img src={action.customIcon} alt="" draggable="false" />
                                {:else}
                                    <Icon id={action.shows?.length ? "slide" : getActionIcon(action.id)} size={0.9} white />
                                {/if}
                                <span class="name">{action.name || translateText("main.unnamed")}</span>
                                {#if typeof action.keypressActivate === "string" && action.keypressActivate && action.keypressActivate.length <= 3}
                                    <span class="key">{action.keypressActivate}</span>
                                {/if}
                            </button>
                        </SelectElem>
                    </div>
                {/each}
            </div>
        {:else}
            <button class="empty" disabled={readOnly} on:click={newMacro}>{translateText("nt.no_macros")}</button>
        {/if}
    </PanelSection>
{/if}

<style>
    button {
        font-family: inherit;
        color: inherit;
        cursor: pointer;
    }
    button:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .add {
        display: flex;
        padding: 2px;
        background: none;
        border: none;
        border-radius: 4px;
    }
    .add:not(:disabled):hover {
        background-color: var(--hover);
    }

    .list {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
        gap: 6px;
        max-height: 190px;
        /* room for the outline of a selected macro */
        margin: -2px;
        padding: 2px;
        overflow-y: auto;
    }
    .list > div {
        min-width: 0;
    }

    .macro {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        min-height: 34px;
        padding: 0 10px;

        font-size: 13px;
        text-align: start;
        background-color: var(--control);
        border: 1px solid transparent;
        border-radius: 6px;
    }
    .macro:hover {
        background-color: var(--focus);
    }
    .macro.running {
        border-color: var(--secondary);
    }
    .macro img {
        width: 1rem;
        height: 1rem;
        object-fit: contain;
    }

    .name {
        flex: 1;
        min-width: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .key {
        font-weight: 600;
        text-transform: uppercase;
        color: var(--text-muted);
    }

    .empty {
        padding: 10px;
        font-size: 12px;
        color: var(--text-muted);
        background: none;
        border: 1px dashed var(--border);
        border-radius: 6px;
    }
    .empty:not(:disabled):hover {
        background-color: var(--hover);
    }
</style>
