import protobufjs from "protobufjs"
import { join } from "path"
import type { Show } from "../../../types/Show"
import { showToPresentation } from "./proExport"

let presentationType: protobufjs.Type | null = null

export function getProtoPath(base = join(__dirname, "..", "..", "..", "..", "public", "proto")) {
    return join(base, "presentation.proto")
}

export async function loadPresentationType(protoPath = getProtoPath()) {
    if (presentationType) return presentationType
    const root = await protobufjs.load(protoPath)
    presentationType = root.lookupType("rv.data.Presentation")
    return presentationType
}

// FreeShow show -> ProPresenter 7 .pro file bytes
export async function encodeShowToPro(show: Show, showId?: string, protoPath?: string): Promise<Buffer> {
    const Presentation = await loadPresentationType(protoPath)
    const message = Presentation.fromObject(showToPresentation(show, showId))
    return Buffer.from(Presentation.encode(message).finish())
}

// .pro file bytes -> plain object (same shape the importer receives)
export async function decodePro(buffer: Buffer, protoPath?: string): Promise<any> {
    const Presentation = await loadPresentationType(protoPath)
    return Presentation.toObject(Presentation.decode(buffer), { defaults: false, bytes: String, enums: Number, longs: Number })
}
