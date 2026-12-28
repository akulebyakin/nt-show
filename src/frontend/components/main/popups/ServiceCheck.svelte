<!-- NT Show: is everything ready for the service that is open: songs, screens, multitrack, lights, Stage Mode -->

<script lang="ts">
    import { onDestroy } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import type { ProjectShowRef } from "../../../../types/Projects"
    import { requestMain } from "../../../IPC/main"
    import { activePopup, activeProject, categories, contentProviderData, outputDisplay, outputs, projects, providerConnections, shows, showsCache, special } from "../../../stores"
    import { getServiceId, getSlideLines } from "../../../utils/churchPlanningCue"
    import { churchPlanningLiveStatus } from "../../../utils/churchPlanningLive"
    import { translateText } from "../../../utils/language"
    import { findSongProblems, type SongProblem } from "../../../utils/serviceCheckData"
    import { getParts } from "../../../utils/songPlan"
    import { getItemName, getItemNumbers, getMidiCuesSettings, manualMode, midiCuesLog, midiCuesStatus } from "../../actions/midiCues"
    import Icon from "../../helpers/Icon.svelte"
    import { loadShows } from "../../helpers/setShow"
    import { selectProjectShow } from "../../helpers/showActions"
    import { _show } from "../../helpers/shows"
    import { manualLight } from "../../light/lightAuto"
    import { getLightSettings } from "../../light/lightData"

    type State = "ok" | "problem" | "off"
    type Row = { title: string; state: State; text: string }

    const t = (key: string, value = "") => translateText(`nt.check_${key}`, null, [value])

    // SONGS

    $: projectId = $activeProject || ""
    $: items = $projects[projectId]?.shows || []
    $: isService = getServiceId(projectId) !== null
    $: midi = getMidiCuesSettings($special)

    let isLoaded = false
    $: load(items)
    async function load(list: ProjectShowRef[]) {
        await loadShows(list.filter((a) => (a.type || "show") === "show").map((a) => a.id))
        isLoaded = true
    }

    type Song = { index: number; number: number; name: string; slides: number; problems: SongProblem[] }
    $: songs = isLoaded ? getSongs(items, midi.enabled, midi.count, $showsCache, $shows, $categories) : []
    function getSongs(list: ProjectShowRef[], useNumbers: boolean, count: typeof midi.count, ..._updaters: any[]): Song[] {
        const numbers = getItemNumbers(projectId, count)
        return getItemNumbers(projectId, "songs").map(({ item, index }) => ({ index, number: numbers.findIndex((a) => a.index === index) + 1, name: getItemName(item), ...checkSong(list[index], useNumbers) }))
    }

    function checkSong(item: ProjectShowRef, useNumbers: boolean): { slides: number; problems: SongProblem[] } {
        const show = $showsCache[item.id]
        if (item.type === "show_placeholder" || !show) return { slides: 0, problems: [{ key: "no_song" }] }

        const layoutId = item.layout && show.layouts?.[item.layout] ? item.layout : show.settings?.activeLayout
        const ref: any[] = _show(item.id).layouts([layoutId]).ref()[0] || []
        const words = ref.map((a) => getSlideLines(show.slides[a.id]?.items))
        const problems = findSongProblems(getParts(ref, show.slides), words, item.plan, { disabled: ref.filter((a) => a.data?.disabled).length, useNumbers })
        return { slides: ref.length, problems }
    }

    // MUSIC, LIGHTS, SCREENS

    $: screens = Object.values($outputs).filter((a) => a.enabled && !a.stageOutput)
    $: screenRow = { title: t("screens"), state: screens.length ? "ok" : "problem", text: screens.length ? `${screens.map((a) => a.name).join(", ")} · ${t($outputDisplay ? "screens_on" : "screens_ready")}` : t("screens_none") } as Row

    $: midiRow = getMidiRow(midi, $midiCuesStatus.connected, $midiCuesLog, $manualMode)
    function getMidiRow({ enabled, count }: typeof midi, connected: string[], log: typeof $midiCuesLog, isManual: boolean): Row {
        const title = translateText("popup.midi_cues")
        if (!enabled) return { title, state: "off", text: t("off") }
        if (!connected.length) return { title, state: "problem", text: t("midi_none") }
        if (isManual) return { title, state: "problem", text: t("midi_manual") }
        if (isService && count !== "songs") return { title, state: "problem", text: t("midi_count") }
        if (log[0]?.failed) return { title, state: "problem", text: `${t("midi_last")} ${log[0].result}` }
        return { title, state: "ok", text: `${connected.join(", ")} · ${log[0] ? `${t("midi_last")} ${log[0].result}` : t("midi_silent")}` }
    }

    let lightAnswer: "" | "ok" | "closed" | "none" = ""
    let isDestroyed = false
    onDestroy(() => (isDestroyed = true))
    $: light = getLightSettings($special.lightkey)
    $: checkLight(light.host, light.port)
    async function checkLight(host: string, port: number) {
        lightAnswer = ""
        if (!host) return
        const answer = (await requestMain(Main.LIGHTKEY_CHECK, { host, port })) || "none"
        if (!isDestroyed && light.host === host && light.port === port) lightAnswer = answer
    }
    $: lightRow = getLightRow(light, lightAnswer, $manualLight)
    function getLightRow({ host, moments }: typeof light, answer: string, isManual: boolean): Row {
        const title = translateText("popup.lightkey")
        if (!host) return { title, state: "off", text: t("off") }
        if (!answer) return { title, state: "off", text: t("light_wait") }
        if (answer !== "ok") return { title, state: "problem", text: translateText(`nt.light_check_${answer}`) }
        if (isManual) return { title, state: "problem", text: t("light_manual") }
        return { title, state: "ok", text: t(Object.keys(moments).length ? "light_auto" : "light_ready") }
    }

    $: stageRow = getStageRow(!!$providerConnections.churchplanning, $contentProviderData.churchplanning?.live !== false, $churchPlanningLiveStatus)
    function getStageRow(isConnected: boolean, isOn: boolean, status: typeof $churchPlanningLiveStatus): Row {
        const title = t("stage_mode")
        if (!isConnected) return { title, state: "problem", text: t("stage_signed_out") }
        if (!isOn) return { title, state: "off", text: t("off") }
        if (status === "off") return { title, state: "ok", text: t("stage_ready") }
        return { title, state: status === "live" ? "ok" : "problem", text: translateText(`nt.church_planning_live_${status}`) }
    }

    $: rows = [screenRow, midiRow, lightRow, ...(isService ? [stageRow] : [])]
    $: problemCount = songs.filter((a) => a.problems.length).length + rows.filter((a) => a.state === "problem").length

    const icons = { ok: "check", problem: "warning", off: "remove" }

    function open(index: number) {
        selectProjectShow(index)
        activePopup.set(null)
    }
