<!-- NT Show: connect to Lightkey once and choose the scenes -->

<script lang="ts">
    import { onDestroy } from "svelte"
    import { uid } from "uid"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain } from "../../../IPC/main"
    import { special } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Icon from "../../helpers/Icon.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialNumberInput from "../../inputs/MaterialNumberInput.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import LightMoments from "../../light/LightMoments.svelte"
    import { createSceneMacro, removeScene, runScene, updateLightSettings } from "../../light/light"
    import { DEFAULT_PORT, getLightSettings, parseAddress, readScenes } from "../../light/lightData"

    $: settings = getLightSettings($special.lightkey)

    // CONNECTION

    let status = ""
    let isBusy = false
    let found: { name: string; host: string; port: number }[] = []

    // an answer for an address that was changed in the meantime is not shown
    let requestId = 0
    onDestroy(() => requestId++)

    async function check() {
        const id = ++requestId
        const { host, port } = getLightSettings($special.lightkey)
        found = []
        status = ""
        isBusy = !!host
        if (!host) return

        const result = await requestMain(Main.LIGHTKEY_CHECK, { host, port })
        if (id !== requestId) return
        isBusy = false
        status = `nt.light_check_${result || "none"}`
    }

    async function search() {
        const id = ++requestId
        found = []
        status = "nt.light_searching"
        isBusy = true

        const result = (await requestMain(Main.LIGHTKEY_FIND)) || []
        if (id !== requestId) return
        isBusy = false
        status = result.length ? "" : "nt.light_not_found"

        if (result.length === 1) connect(result[0])
        else found = result
    }

    function connect({ host, port }: { host: string; port: number }) {
        updateLightSettings({ host, port })
        check()
    }

    function setConnection(data: { host?: string; port?: number }) {
        updateLightSettings(data)
        check()
    }

    // SCENES

    let page = ""
    let text = ""
    $: newScenes = readScenes(text, page)

    function add() {
        if (!newScenes.length) return
        updateLightSettings({ scenes: [...settings.scenes, ...newScenes.map((a) => ({ ...a, id: uid() }))] })
        text = ""
    }

    function rename(id: string, name: string) {
        if (!name.trim()) return
        updateLightSettings({ scenes: settings.scenes.map((a) => (a.id === id ? { ...a, name: name.trim() } : a)) })
    }

    function move(index: number) {
        const scenes = [...settings.scenes]
        scenes.splice(index - 1, 0, ...scenes.splice(index, 1))
        updateLightSettings({ scenes })
    }
</script>

