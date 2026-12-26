// The formats of the "Import and export" window, and starting an import from it.

import { get } from "svelte/store"
import { Main } from "../../../../../types/IPC/Main"
import { setImportTarget } from "../../../../converters/importTarget"
import { requestMain, sendMain } from "../../../../IPC/main"
import { activePopup, alertMessage } from "../../../../stores"
import { translateText } from "../../../../utils/language"
import { getExtension } from "../../../helpers/media"

export interface ImportFormat {
    /** the importer: see IMPORT2 in responsesMain.ts */
    id: string
    name: string
    extensions: string[]
    /** shown under the name instead of all the extensions */
    hint?: string
    /** an icon of the app instead of a logo */
    icon?: string
    tutorial?: string
    /** makes no songs: templates, themes, whole playlists... */
    noShows?: boolean
}

const PRO_SONG = ["pro", "pro6", "pro5", "pro4", "proBundle", "probundle"]
const PRO_PLAYLIST = ["proPlaylist", "proplaylist"]

export const popularFormats: ImportFormat[] = [
    {
        id: "propresenter",
        name: "nt.transfer_pro_song",
        extensions: [...PRO_SONG, "json"],
        hint: ".pro, .proBundle, .pro6"
    },
    {
        id: "propresenter",
        name: "nt.transfer_pro_playlist",
        extensions: PRO_PLAYLIST,
        hint: ".proPlaylist"
    },
    { id: "powerpoint", name: "PowerPoint", extensions: ["pptx", "ppt", "pptm"] },
    { id: "pdf", name: "PDF", extensions: ["pdf"] },
    { id: "word", name: "Word", extensions: ["docx", "doc"] },
    { id: "txt", name: "formats.text", extensions: ["txt"] },
    {
        id: "freeshow",
        name: "nt.transfer_song",
        extensions: ["show", "json"],
        hint: ".show",
        icon: "slide"
    },
    {
        id: "freeshow_project",
        name: "nt.transfer_playlist",
        extensions: ["project", "shows", "json", "zip"],
        hint: ".project",
        icon: "project",
        noShows: true
    }
]

export const programFormats: ImportFormat[] = [
    {
        id: "chordpro",
        name: "ChordPro",
        extensions: ["cho", "crd", "chopro", "chordpro", "chord", "pro", "txt", "onsong"],
        hint: ".cho, .chordpro, .onsong"
    },
    { id: "csv", name: "CSV", extensions: ["csv"] },
    { id: "openlp", name: "OpenLP / OpenLyrics", extensions: ["xml", "sqlite"] },
    { id: "opensong", name: "OpenSong", extensions: [], hint: "" },
    {
        id: "easyworship",
        name: "EasyWorship",
        extensions: ["db"],
        tutorial: "Import the <b>SongsWords.db/SongWords.db</b> file from the Data folder!<br>Optionally select <b>Songs.db</b> at the same time to also import title/metadata.<br><br>Often located in the Documents folder:<br><i>Documents/Softouch/EasyWorship/Default/v6.1/Databases/Data/</i>"
    },
    {
        id: "videopsalm",
        name: "VideoPsalm",
        extensions: ["vpc", "json"],
        tutorial: "Find the .vpc or .json file(s) often located in Documents\\VideoPsalm\\Songbooks"
    },
    { id: "mediashout", name: "MediaShout", extensions: ["ssc", "xml", "mdb"] },
    { id: "quelea", name: "Quelea", extensions: ["qsp", "xml"] },
    { id: "softprojector", name: "SoftProjector", extensions: ["sps"] },
    { id: "songbeamer", name: "Songbeamer", extensions: ["sng"] },
    { id: "easyslides", name: "Easyslides", extensions: ["xml"] },
    { id: "verseview", name: "VerseVIEW", extensions: ["xml"] },
    { id: "lessons", name: "Lessons.church", extensions: ["olp", "olf", "json"] }
]

