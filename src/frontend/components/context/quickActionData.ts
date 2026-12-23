// NT Show: how the quick actions of the slide menu change the actions saved on a slide

import type { SlideAction } from "../../../types/Show"

const triggerId = (action: SlideAction | undefined) => (action?.triggers?.[0] || "").split(":")[0]

function isSame(action: SlideAction, trigger: string, valueId?: string) {
    if (triggerId(action) !== trigger) return false
    if (valueId === undefined) return true

    const values = action.actionValues || {}
    return (values[trigger] || values[action.triggers[0]])?.id === valueId
}

export function hasQuickAction(list: SlideAction[] | undefined, trigger: string, valueId?: string) {
    return !!list?.some((a) => a && isSame(a, trigger, valueId))
}

/** adds the action, or removes it when "isOn" is false. Nothing is added twice. */
export function setQuickAction(list: SlideAction[] | undefined, action: SlideAction, isOn: boolean): SlideAction[] {
    const trigger = triggerId(action)
    const valueId = action.actionValues?.[trigger]?.id
    const current = (list || []).filter(Boolean)

    if (!isOn) return current.filter((a) => !isSame(a, trigger, valueId))
    return hasQuickAction(current, trigger, valueId) ? current : [...current, action]
}

/** a slide starts one music file: a new one takes the place of the old one */
export function replaceQuickAction(list: SlideAction[] | undefined, action: SlideAction): SlideAction[] {
    const current = (list || []).filter(Boolean)
    const index = current.findIndex((a) => isSame(a, triggerId(action)))
    if (index < 0) return [...current, action]
    return current.map((a, i) => (i === index ? { ...action, id: a.id } : a))
}

/** would the macro open the same slide again, and so run forever? */
export function opensSlide(macro: { triggers?: string[]; actionValues?: { [key: string]: any } } | undefined, indexes: number[]) {
    return !!macro?.triggers?.some((trigger) => {
        if (trigger.split(":")[0] !== "index_select_slide") return false
        const index = macro.actionValues?.[trigger]?.index
        return index !== undefined && indexes.includes(Number(index))
    })
}
