<!-- Copied from src/server/remote/components/show/Textbox.svelte (the Mac's web remote) so slides look the same. -->
<script lang="ts">
    import autosize, { getAutoSizeOptions, type AutosizeTypes } from "../render/autosize"
    import { formatTextLines } from "../render/text"
    import { getStyles } from "../render/style"

    // the song's font is usually not on the phone: fall back to a sans font, not the default serif
    function withFallbackFont(style: string) {
        return style.replace(/font-family:\s*([^;]+)/gi, (_, f) => `font-family: ${f.trim()}, Onest, -apple-system, sans-serif`)
    }
    import { mediaCache, requestThumbnail } from "../lib/remote"
    import type { Item } from "../lib/types"

    export let item: Item

    $: if (item?.type === "media" && item.src) requestThumbnail(item.src)

    $: lineGap = item?.specialStyle?.lineGap
    $: lineRadius = item?.specialStyle?.lineRadius || 0
    $: lineBg = item?.specialStyle?.lineBg
    $: lineStyleBox = lineGap ? `gap: ${lineGap}px;` : ""
    $: lineStyle = (lineRadius ? `border-radius: ${lineRadius}px;` : "") + (lineBg ? `background: ${lineBg};` : "")

    let fontSize = 0
    let itemElem: HTMLElement | null = null

    let previousItem = "{}"
    $: newItem = JSON.stringify(item)
    $: if (itemElem && newItem !== previousItem) calculateAutosize()

    function calculateAutosize() {
        previousItem = newItem
        let type = (item?.textFit || "shrinkToFit") as AutosizeTypes
        const isTextboxItem = (item.type || "text") === "text"
        if (isTextboxItem && (item.textFit || "none") === "none") {
            fontSize = 0
            return
        }

        const textArray = Array.isArray(item?.lines?.[0]?.text) ? item.lines![0].text : []
        const itemText = textArray.filter((a) => !a.customType?.includes("disableTemplate")) || []
        const itemFontSize = getStyles(itemText[0]?.style, true)?.["font-size"]
        const { defaultFontSize, maxFontSize } = getAutoSizeOptions(type, itemFontSize, isTextboxItem)

        let elem: HTMLElement | null = itemElem
        let textQuery = ""
        if (isTextboxItem) {
            elem = elem!.querySelector(".align")
            textQuery = ".lines .break span"
        } else type = "growToFit"
        if (!elem) return

        // measure after the browser has laid the text out
        requestAnimationFrame(() => {
            fontSize = autosize(elem as HTMLElement, { type, textQuery, defaultFontSize, maxFontSize })
        })
    }
</script>

<div class="item" style={item.style} bind:this={itemElem}>
    {#if item.lines}
        <div class="align" style={item.align}>
            <div class="lines" style={lineStyleBox}>
                {#each formatTextLines(item.lines) as line}
                    <div class="break" style="{lineStyle}{line.align || ''}">
                        {#each line.text || [] as text}
                            {@const textStyle = withFallbackFont(text.style?.replace(/font-size:\s*0(?:px)?;?/gi, "") || "")}
                            <span style="{textStyle};{fontSize ? `font-size: ${fontSize}px;` : ''}">{@html text.value?.replaceAll("\n", "<br>") || "<br>"}</span>
                        {/each}
                    </div>
                {/each}
            </div>
        </div>
    {:else if item.type === "media" && item.src}
        <img src={$mediaCache[item.src] || ""} style="width:100%;height:100%;object-fit:{item.fit || 'contain'};" alt="" />
    {:else if item.type === "icon" && item.customSvg}
        <div class="customSvg">{@html item.customSvg}</div>
    {/if}
</div>

<style>
    /* defaults from the Mac remote (Zoomed.svelte) */
    .item {
        position: absolute;
        overflow: hidden;
        color: white;
        font-size: 100px;
        font-family: sans-serif;
        line-height: 1.1;
        -webkit-text-stroke-color: #000000;
        paint-order: stroke fill;
        text-shadow: 2px 2px 10px #000000;
        border-style: solid;
        border-width: 0px;
        border-color: #ffffff;
        height: 150px;
        width: 400px;
    }
    .align {
        height: 100%;
        display: flex;
        text-align: center;
        align-items: center;
    }
    .lines {
        width: 100%;
        display: flex;
        flex-direction: column;
        text-align: center;
        justify-content: center;
    }
    .break {
        width: 100%;
        font-size: 0;
        overflow-wrap: break-word;
        text-wrap: balance;
        white-space: pre-wrap;
    }
    .break span {
        font-size: 100px;
    }
    .customSvg,
    .customSvg :global(svg) {
        width: 100%;
        height: 100%;
    }
</style>