export const partFormats: ImportFormat[] = [
    {
        id: "freeshow_template",
        name: "formats.template",
        icon: "templates",
        extensions: ["fstemplate", "fst", "template", "json", "zip"],
        hint: ".fstemplate",
        noShows: true
    },
    {
        id: "freeshow_overlay",
        name: "formats.overlay",
        icon: "overlays",
        extensions: ["fsoverlay", "fso", "overlay", "json", "zip"],
        hint: ".fsoverlay",
        noShows: true
    },
    {
        id: "freeshow_action",
        name: "formats.action",
        icon: "actions",
        extensions: ["fsaction", "action", "json"],
        hint: ".fsaction",
        noShows: true
    },
    {
        id: "freeshow_stage",
        name: "stage.stage_layout",
        icon: "stage",
        extensions: ["fsstage", "stage", "json"],
        hint: ".fsstage",
        noShows: true
    },
    {
        id: "freeshow_theme",
        name: "formats.theme",
        icon: "theme",
        extensions: ["fstheme", "theme", "json"],
        hint: ".fstheme",
        noShows: true
    }
]

export const powerkeyFormat: ImportFormat = {
    id: "powerkey",
    name: "PowerPoint/Keynote",
    extensions: ["ppt", "pptx", "pptm", "key"],
    noShows: true
}

export const getHint = (format: ImportFormat) => format.hint ?? format.extensions.map((a) => `.${a}`).join(", ")

// these can belong to several programs, so the person has to choose the format
const AMBIGUOUS = ["json", "xml", "zip", "db"]

// the first format in the list wins: .pro is ProPresenter, not ChordPro
const importerByExtension = new Map<string, ImportFormat>()
;[...popularFormats, ...programFormats, ...partFormats].forEach((format) =>
    format.extensions.forEach((extension) => {
        const key = extension.toLowerCase()
        if (!AMBIGUOUS.includes(key) && !importerByExtension.has(key)) importerByExtension.set(key, format)
    })
)

/** extensions that say which program the file is from */
export const knownExtensions = [...new Set([...popularFormats, ...programFormats, ...partFormats].flatMap((a) => a.extensions).filter((a) => importerByExtension.has(a.toLowerCase())))]

/** files of one importer go together, so that they arrive as one import */
export function groupByImporter(paths: string[]): { id: string; paths: string[] }[] {
    const groups = new Map<string, string[]>()
    paths.forEach((path) => {
        const id = importerByExtension.get(getExtension(path).toLowerCase())?.id
        if (id) groups.set(id, [...(groups.get(id) || []), path])
    })
    return [...groups].map(([id, files]) => ({ id, paths: files }))
}

const noShowImporters = [...popularFormats, ...partFormats, powerkeyFormat].filter((a) => a.noShows).map((a) => a.id)

/** how many times songs will arrive from these files */
export function countShowImports(groups: { id: string; paths: string[] }[]) {
    return groups.filter((a) => !noShowImporters.includes(a.id)).reduce((count, { id, paths }) => count + (id === "pdf" ? paths.length : 1), 0)
}

// the file window can stay open for as long as the person needs
const PICK_TIMEOUT = 60 * 60 * 1000

/** Choose files and import them. Without a format every file is recognized by its extension.
 *  `projectId`: the playlist to add the songs to, null for the library only */
export async function chooseAndImport(format: ImportFormat | null, projectId: string | null) {
    if (format?.tutorial) {
        alertMessage.set(format.tutorial)
        activePopup.set("alert")
    }

    const paths = await requestMain(
        Main.NT_PICK_FILES,
        {
            name: format ? translateText(format.name) : translateText("nt.transfer_all_formats"),
            extensions: format ? [...format.extensions] : knownExtensions
        },
        undefined,
        PICK_TIMEOUT
    )
    if (!paths?.length) return

    const groups = format ? [{ id: format.id, paths }] : groupByImporter(paths)
    setImportTarget(projectId, countShowImports(groups))
    if (get(activePopup) === "import" || get(activePopup) === "export") activePopup.set(null)
    groups.forEach((group) => sendMain(Main.IMPORT_FILES, group))
}
