<!-- What the remote shows: whole blocks and single buttons can be switched off. -->
<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { fade, fly } from "svelte/transition"
    import { haptic } from "../lib/native"
    import { BLOCKS, BUTTONS, DEFAULTS, remoteSettings, threeSlides, type BlockId, type ButtonId } from "../lib/settings"
    import { version } from "../../package.json"

    const dispatch = createEventDispatcher<{ close: void }>()

    function toggleBlock(id: BlockId) {
        haptic()
        remoteSettings.update((s) => ({ ...s, blocks: { ...s.blocks, [id]: !s.blocks[id] } }))
    }
    function toggleButton(id: ButtonId) {
        haptic()
        remoteSettings.update((s) => ({ ...s, buttons: { ...s.buttons, [id]: !s.buttons[id] } }))
    }
    function reset() {
        haptic()
        remoteSettings.set({ blocks: { ...DEFAULTS.blocks }, buttons: { ...DEFAULTS.buttons } })
    }
    function openThreeSlides() {
        haptic()
        $threeSlides = true
        dispatch("close")
    }
</script>

<div class="dim" transition:fade={{ duration: 180 }} on:click={() => dispatch("close")} aria-hidden="true"></div>
<section aria-label="Настройка пульта" transition:fly={{ y: 700, duration: 260, opacity: 1 }}>
    <div class="head">
        <h2>Настройка пульта</h2>
        <button class="close" aria-label="Закрыть" on:click={() => dispatch("close")}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ededee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
    </div>
    <div class="scroll">
        {#if !$threeSlides}
            <button class="three" on:click={openThreeSlides}>
                <span class="picture" aria-hidden="true"><i></i><i class="now"></i><i></i></span>
                <span class="words">
                    <b>Только три слайда</b>
                    <span>Весь экран занимают прошлый, текущий и следующий слайд. Нажмите на слайд, чтобы перейти к нему.</span>
                </span>
            </button>
        {/if}

        <h3>Показывать</h3>
        <ul>
            {#each BLOCKS as { id, name } (id)}
                <li>
                    <button class="row" role="switch" aria-checked={$remoteSettings.blocks[id]} on:click={() => toggleBlock(id)}><span>{name}</span><i class="switch"></i></button>
                </li>
            {/each}
        </ul>
        <h3>Кнопки</h3>
        <ul>
            {#each BUTTONS as { id, name } (id)}
                <li>
                    <button class="row" role="switch" aria-checked={$remoteSettings.buttons[id]} on:click={() => toggleButton(id)}><span>{name}</span><i class="switch"></i></button>
                </li>
            {/each}
        </ul>
        <button class="reset" on:click={reset}>Вернуть как было</button>
        <p class="version">NT Show {version}</p>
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
        gap: 10px;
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
    .three {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 14px;
        border: none;
        border-radius: 18px;
        background: var(--field);
        color: var(--text);
        text-align: left;
    }
    .picture {
        flex-shrink: 0;
        width: 64px;
        display: flex;
        gap: 3px;
    }
    .picture i {
        flex: 1;
        height: 44px;
        border-radius: 4px;
        background: #4a4a50;
    }
    .picture .now {
        background: var(--live);
    }
    .words {
        display: flex;
        flex-direction: column;
        gap: 3px;
        font-size: 13px;
        line-height: 1.35;
        color: var(--muted);
    }
    .words b {
        font-size: 17px;
        color: var(--text);
    }
    h3 {
        margin: 20px 0 6px;
        font-size: 14px;
        font-weight: 600;
        color: var(--muted);
    }
    ul {
        list-style: none;
        margin: 0;
        padding: 0;
    }
    li + li {
        border-top: 1px solid var(--line);
    }
    .row {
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
    .switch {
        position: relative;
        flex-shrink: 0;
        width: 50px;
        height: 30px;
        border-radius: 15px;
        background: #3a3a3e;
        transition: background 0.18s;
    }
    .switch::after {
        content: "";
        position: absolute;
        top: 3px;
        left: 3px;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        background: #fff;
        transition: transform 0.18s;
    }
    [aria-checked="true"] .switch {
        background: var(--accent);
    }
    [aria-checked="true"] .switch::after {
        transform: translateX(20px);
    }
    .reset {
        min-height: 48px;
        margin-top: 12px;
        padding: 0;
        border: none;
        background: none;
        color: var(--accent);
        font-size: 16px;
        font-weight: 600;
    }
    .version {
        margin: 12px 0 0;
        font-size: 13px;
        color: var(--muted);
    }
    @media (max-height: 560px) {
        section {
            top: calc(var(--sat) + 8px);
        }
    }
</style>