</script>

<div class="content">
    {#if isLoaded}
        <p class="result" class:problem={problemCount} role="status">
            <Icon id={problemCount ? "warning" : "check"} size={1.2} white />
            {problemCount ? t("problems", problemCount.toString()) : t("ready")}
        </p>
    {/if}

    <section>
        {#each rows as { title, state, text } (title)}
            <div class="row {state}">
                <Icon id={icons[state]} size={0.9} white />
                <b>{title}</b>
                <span class="text">{text}</span>
            </div>
        {/each}
    </section>

    <section>
        <h3>{t("songs")}</h3>
        {#each songs as { index, number, name, slides, problems } (index)}
            <button class="row song" class:ok={!problems.length} class:problem={problems.length} data-title={t("open")} on:click={() => open(index)}>
                <Icon id={problems.length ? "warning" : "check"} size={0.9} white />
                <b>{number || "–"}. {name}</b>
                <span class="text">
                    {#each problems as { key, value }}
                        <span>{t(value ? `song_${key}_in` : `song_${key}`, value)}</span>
                    {:else}
                        <span>{t("slides", slides.toString())}</span>
                    {/each}
                </span>
            </button>
        {:else}
            {#if isLoaded}<p class="hint">{t("no_songs")}</p>{/if}
        {/each}
    </section>

    {#if midi.enabled && songs.length}
        <p class="hint">{t("player")}</p>
    {/if}
</div>

<style>
    .content {
        display: flex;
        flex-direction: column;
        gap: 18px;
        width: min(680px, 80vw);
        font-size: 13px;
    }
    section {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    h3 {
        margin-bottom: 4px;
        font-size: 13px;
        color: var(--text-muted);
    }

    .result {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 17px;
        font-weight: 600;
    }

    .row {
        display: grid;
        grid-template-columns: 16px 210px 1fr;
        align-items: start;
        gap: 10px;
        padding: 9px 10px;
        font-family: inherit;
        font-size: 13px;
        text-align: start;
        color: var(--text);
        background-color: var(--control);
        border: none;
        border-inline-start: 3px solid transparent;
        border-radius: var(--radius);
    }
    .row.problem {
        border-inline-start-color: var(--text);
    }
    .row.off {
        opacity: 0.7;
    }
    .song {
        cursor: pointer;
    }
    .song:hover {
        background-color: var(--focus);
    }
    b {
        font-weight: 600;
        overflow-wrap: anywhere;
    }
    .text {
        display: flex;
        flex-direction: column;
        gap: 2px;
        white-space: normal;
    }
    .ok .text,
    .off .text,
    .hint {
        color: var(--text-muted);
    }
    .hint {
        white-space: normal;
    }
</style>
