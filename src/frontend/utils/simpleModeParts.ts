// NT Show: what the simple mode hides (see simpleMode.ts)

const hiddenPages = ["stage", "draw"]
const hiddenModes = ["reflow", "stage"]
const shownBinTabs = ["media", "audio"]
const shownSettings = ["general", "display_settings", "nt_cloud", "files", "other"]
const hiddenEditSections = ["text", "outline", "chords", "scrolling", "special", "transform", "cropping", "filters", "CSS"]

const hiddenMenuItems = [
    // songs, lights, macros and the stage
    ...["quick_actions", "slideGroups", "actions", "bind_to", "item_actions", "item_bind_to", "item_stage_mode", "GROUP_dynamic"],
    // sorting a large library
    ...["manage_show_tags", "display_tags", "tag_set", "tag_filter", "manage_media_tags", "media_tag_set", "media_tag_filter", "enabledTabs"],
    ...["category_action", "category_template", "metadata_display", "use_as_archive", "archive", "copy_to_template", "private", "mark_played"],
    // the rest
    ...["make_unique", "save_as_theme", "play_no_filters", "route_bible"]
]

export const isHiddenPage = (page: string) => hiddenPages.includes(page)
export const isHiddenMode = (mode: string) => hiddenModes.includes(mode)
export const isHiddenBinTab = (id: string) => !shownBinTabs.includes(id)
export const isHiddenSetting = (id: string) => !shownSettings.includes(id)
export const isHiddenEditSection = (id: string) => hiddenEditSections.includes(id)

/** The right-click menu without the hidden items, and without separators that have nothing to separate */
export function simplifyMenu(menu: string[]) {
    return menu.filter((id) => !hiddenMenuItems.includes(id)).filter((id, i, items) => id !== "SEPARATOR" || (i > 0 && i < items.length - 1 && items[i + 1] !== "SEPARATOR"))
}
