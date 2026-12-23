<script lang="ts">
    import { createEventDispatcher } from "svelte"

    export let tab: "remote" | "service" | "files"
    const dispatch = createEventDispatcher<{ add: void }>()
</script>

<nav aria-label="Разделы">
    <div class="pill">
        <button class:active={tab === "remote"} on:click={() => (tab = "remote")}>Пульт</button>
        <button class:active={tab === "service"} on:click={() => (tab = "service")}>Служение</button>
        <button class:active={tab === "files"} on:click={() => (tab = "files")}>Файлы</button>
    </div>
    <button class="add" aria-label="Добавить" on:click={() => dispatch("add")}>
        <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14" /></svg>
    </button>
</nav>

<style>
    nav {
        position: absolute;
        left: 16px;
        right: 16px;
        bottom: max(28px, calc(var(--sab) - 6px));
        display: flex;
        justify-content: space-between;
        align-items: center;
        z-index: 5;
    }
    .pill {
        display: flex;
        padding: 5px;
        border-radius: 30px;
        background: var(--surface);
        box-shadow:
            0 10px 30px rgba(0, 0, 0, 0.6),
            0 0 0 1px #2a2a2d;
    }
    .pill button {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 50px;
        padding: 0 clamp(10px, 3.6vw, 24px);
        border-radius: 25px;
        border: none;
        font-size: 15px;
        font-weight: 500;
        color: var(--text);
        background: transparent;
        transition:
            background 0.18s,
            color 0.18s;
    }
    .pill button.active {
        font-weight: 700;
        color: var(--bg);
        background: #f2f2f3;
    }
    .add {
        width: 60px;
        height: 60px;
        border-radius: 50%;
        border: none;
        background: var(--accent);
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
    }
    /* split screen: the bar takes less of a short window */
    @media (max-height: 560px) {
        nav {
            bottom: max(8px, calc(var(--sab) - 6px));
        }
        nav .pill button {
            height: 38px;
        }
        nav .add {
            width: 48px;
            height: 48px;
        }
    }
</style>