<div class="content">
    <section>
        <div class="title">
            <p>{translateText("nt.light_connection")}</p>
            <span class="help" data-title={translateText("nt.light_connection_tip")}><Icon id="help" size={0.9} white /></span>
        </div>

        <InputRow>
            <MaterialTextInput label="nt.light_host" placeholder="192.168.0.10" value={settings.host} on:change={(e) => setConnection({ host: e.detail.trim() })} />
            <MaterialNumberInput label="settings.port" value={settings.port} min={1} max={65535} defaultValue={DEFAULT_PORT} on:change={(e) => setConnection({ port: e.detail })} />
        </InputRow>

        <div class="buttons">
            <MaterialButton variant="outlined" icon="search" disabled={isBusy} on:click={search}>{translateText("nt.light_find")}</MaterialButton>
            <MaterialButton variant="outlined" icon="check" disabled={isBusy || !settings.host} on:click={check}>{translateText("nt.light_check")}</MaterialButton>
        </div>

        {#if status}
            <p class="status" class:ok={status === "nt.light_check_ok"} class:error={status === "nt.light_check_none"} role="status">{translateText(status)}</p>
        {/if}

        {#each found as computer}
            <button class="found" on:click={() => connect(computer)}>
                <span>{computer.name}</span>
                <span class="muted">{computer.host}:{computer.port}</span>
            </button>
        {/each}
    </section>

    <section>
        <div class="title">
            <p>{translateText("nt.light_scenes")}</p>
            <span class="help" data-title={translateText("nt.light_scenes_tip")}><Icon id="help" size={0.9} white /></span>
        </div>

        {#if settings.scenes.length}
            <div class="scenes">
                {#each settings.scenes as scene, i (scene.id)}
                    <div class="scene">
                        <button class="icon" disabled={!settings.host} data-title={translateText("nt.light_try")} on:click={() => runScene(scene.id)}><Icon id="play" size={0.9} white /></button>
                        <input class="name" value={scene.name} aria-label={translateText("inputs.name")} on:change={(e) => rename(scene.id, e.currentTarget.value)} />
                        <span class="address" title={scene.address}>{parseAddress(scene.address)?.on.address || scene.address}</span>
                        <button class="icon" disabled={i === 0} data-title={translateText("nt.light_move_up")} on:click={() => move(i)}><Icon id="up" size={0.9} white /></button>
                        <button class="icon" data-title={translateText("nt.mode_macro")} on:click={() => createSceneMacro(scene)}><Icon id="actions" size={0.9} white /></button>
                        <button class="icon" data-title={translateText("actions.delete")} on:click={() => removeScene(scene.id)}><Icon id="delete" size={0.9} white /></button>
                    </div>
                {/each}
            </div>
        {/if}

        <textarea rows="3" bind:value={text} aria-label={translateText("nt.light_add_scenes")} placeholder={translateText("nt.light_scenes_placeholder")} />
        <InputRow>
            <MaterialTextInput label="nt.light_page" placeholder={translateText("nt.light_any_page")} value={page} on:input={(e) => (page = e.detail)} />
            <MaterialButton variant="contained" icon="add" disabled={!newScenes.length} on:click={add}>{translateText("nt.light_add")}{newScenes.length > 1 ? ` (${newScenes.length})` : ""}</MaterialButton>
        </InputRow>
    </section>

    {#if settings.scenes.length}
        <section>
            <div class="title">
                <p>{translateText("nt.light_moments")}</p>
                <span class="help" data-title={translateText("nt.light_moments_tip")}><Icon id="help" size={0.9} white /></span>
            </div>
            <LightMoments />
        </section>
    {/if}

    <section>
        <MaterialToggleSwitch label="nt.light_one" checked={settings.oneAtATime} defaultValue={true} on:change={(e) => updateLightSettings({ oneAtATime: e.detail })} />
        <MaterialToggleSwitch label="nt.light_own_fade" checked={settings.fade !== null} defaultValue={false} on:change={(e) => updateLightSettings({ fade: e.detail ? 2 : null })} />
        {#if settings.fade !== null}
            <MaterialNumberInput label="nt.light_fade" value={settings.fade} max={60} step={0.5} defaultValue={2} on:change={(e) => updateLightSettings({ fade: e.detail })} />
        {/if}
    </section>
</div>

<style>
    .content {
        display: flex;
        flex-direction: column;
        gap: 22px;
        width: min(640px, 80vw);
    }
    section {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .title {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 600;
    }
    .help {
        display: flex;
        opacity: 0.6;
        cursor: help;
    }

    .buttons {
        display: flex;
        gap: 8px;
    }
    .buttons :global(button) {
        flex: 1;
    }

    .status {
        font-size: 13px;
        white-space: normal;
        color: var(--text-muted);
    }
    .status.ok {
        color: #32d74b;
    }
    .status.error {
        color: #ff6961;
    }

    button,
    input,
    textarea {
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

    .found {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        padding: 9px 10px;
        background-color: var(--control);
        border: none;
        border-radius: var(--radius);
    }
    .found:hover {
        background-color: var(--focus);
    }
    .muted {
        color: var(--text-muted);
    }

    .scenes {
        display: flex;
        flex-direction: column;
        gap: 4px;
        max-height: 240px;
        overflow-y: auto;
    }
    .scene {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
        min-height: 34px;
        padding: 0 6px;
        background-color: var(--control);
        border-radius: var(--radius);
    }
    .scene .name {
        flex: 1;
        min-width: 0;
        padding: 5px 6px;
        background: none;
        border: 1px solid transparent;
        border-radius: 4px;
    }
    .scene .name:hover {
        border-color: var(--border);
    }
    .scene .name:focus {
        outline: none;
        border-color: var(--secondary);
    }
    .address {
        flex: 1;
        min-width: 0;
        font-size: 11px;
        color: var(--text-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .icon {
        display: flex;
        padding: 5px;
        background: none;
        border: none;
        border-radius: 4px;
    }
    .icon:not(:disabled):hover {
        background-color: var(--focus);
    }

    textarea {
        padding: 8px 10px;
        resize: vertical;
        background-color: var(--control);
        border: 1px solid var(--border);
        border-radius: var(--radius);
    }
    textarea:focus {
        outline: none;
        border-color: var(--secondary);
    }
</style>
