<!-- NT Show: connecting AI agents (Claude and other MCP clients) to the church's NT Cloud -->

<script lang="ts">
    import { special } from "../../../stores"
    import { newToast } from "../../../utils/common"
    import { createInvite, DEFAULT_CLOUD_URL } from "../../../utils/ntCloud/client"
    import T from "../../helpers/T.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import CloudCard from "./CloudCard.svelte"

    $: isOwner = $special.ntCloud?.role === "owner"
    $: address = ($special.ntCloud?.url || DEFAULT_CLOUD_URL).replace(/\/+$/, "") + "/mcp"

    let code = ""
    let copied = false
    let showHelp = false

    function copyAddress() {
        navigator.clipboard
            ?.writeText(address)
            .then(() => {
                copied = true
                setTimeout(() => (copied = false), 2000)
            })
            .catch(() => null)
    }

    // a short code for one connection: the agent gets its own token, the code is not needed after that
    async function newCode() {
        try {
            code = (await createInvite("editor", { days: 1, uses: 1 })).code
            navigator.clipboard?.writeText(code).catch(() => null)
        } catch (err) {
            newToast((err as Error).message)
        }
    }
</script>

<CloudCard title="nt_cloud.agents_title">
    <div class="help" slot="action">
        <MaterialButton icon="help" title="nt_cloud.agents_help" isActive={showHelp} white={!showHelp} on:click={() => (showHelp = !showHelp)} />
    </div>

    <div class="content">
        {#if showHelp}
            <div class="info">
                <p><T id="nt_cloud.agents_info" /></p>
                <p><T id="nt_cloud.agents_steps" /></p>
                <p><T id="nt_cloud.agents_viewer" /></p>
            </div>
        {/if}

        <p class="label"><T id="nt_cloud.agents_address" /></p>
        <p class="address">{address}</p>
        <InputRow>
            <MaterialButton variant="outlined" icon={copied ? "check" : "copy"} style="flex: 1;" on:click={copyAddress}><T id={copied ? "nt_cloud.agents_copied" : "nt_cloud.agents_copy"} /></MaterialButton>
        </InputRow>

        {#if isOwner}
            <InputRow>
                <MaterialButton variant="outlined" icon="add" style="flex: 1;" on:click={newCode}><T id="nt_cloud.agents_code" /></MaterialButton>
            </InputRow>
            {#if code}
                <p class="code"><T id="nt_cloud.agents_code_created" />: <b>{code}</b></p>
            {/if}
        {:else}
            <p class="info"><T id="nt_cloud.agents_ask_owner" /></p>
        {/if}
    </div>
</CloudCard>

<style>
    .content {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 14px 16px;
    }
    .help {
        position: absolute;
        top: 0;
        bottom: 0;
        inset-inline-end: 6px;
        display: flex;
        align-items: center;
    }
    .info {
        display: flex;
        flex-direction: column;
        gap: 8px;
        line-height: 1.5;
        white-space: normal;
        color: var(--text-muted);
    }
    .info p {
        white-space: normal;
    }
    .label {
        font-size: 12px;
        color: var(--text-muted);
    }
    .address {
        padding: 8px 10px;
        font-family: monospace;
        user-select: text;
        word-break: break-all;
        white-space: normal;
        background-color: var(--primary-darkest);
        border-radius: var(--radius);
    }
    .code {
        padding: 4px 4px 0;
        white-space: normal;
    }
    .code b {
        font-family: monospace;
        font-size: 1.2em;
        letter-spacing: 1px;
        user-select: text;
    }
</style>
