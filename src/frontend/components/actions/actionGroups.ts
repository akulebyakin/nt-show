// NT Show: the functions of a macro sorted by what they control, for the window where they are chosen
// (kept free of stores, tested in actionGroups.test.ts)

export type ActionGroup = { id: string; name: string; icon: string; actions: string[] }

export const STAGE_MODE_ACTION = "change_stage_output_layout"

/** ready choices: the function together with its value, so nothing else has to be set */
export type ActionPreset = { key: string; action: string; name: string; icon: string; value: any }
export const actionPresets: ActionPreset[] = [
    { key: "stage_current_next", action: STAGE_MODE_ACTION, name: "nt.mode_current_next", icon: "stage", value: { stageLayoutId: "nt_current_next" } },
    { key: "stage_mirror", action: STAGE_MODE_ACTION, name: "nt.mode_mirror", icon: "stage", value: { stageLayoutId: "nt_mirror" } },
    { key: "stage_current", action: STAGE_MODE_ACTION, name: "nt.mode_current", icon: "stage", value: { stageLayoutId: "nt_current" } }
]

// the order here is the order in the window, presets are named by their key
export const actionGroups: ActionGroup[] = [
    {
        id: "popular",
        name: "nt.actions_popular",
        icon: "star",
        actions: ["stage_current_next", "stage_mirror", "play_media", "start_music", "fade_volume", "light_scene", "show_stage_message", "id_start_timer", "clear_background", "clear_all", "wait"]
    },
    {
        id: "stage",
        name: "nt.actions_stage",
        icon: "stage",
        actions: ["stage_current_next", "stage_mirror", "stage_current", "stage_previous_mode", STAGE_MODE_ACTION, "show_stage_message", "hide_stage_message", "id_select_stage_layout"]
    },
    {
        id: "slides",
        name: "nt.actions_slides",
        icon: "slide",
        actions: ["next_slide", "previous_slide", "id_select_group", "index_select_slide", "name_select_slide", "random_slide", "start_show", "id_select_show", "name_select_show", "disable_slide", "set_template", "transpose_show_up", "transpose_show_down", "start_scripture", "scripture_next", "scripture_previous", "change_draw_zoom"]
    },
    {
        id: "service",
        name: "nt.actions_service",
        icon: "project",
        actions: ["next_project_item", "previous_project_item", "index_select_project_item", "name_start_project_item", "id_select_project", "index_select_project", "mark_active_as_played", "unmark_all_as_played"]
    },
    {
        id: "media",
        name: "nt.actions_media",
        icon: "video",
        actions: ["play_media", "toggle_playing_media", "toggle_media_mute", "toggle_media_loop", "video_seekto", "start_camera", "start_screen", "id_select_overlay", "id_start_effect"]
    },
    {
        id: "audio",
        name: "nt.actions_audio",
        icon: "music",
        actions: ["start_music", "toggle_music", "fade_volume", "change_volume", "mute", "start_playlist", "playlist_next", "start_audio_effect", "start_audio_stream", "start_metronome", "start_microphone", "stop_microphone", "toggle_audio_recording", "spotify_play", "spotify_pause", "spotify_fade_out", "spotify_next", "spotify_previous"]
    },
    {
        id: "timers",
        name: "nt.actions_timers",
        icon: "timer",
        actions: ["id_start_timer", "id_pause_timer", "id_stop_timer", "timer_seek_add", "start_slide_timers", "pause_timers", "stop_timers", "set_next_slide_timer", "start_timeline", "pause_timeline", "stop_timeline", "set_timeline_time", "change_slide_timeline_speed"]
    },
    { id: "light", name: "nt.light", icon: "light", actions: ["light_scene", "light_brightness", "light_blackout"] },
    {
        id: "clear",
        name: "nt.actions_clear",
        icon: "clear",
        actions: ["clear_all", "clear_slide", "clear_background", "clear_overlays", "clear_overlay", "clear_audio", "clear_next_timer", "clear_scene", "clear_drawing", "restore_output"]
    },
    {
        id: "outputs",
        name: "nt.actions_outputs",
        icon: "outputs",
        actions: ["lock_output", "toggle_output_windows", "toggle_output", "change_output_style", "change_transition", "start_scene", "start_output_recording", "stop_output_recording", "start_rtmp_stream", "stop_rtmp_stream", "start_webrtc_stream", "stop_webrtc_stream", "toggle_icecast", "obs_set_scene", "obs_start_livestream", "obs_stop_livestream", "obs_start_recording", "obs_stop_recording"]
    },
    {
        id: "other",
        name: "nt.actions_other",
        icon: "options",
        actions: ["wait", "run_action", "toggle_action", "change_variable", "emit_action", "interaction_start", "interaction_stop", "interaction_next", "interaction_previous", "smart_toggle_stt", "toggle_log_song_usage"]
    }
]

