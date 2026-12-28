<!-- NT Show: settings of the MIDI cues that come from a multitrack player -->

<script lang="ts">
    import { activeProject, dictionary, projects, special } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { assignNote } from "../../actions/midiCueData"
    import { getItemName, getItemNumbers, getMidiCuesSettings, midiCuesLog, midiCuesStatus, updateMidiCues } from "../../actions/midiCues"
    import T from "../../helpers/T.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialNumberInput from "../../inputs/MaterialNumberInput.svelte"

    let showHelp = false

    $: settings = getMidiCuesSettings($special)

    // DEVICE

    const ANY = "any"
    $: deviceNames = [...new Set([...$midiCuesStatus.devices, ...(settings.input ? [settings.input] : [])])]
    $: inputOptions = [{ value: ANY, label: translateText("midi_cues.any_input", $dictionary) }, ...deviceNames.map((name) => ({ value: name, label: name }))]
    $: channelOptions = [{ value: "0", label: translateText("midi_cues.any_channel", $dictionary) }, ...Array.from({ length: 16 }, (_, i) => ({ value: `${i + 1}`, label: `${i + 1}` }))]

    $: isConnected = $midiCuesStatus.connected.length > 0

    // PLAYLIST

    const countOptions = ["songs", "items", "all"].map((value) => ({ value, label: translateText(`midi_cues.count_${value}`) }))
    $: items = getItemNumbers($activeProject || "", settings.count, $projects)

    function setNote(type: "item" | "slide", note: number) {
        updateMidiCues(assignNote(settings, type, note))
    }
</script>

<div class="content">
    <div class="status">
        <span class="dot" class:isConnected />
        <p>
            {#if isConnected}
                <T id="midi_cues.connected" />: {$midiCuesStatus.connected.join(", ")}
            {:else}
                <T id={settings.input && $midiCuesStatus.devices.length ? "midi_cues.not_connected" : "midi_cues.no_devices"} />
            {/if}
        </p>
        <MaterialButton icon="help" title="titlebar.help" isActive={showHelp} white={!showHelp} on:click={() => (showHelp = !showHelp)} />
    </div>

    {#if showHelp}
        <div class="help">
            <p><T id="midi_cues.help_1" /></p>
            <p><T id="midi_cues.help_2" /></p>
            <p><T id="midi_cues.help_3" /></p>
        </div>
    {/if}

    <div>
        <InputRow>
            <MaterialDropdown label="midi_cues.input" options={inputOptions} value={settings.input || ANY} on:change={(e) => updateMidiCues({ input: e.detail === ANY ? "" : e.detail })} />
            <MaterialDropdown label="midi_cues.channel_label" options={channelOptions} value={settings.channel.toString()} on:change={(e) => updateMidiCues({ channel: Number(e.detail) })} />
        </InputRow>
        <InputRow>
            <MaterialNumberInput label="midi_cues.item_note" value={settings.itemNote} max={127} on:change={(e) => setNote("item", e.detail)} />
            <MaterialNumberInput label="midi_cues.slide_note" value={settings.slideNote} max={127} on:change={(e) => setNote("slide", e.detail)} />
        </InputRow>
        <MaterialDropdown label="midi_cues.count" options={countOptions} value={settings.count} on:change={(e) => updateMidiCues({ count: e.detail })} />
    </div>

    <div class="columns">
        <section>
            <h3><T id="midi_cues.numbers" /></h3>
            <div class="list">
                {#each items as { item, index }, i (index)}
                    <p class="item"><b>{i + 1}</b><span>{getItemName(item)}</span></p>
                {:else}
                    <p class="empty"><T id="midi_cues.no_playlist" /></p>
                {/each}
            </div>
        </section>

        <section>
            <h3><T id="midi_cues.received" /></h3>
            <div class="list">
                {#each $midiCuesLog as cue (cue.id)}
                    <div class="cue">
                        <div class="message">
                            <p><T id="midi_cues.note" /> {cue.note}, <T id="midi_cues.number" /> {cue.value} <span class="muted">(<T id="midi_cues.channel" /> {cue.channel})</span></p>
                            {#if cue.result}<p class="result" class:failed={cue.failed}>{cue.result}</p>{/if}
                        </div>
                        <button class:isActive={cue.note === settings.itemNote} on:click={() => setNote("item", cue.note)}><T id="midi_cues.item" /></button>
                        <button class:isActive={cue.note === settings.slideNote} on:click={() => setNote("slide", cue.note)}><T id="midi_cues.slide" /></button>
                    </div>
                {:else}
                    <p class="empty"><T id="midi_cues.nothing_received" /></p>
                {/each}
            </div>
        </section>
    </div>
</div>

<style>
    .content {
        display: flex;
        flex-direction: column;
        gap: 14px;
        width: min(820px, 80vw);
    }

    p {
        white-space: normal;
    }

    .status {
        display: flex;
        align-items: center;
        gap: 10px;
    }
    .status p {
        flex: 1;
    }
    .dot {
        flex-shrink: 0;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background-color: var(--text-muted);
    }
    .dot.isConnected {
        background-color: #5fd38a;
    }

    .help {
        display: flex;
        flex-direction: column;
        gap: 8px;
        line-height: 1.5;
        color: var(--text-muted);
    }

    .columns {
        display: grid;
        grid-template-columns: 2fr 3fr;
        gap: 14px;
    }
    section {
        display: flex;
        flex-direction: column;
        min-width: 0;
        background-color: var(--primary-darker);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        overflow: hidden;
    }
    h3 {
        padding: 10px 12px;
        font-size: 0.9em;
        font-weight: 600;
        color: var(--text);
        border-bottom: 1px solid var(--border);
    }
    .list {
        height: 260px;
        overflow-y: auto;
        font-size: 0.9em;
    }

    .item {
        display: flex;
        gap: 10px;
        padding: 6px 12px;
    }
    .item b {
        min-width: 1.6em;
        text-align: end;
        color: var(--secondary);
    }

    .cue {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px 12px;
        border-bottom: 1px solid var(--border);
    }
    .result {
        color: #5fd38a;
    }
    .result.failed {
        color: #ffb340;
    }
    .muted,
    .empty {
        color: var(--text-muted);
    }
    .empty {
        padding: 10px 12px;
    }

    .message {
        flex: 1;
        min-width: 0;
    }
    button {
        flex-shrink: 0;
        padding: 4px 10px;
        font-family: inherit;
        font-size: 0.9em;
        color: var(--text);
        background-color: var(--control);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        cursor: pointer;
    }
    button:hover {
        background-color: var(--control-hover);
    }
    button.isActive {
        border-color: var(--secondary);
    }
</style>
