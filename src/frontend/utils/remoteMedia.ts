import { get } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import type { FileFolder } from "../../types/Main"
import { keysToID, sortByName } from "../components/helpers/array"
import { getExtension, getMediaType, isMediaExtension } from "../components/helpers/media"
import { requestMain } from "../IPC/main"
import { mediaFolders } from "../stores"
import { translateText } from "./language"
import { getParentInside, isInsideFolder } from "./folderPath"

export function getRemoteMediaFolders() {
    return keysToID(get(mediaFolders))
        .filter((a) => a.path)
        .map((a) => ({ id: a.id, name: a.default ? translateText(a.name) : a.name }))
}

// content of a media library folder, remotes can't open anything outside of these
export async function getRemoteMediaFolder(id: string, path: string) {
    const root = get(mediaFolders)[id]?.path || ""
    const result = { id, path, parent: null as string | null, folders: [] as { path: string; name: string }[], files: [] as { path: string; name: string; type: string }[] }

    const folderPath = path || root
    if (!root || !isInsideFolder(folderPath, root)) return result

    const data: { [key: string]: FileFolder } = (await requestMain(Main.READ_FOLDER, { path: folderPath, captureFolderContent: true })) || {}
    const content = Object.values(data).filter((a) => a.path !== folderPath)
    const openedFolder = data[folderPath]
    const children = openedFolder?.isFolder ? content.filter((a) => openedFolder.files.includes(a.path)) : content

    result.parent = getParentInside(folderPath, root)
    result.folders = sortByName(children.filter((a) => a.isFolder && !a.noMedia && a.files.length).map(({ path, name }) => ({ path, name })))
    result.files = sortByName(children.filter((a) => !a.isFolder && isMediaExtension(getExtension(a.name))).map(({ path, name }) => ({ path, name, type: getMediaType(getExtension(name)) })))

    return result
}
