// Release notes from GitHub (Markdown) as simple HTML for the update window: headings, lists, bold text and code.

function escapeHtml(text: string) {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

function formatLine(text: string) {
    return escapeHtml(text)
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
        .replace(/`([^`]+)`/g, "<code>$1</code>")
}

export function releaseNotesToHtml(markdown: string) {
    const withoutPictures = markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/<[^>]+>/g, "")

    let html = ""
    let listOpen = false
    withoutPictures.split(/\r?\n/).forEach((fullLine) => {
        const line = fullLine.trim()
        if (!line) return

        const listItem = /^[-*] +(.*)/.exec(line)?.[1]
        if (!!listItem !== listOpen) {
            html += listItem ? "<ul>" : "</ul>"
            listOpen = !!listItem
        }

        const heading = /^#+ +(.*)/.exec(line)?.[1]
        if (listItem) html += `<li>${formatLine(listItem)}</li>`
        else if (heading) html += `<h4>${formatLine(heading)}</h4>`
        else html += `<p>${formatLine(line)}</p>`
    })

    return html + (listOpen ? "</ul>" : "")
}
