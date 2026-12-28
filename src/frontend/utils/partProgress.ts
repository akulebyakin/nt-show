// NT Show: which part of the song is on, which time, and what comes next. Without any app state.

type LayoutGroup = { name: string; index?: number; child?: number; hide?: boolean }
export type PartProgress = { name: string; turn: number; turns: number; next: string }

/** `groups`: one for every slide of the arrangement, with the names that the operator sees. null: the song has just one part. */
export function getPartProgress(groups: LayoutGroup[], slideIndex: number): PartProgress | null {
    const current = groups[slideIndex]
    const parts = groups.filter((a) => !a.hide && !a.child)
    const position = parts.findIndex((a) => a.index === current?.index)
    if (!current || current.hide || position < 0 || parts.length < 2) return null

    const { name } = parts[position]
    const isSame = (a: LayoutGroup) => a.name === name
    return { name, turn: parts.slice(0, position + 1).filter(isSame).length, turns: parts.filter(isSame).length, next: parts[position + 1]?.name || "" }
}

/** "Chorus 2/4", without a number when the part is there once */
export const getPartText = ({ name, turn, turns }: PartProgress) => (turns > 1 ? `${name} ${turn}/${turns}` : name)
