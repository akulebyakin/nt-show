<!-- NT Show: who else has this song open right now -->

<script lang="ts">
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"
    import { ntCloudStatus } from "../../utils/ntCloud/client"

    export let showId: string

    $: others = $ntCloudStatus.users.filter((a) => a.activeShow === showId)
    $: user = others.find((a) => a.activePage === "edit") || others[0]
    $: names = others.map((a) => a.name).filter((name, i, list) => list.indexOf(name) === i)

    $: action = user?.activePage === "edit" && names.length === 1 ? (typeof user.activeSlide === "number" ? `${translateText("nt.edits_slide", $dictionary)} ${user.activeSlide + 1}` : translateText("nt.edits_song", $dictionary)) : translateText("nt.has_song_open", $dictionary)
</script>

{#if user}
    <div class="notice">
        <span class="avatar" style={user.color ? `background-color: ${user.color};` : ""}>{(user.name || "?")[0].toUpperCase()}</span>
        <p><b>{names.join(", ")}</b> {action} · {translateText("nt.edits_are_live", $dictionary)}</p>
    </div>
{/if}

<style>
    .notice {
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 2px 10px 2px 3px;

        font-size: 12px;
        color: #ffd166;
        background-color: #2a2410;
        border-radius: var(--radius);
    }

    .avatar {
        flex-shrink: 0;
        width: 20px;
        height: 20px;
        display: flex;
        align-items: center;
        justify-content: center;

        font-size: 11px;
        font-weight: 600;
        color: white;
        background-color: #a8581c;
        border-radius: 50%;
    }

    p {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    b {
        font-weight: 600;
    }
</style>
