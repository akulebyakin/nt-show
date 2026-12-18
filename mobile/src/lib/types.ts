// The parts of the NT Show (FreeShow) data model the phone app reads.

export interface TextPart {
    value: string
    style?: string
    customType?: string
}
export interface Line {
    align?: string
    text: TextPart[]
}
export interface Item {
    type?: string
    style?: string
    align?: string
    lines?: Line[]
    textFit?: string
    src?: string
    fit?: string
    customSvg?: string
    specialStyle?: { lineGap?: number; lineRadius?: number; lineBg?: string }
    [key: string]: any
}
export interface Slide {
    group: string | null
    color: string | null
    globalGroup?: string
    children?: string[]
    items: Item[]
    [key: string]: any
}
export interface LayoutSlide {
    id: string
    disabled?: boolean
    end?: boolean
    background?: string
    children?: { [id: string]: { disabled?: boolean; background?: string; [key: string]: any } }
    [key: string]: any
}
export interface Show {
    id?: string
    name: string
    category?: string | null
    settings: { activeLayout: string; template?: string | null; [key: string]: any }
    meta?: { key?: string; [key: string]: any }
    slides: { [id: string]: Slide }
    layouts: { [id: string]: { name: string; slides: LayoutSlide[]; [key: string]: any } }
    media: { [id: string]: { path?: string; id?: string; name?: string; [key: string]: any } }
    [key: string]: any
}
export interface ShowListItem {
    id: string
    name: string
    category?: string | null
    private?: boolean
    timestamps?: { created?: number; modified?: number | null; used?: number | null }
    quickAccess?: { [key: string]: any }
}
export interface ProjectItem {
    id: string
    type?: string // undefined/"show" = song, "video", "image", "audio", "overlay", "section", "pdf", ...
    name?: string
    data?: { [key: string]: any }
    [key: string]: any
}
export interface Project {
    id: string
    name: string
    created: number
    modified?: number
    used?: number
    parent?: string
    shows: ProjectItem[]
    deleted?: boolean
    [key: string]: any
}

/** One entry of a show's layout, flattened like the Mac app does (groups and their child slides). */
export interface SlideRef {
    id: string
    index: number
    parent?: string
    disabled?: boolean
    end?: boolean
    background?: string
    /** the group the slide belongs to (the parent slide for child slides) */
    group: string
    color: string
}
