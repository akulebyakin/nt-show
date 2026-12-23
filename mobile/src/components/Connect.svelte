<script lang="ts">
    import { version } from "../../package.json"
    import { onDestroy, onMount } from "svelte"
    import { discover, type FoundMac } from "../lib/native"
    import { connect, DEFAULT_PORT, errorText, host, sendPassword, status } from "../lib/remote"

    let macs: FoundMac[] = []
    let stop: (() => void) | null = null
    let manual = false
    let address = ""
    let password = ""

    const last = (() => {
        try {
            return JSON.parse(localStorage.getItem("lastHost") || "null") as { name: string; address: string; port: number } | null
        } catch {
            return null
        }
    })()

    onMount(async () => {
        stop = await discover((list) => (macs = list))
    })
    onDestroy(() => stop?.())

    // a Mac found nearby, else the one used last time
    $: shown = macs.length ? macs : last ? [{ id: "last", name: last.name, address: last.address, port: last.port }] : []

    function pick(mac: { name: string; address: string; port: number }) {
        connect(mac.address, mac.port, mac.name)
    }
    function submitManual() {
        const value = address.trim()
        if (!value) return
        const [addr, port] = value.replace(/^https?:\/\//, "").split(/:(?=\d+$)/)
        connect(addr, Number(port) || DEFAULT_PORT, addr)
    }
    $: connecting = $status === "connecting"
</script>

<div class="screen">
    <div aria-hidden="true" class="blobs"><span class="b1"></span><span class="b2"></span><span class="b3"></span></div>
    <main>
        <div aria-hidden="true" class="fan">
            <span class="card orange"></span>
            <span class="card teal"></span>
            <span class="card front">NT Show</span>
        </div>
        <h1 class="sr">NT Show</h1>

        <div class="bottom">
            {#if $status === "password"}
                <form class="row" on:submit|preventDefault={() => sendPassword(password)}>
                    <input type="password" placeholder="Пароль пульта" bind:value={password} autocomplete="off" />
                    <button class="go" type="submit">Войти</button>
                </form>
            {:else if manual}
                <form class="row" on:submit|preventDefault={submitManual}>
                    <input inputmode="url" placeholder="192.168.0.10" bind:value={address} autocomplete="off" autocapitalize="off" />
                    <button class="go" type="submit" disabled={connecting}>{connecting ? "…" : "Подключить"}</button>
                </form>
            {:else}
                {#each shown as mac (mac.id)}
                    <button class="row" on:click={() => pick(mac)} disabled={connecting}>
                        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ededee" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M1.5 20h21" /></svg>
                        <span class="name">{mac.name}</span>
                        <span class="go">{connecting && $host?.address === mac.address ? "…" : "Подключить"}</span>
                    </button>
                {:else}
                    <div class="row searching">
                        <span class="dot"></span>
                        <span class="name">Ищу Mac рядом</span>
                    </div>
                {/each}
            {/if}
            {#if $errorText}<p class="error">{$errorText}</p>{/if}
            <button class="link" on:click={() => (manual = !manual)}>{manual ? "Найти Mac рядом" : "Ввести адрес"}</button>
            <p class="version">Версия {version}</p>
        </div>
    </main>
</div>

<style>
    .screen {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    .blobs {
        position: absolute;
        inset: 0;
        overflow: hidden;
        filter: blur(70px);
        opacity: 0.55;
    }
    .blobs span {
        position: absolute;
        border-radius: 50%;
    }
    .b1 {
        left: -80px;
        top: 40px;
        width: 320px;
        height: 320px;
        background: #5b9bff;
        animation: b1 14s ease-in-out infinite;
    }
    .b2 {
        right: -100px;
        top: 300px;
        width: 300px;
        height: 300px;
        background: #f0a742;
        animation: b2 17s ease-in-out infinite;
    }
    .b3 {
        left: 20px;
        bottom: -60px;
        width: 300px;
        height: 280px;
        background: #4fb3bf;
        animation: b3 20s ease-in-out infinite;
    }
    @keyframes b1 {
        50% {
            transform: translate(90px, 120px) scale(1.25);
        }
    }
    @keyframes b2 {
        0%,
        100% {
            transform: scale(1.1);
        }
        50% {
            transform: translate(-110px, -80px) scale(0.9);
        }
    }
    @keyframes b3 {
        50% {
            transform: translate(60px, -140px);
        }
    }
    @media (prefers-reduced-motion: reduce) {
        .blobs span {
            animation: none;
        }
    }
    .version {
        margin: 0;
        font-size: 13px;
        text-align: center;
        color: var(--muted);
    }
    main {
        position: relative;
        flex: 1;
        display: flex;
        flex-direction: column;
        padding: calc(var(--sat) + 13px) 24px max(44px, calc(var(--sab) + 10px));
    }
    .fan {
        position: relative;
        width: 240px;
        height: 170px;
        margin: auto auto 0;
    }
    .card {
        position: absolute;
        left: 40px;
        top: 30px;
        width: 160px;
        height: 100px;
        border-radius: 14px;
    }
    .orange {
        background: #f0a742;
        transform: rotate(-10deg) translate(-26px, 8px);
    }
    .teal {
        background: #4fb3bf;
        transform: rotate(10deg) translate(26px, 8px);
    }
    .front {
        background: var(--slide-bg);
        box-shadow:
            0 0 0 1px rgba(255, 255, 255, 0.12),
            0 20px 40px rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        font-size: 26px;
        font-weight: 800;
        letter-spacing: -0.6px;
    }
    .sr {
        position: absolute;
        left: -9999px;
    }
    .bottom {
        margin-top: auto;
        display: flex;
        flex-direction: column;
        gap: 10px;
    }
    .row {
        display: flex;
        align-items: center;
        gap: 14px;
        width: 100%;
        min-height: 68px;
        padding: 12px 12px 12px 18px;
        border: none;
        border-radius: 20px;
        background: #161617;
        color: var(--text);
        text-align: left;
    }
    .name {
        flex: 1;
        min-width: 0;
        font-size: 17px;
        font-weight: 600;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .go {
        height: 44px;
        padding: 0 18px;
        border: none;
        border-radius: 14px;
        background: var(--accent);
        color: #fff;
        display: flex;
        align-items: center;
        font-size: 15px;
        font-weight: 700;
        flex-shrink: 0;
    }
    input {
        flex: 1;
        min-width: 0;
        border: none;
        outline: none;
        background: transparent;
        color: var(--text);
        font: inherit;
        font-size: 17px;
        font-weight: 600;
    }
    .searching .dot {
        width: 10px;
        height: 10px;
        margin: 0 7px;
        border-radius: 50%;
        background: var(--accent);
        animation: pulse 1.4s ease-in-out infinite;
    }
    @keyframes pulse {
        50% {
            opacity: 0.25;
            transform: scale(0.7);
        }
    }
    .searching .name {
        color: var(--muted);
        font-weight: 500;
    }
    .error {
        margin: 0;
        text-align: center;
        font-size: 14px;
        color: var(--live);
    }
    .link {
        margin-top: 8px;
        align-self: center;
        padding: 8px;
        border: none;
        background: none;
        font-size: 15px;
        font-weight: 500;
        color: var(--accent);
    }
</style>
