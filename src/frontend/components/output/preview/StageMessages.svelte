<!-- NT Show: write to the singers or the preacher without disturbing the others -->

<script lang="ts">
    import { activePage, connections, outLocked, outputs, special, stageMessage } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { getAccess } from "../../../utils/profile"
    import Icon from "../../helpers/Icon.svelte"
    import PanelSection from "../../main/PanelSection.svelte"
    import MessageInputs from "../../stage/message/MessageInputs.svelte"
    import { DEFAULT_SECONDS, getMessageName, type MessageOptions } from "../../stage/message/screenMessage"
    import { addReadyMessage, createMessageMacro, getReadyMessages, hideStageMessage, removeReadyMessage, showStageMessage } from "../../stage/message/stageMessages"

    const profile = getAccess("stage")

    let message: MessageOptions = { text: "", countdown: 0, seconds: DEFAULT_SECONDS, main: false }
    $: isEmpty = !message.text?.trim() && !message.countdown

    $: ready = getReadyMessages($special.stageMessages)
    $: hasStage = Object.values($outputs).some((a) => a.enabled && a.stageOutput) || !!Object.keys($connections.STAGE || {}).length

    function send() {
        if (isEmpty) return
        showStageMessage(message)
        // the main screen has to be chosen every time, so nothing private gets there by accident
        message = { ...message, text: "", countdown: 0, main: false }
    }

    function save() {
        if (isEmpty) return
        addReadyMessage({ ...message, main: false })
    }

    function keydown(e: KeyboardEvent) {
        if (e.key !== "Enter" || e.isComposing) return
        e.preventDefault()
        send()
    }
</script>

{#if profile.global !== "none"}
    <PanelSection id="stage_message" title="nt.stage_message" collapsible>
        {#if $stageMessage}
            <div class="item shown">
                <span class="name">{getMessageName($stageMessage)}</span>
                <button class="toggle" on:click={hideStageMessage}>{translateText("nt.hide")}</button>
            </div>
        {/if}

        <div class="write">
            <input type="text" maxlength="200" placeholder={translateText("nt.message_placeholder")} bind:value={message.text} on:keydown={keydown} />
            <button class="icon" disabled={isEmpty} data-title={translateText("nt.message_save")} on:click={save}><Icon id="star" size={0.9} white /></button>
            <button class="send" disabled={isEmpty} on:click={send}>{translateText("nt.show_message")}</button>
        </div>

        <MessageInputs value={message} mainDisabled={$outLocked} on:change={(e) => (message = { ...message, [e.detail.key]: e.detail.value })} />

        {#if !hasStage}
            <button class="hint" on:click={() => activePage.set("outputs")}>{translateText("nt.no_stage_screen_tip")}</button>
        {/if}

        {#if ready.length}
            <div class="list">
                {#each ready as item, index}
                    <div class="item">
                        <button class="name" data-title={translateText("nt.show_message")} on:click={() => showStageMessage(item)}>{getMessageName(item)}</button>
                        <button class="icon extra" data-title={translateText("nt.mode_macro")} on:click={() => createMessageMacro(item)}><Icon id="actions" size={0.9} white /></button>
                        <button class="icon extra" data-title={translateText("actions.delete")} on:click={() => removeReadyMessage(index)}><Icon id="delete" size={0.9} white /></button>
                    </div>
                {/each}
            </div>
        {/if}
    </PanelSection>
{/if}

<style>
    button,
    input {
        font-family: inherit;
        font-size: 13px;
        color: inherit;
    }
    button {
        cursor: pointer;
    }
    button:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .write {
        display: flex;
        gap: 4px;
    }
    input {
        flex: 1;
        min-width: 0;
        min-height: 34px;
        padding: 0 10px;
        background-color: var(--control);
        border: 1px solid var(--border);
        border-radius: 6px;
    }
    input:focus {
        outline: none;
        border-color: var(--secondary);
    }
    .send {
        padding: 0 10px;
        background-color: var(--secondary);
        color: var(--secondary-text);
        border: none;
        border-radius: 6px;
        font-weight: 600;
    }

    .list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-height: 190px;
        overflow-y: auto;
    }
    .item {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
        min-height: 34px;
        padding: 0 6px 0 10px;

        font-size: 13px;
        border-radius: 6px;
        background-color: var(--control);
    }
    .item.shown {
        background-color: var(--selected);
    }
    .name {
        flex: 1;
        min-width: 0;
        padding: 6px 0;

        background: none;
        border: none;
        text-align: start;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .icon {
        display: flex;
        align-items: center;
        padding: 5px;
        background: none;
        border: none;
        border-radius: 4px;
    }
    .toggle {
        padding: 5px 6px;
        background: none;
        border: none;
        border-radius: 4px;
        color: #8fb4ff;
    }
    .icon:not(:disabled):hover,
    .toggle:hover {
        background-color: var(--focus);
    }
    .extra {
        opacity: 0.45;
    }
    .item:hover .extra {
        opacity: 1;
    }

    .hint {
        padding: 0;
        background: none;
        border: none;
        text-align: start;
        font-size: 12px;
        color: var(--text-muted);
    }
    .hint:hover {
        color: var(--text);
    }
</style>
