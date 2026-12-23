<!-- Macros and what the stage screens show, switched from the phone. -->
<script lang="ts">
    import { createEventDispatcher, onMount } from "svelte"
    import { fade, fly } from "svelte/transition"
    import { haptic } from "../lib/native"
    import { loadScreens, macros, runMacro, screenModes, screens, setScreenMode } from "../lib/remote"

    const dispatch = createEventDispatcher<{ close: void }>()

    $: stages = ($screens || []).filter((s) => s.stage)

    // a macro on a slide can switch the screen while this is open
    let tooOld = false
    onMount(() => {
        loadScreens()
        const interval = setInterval(loadScreens, 3000)
        const timeout = setTimeout(() => (tooOld = true), 4000)
        return () => {
            clearInterval(interval)
            clearTimeout(timeout)
        }
    })

    let started = ""
    function run(id: string) {
        haptic()
        started = id
        runMacro(id)
        setTimeout(() => started === id && (started = ""), 900)
    }
    function choose(screenId: string, modeId: string) {
        haptic()
        setScreenMode(screenId, modeId)
    }
</script>

<div class="dim" transition:fade={{ duration: 180 }} on:click={() => dispatch("close")} aria-hidden="true"></div>
<section aria-label="Макросы и экраны" transition:fly={{ y: 700, duration: 260, opacity: 1 }}>
    <div class="head">
        <h2>Макросы и экраны</h2>
        <button class="close" aria-label="Закрыть" on:click={() => dispatch("close")}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ededee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
    </div>
    <div class="scroll">
        <h3>Макросы</h3>
        {#if $macros?.length}
            <div class="macros">
                {#each $macros as macro (macro.id)}
                    <button class="macro" class:started={started === macro.id} on:click={() => run(macro.id)}>{macro.name || "Без названия"}</button>
                {/each}
            </div>
        {:else if $macros}
            <p>Макросов пока нет. Их создают в NT Show на компьютере.</p>
        {/if}

        {#each stages as screen (screen.id)}
            <h3>Экран «{screen.name || "Сцена"}»</h3>
            <div role="radiogroup" aria-label="Экран «{screen.name}»">
                {#each $screenModes as mode (mode.id)}
                    <button class="mode" role="radio" aria-checked={mode.id === screen.mode} on:click={() => choose(screen.id, mode.id)}>
                        <span>{mode.name}</span><i></i>
                    </button>
                {/each}
            </div>
        {:else}
            {#if $screens}
                <h3>Экран сцены</h3>
                <p>Экрана сцены нет. Добавьте его в NT Show на компьютере: кнопка «Экраны» сверху.</p>
            {:else if tooOld}
                <h3>Экран сцены</h3>
                <p>Обновите NT Show на компьютере, чтобы переключать экраны отсюда.</p>
            {/if}
        {/each}
    </div>
</section>

<style>
    .dim {
        position: absolute;
        inset: 0;
        z-index: 10;
        background: rgba(0, 0, 0, 0.5);
    }
    section {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        top: calc(var(--sat) + 73px);
        z-index: 11;
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 16px 16px 0;
        border-radius: 28px 28px 0 0;
        background: var(--sheet);
        box-shadow: 0 0 0 1px #2a2a2d;
    }
    .head {
        display: flex;
        justify-content: space-between;
        align-items: center;
    }
    h2 {
        margin: 0;
        font-size: 24px;
        font-weight: 800;
        letter-spacing: -0.5px;
    }
    .close {
        width: 44px;
        height: 44px;
        display: flex;
        align-items: center;
        justify-content: center;
        border: none;
        border-radius: 50%;
        background: var(--field);
    }
    .scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding-bottom: calc(var(--sab) + 24px);
    }
    h3 {
        margin: 14px 0 8px;
        font-size: 14px;
        font-weight: 600;
        color: var(--muted);
    }
    p {
        margin: 0;
        font-size: 15px;
        line-height: 1.4;
        color: var(--muted);
    }
    .macros {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
        gap: 8px;
    }
    .macro {
        min-height: 60px;
        padding: 8px 12px;
        border: none;
        border-radius: 14px;
        background: var(--field);
        color: var(--text);
        font-size: 15px;
        font-weight: 600;
        line-height: 1.25;
        overflow-wrap: anywhere;
        transition: background 0.2s;
    }
    .macro.started {
        background: var(--accent);
        color: var(--bg);
    }
    .mode {
        width: 100%;
        min-height: 50px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 0;
        border: none;
        background: none;
        color: var(--text);
        font-size: 16px;
        font-weight: 500;
        text-align: left;
    }
    .mode + .mode {
        border-top: 1px solid var(--line);
    }
    .mode i {
        flex-shrink: 0;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        box-shadow: inset 0 0 0 2px #4a4a50;
    }
    .mode[aria-checked="true"] i {
        box-shadow: inset 0 0 0 7px var(--accent);
    }
    @media (max-height: 560px) {
        section {
            top: calc(var(--sat) + 8px);
        }
    }
</style>
