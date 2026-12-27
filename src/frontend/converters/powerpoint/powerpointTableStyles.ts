// Table styles that are built into PowerPoint. Files only name them by id, unless the app that made the file also saved the definition.

const MEDIUM_STYLE_2: { [id: string]: string } = {
    "{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}": "accent1", // the style of every new table
    "{073A0DAA-6AF3-43AB-8588-CEC1D06C72B9}": "dk1",
    "{21E4AEA4-8DFA-4A89-87EB-49C32662AFE0}": "accent2",
    "{F5AB1C69-6EDB-4FF4-983F-18BD219EF322}": "accent3",
    "{00A15C55-8517-42AA-B614-E9B94910E393}": "accent4",
    "{7DF18680-E054-41AD-8BC1-D1AEF772440D}": "accent5",
    "{93296810-A885-4BE3-A3E7-6D5BEEA58F35}": "accent6"
}
const TABLE_GRID = "{5940675A-B579-460E-94D1-54222C63F5DA}"

const solidFill = (color: string, tint = 0) => ({ "a:solidFill": [{ "a:schemeClr": tint ? [{ "a:tint": [], ":@": { val: String(tint) } }] : [], ":@": { val: color } }] })
const cellStyle = (color: string, tint = 0) => ({ "a:tcStyle": [{ "a:fill": [solidFill(color, tint)] }] })
const textStyle = (color: string, isBold = false) => ({ "a:tcTxStyle": [{ "a:schemeClr": [], ":@": { val: color } }], ":@": isBold ? { b: "on" } : {} })
const innerBorder = (color: string) => ({ "a:tcBdr": [{ "a:insideH": [{ "a:ln": [solidFill(color)], ":@": { w: "12700" } }] }] })

/** the content of <a:tblStyle>, as in ppt/tableStyles.xml */
export function getBuiltInTableStyle(styleId: string): any[] {
    if (styleId === TABLE_GRID) return [{ "a:wholeTbl": [textStyle("tx1"), { "a:tcStyle": [innerBorder("tx1")] }] }]

    const accent = MEDIUM_STYLE_2[styleId]
    if (!accent) return []

    const accentPart = [textStyle("lt1", true), cellStyle(accent)]
    return [{ "a:wholeTbl": [textStyle("dk1"), { "a:tcStyle": [innerBorder("lt1"), { "a:fill": [solidFill(accent, 20000)] }] }] }, { "a:band1H": [cellStyle(accent, 40000)] }, { "a:band1V": [cellStyle(accent, 40000)] }, { "a:firstCol": accentPart }, { "a:lastCol": accentPart }, { "a:lastRow": accentPart }, { "a:firstRow": accentPart }]
}