const POPULAR = "popular"
export const OTHER = "other"
const SEVERAL = "several"

/** the group a function belongs to ("popular" only repeats functions of other groups) */
export function getActionGroupId(actionId: string) {
    return actionGroups.find((a) => a.id !== POPULAR && a.actions.includes(actionId))?.id || OTHER
}

export type PickerItem = { key: string; id: string; name: string; icon: string; presetValue?: any }
export type PickerGroup = { id: string; name: string; icon: string; items: PickerItem[] }

/** groups with the functions that can be chosen now, without empty groups. A function without a group is never lost. */
export function groupActions(available: { id: string; name: string; icon: string }[], translate: (key: string) => string): PickerGroup[] {
    const items = new Map<string, PickerItem>(available.map(({ id, name, icon }) => [id, { key: id, id, name, icon }]))
    actionPresets.forEach((a) => {
        if (items.has(a.action)) items.set(a.key, { key: a.key, id: a.action, name: translate(a.name), icon: a.icon, presetValue: a.value })
    })

    const known = new Set(actionGroups.flatMap((a) => a.actions))
    const unknown = [...items.keys()].filter((key) => !known.has(key))

    return actionGroups
        .map((group) => {
            const keys = group.id === OTHER ? [...group.actions, ...unknown] : group.actions
            return { id: group.id, name: translate(group.name), icon: group.icon, items: keys.map((key) => items.get(key)).filter((a): a is PickerItem => !!a) }
        })
        .filter((a) => a.items.length)
}

/** every word has to be in the name of the function or of its group, the ones with all the words in the name come first */
export function searchActions(groups: PickerGroup[], isMatch: (text: string) => boolean): (PickerItem & { group: string })[] {
    const all = groups.filter((a) => a.id !== POPULAR).flatMap((group) => group.items.map((item) => ({ ...item, group: group.name })))
    const byName = all.filter((a) => isMatch(a.name))
    return [...byName, ...all.filter((a) => !byName.includes(a) && isMatch(`${a.name} ${a.group}`))]
}

// THE LIST OF MACROS

type Macro = { id?: string; name?: string; triggers?: string[]; tags?: string[] }
export type MacroSection<T> = { id: string; name: string; macros: T[] }

function getMacroGroupId(macro: Macro) {
    const ids = [...new Set((macro.triggers || []).map((a) => a.split(":")[0]).filter((a) => a !== "wait"))].map(getActionGroupId)
    const unique = [...new Set(ids)]
    if (unique.length > 1) return SEVERAL
    return unique[0] || OTHER
}

/** the church's own tags first, the other macros by what they control */
export function groupMacros<T extends Macro>(macros: T[], tags: { [id: string]: { name?: string } }, translate: (key: string) => string): MacroSection<T>[] {
    const sections = new Map<string, T[]>()
    macros.forEach((macro) => {
        const tag = macro.tags?.find((id) => tags[id])
        const id = tag ? `tag_${tag}` : getMacroGroupId(macro)
        sections.set(id, [...(sections.get(id) || []), macro])
    })

    const tagged = Object.keys(tags)
        .map((id) => ({ id: `tag_${id}`, name: tags[id]?.name || "—" }))
        .sort((a, b) => a.name.localeCompare(b.name))
    const order = [...tagged, { id: SEVERAL, name: translate("nt.actions_several") }, ...actionGroups.map((a) => ({ id: a.id, name: translate(a.name) }))]

    return order.filter((a) => sections.has(a.id)).map((a) => ({ ...a, macros: sections.get(a.id)! }))
}
