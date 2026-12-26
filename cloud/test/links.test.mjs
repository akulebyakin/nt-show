// Links that people copy from Google Drive open a page; NT Cloud must download the file itself.

import { test } from "node:test"
import assert from "node:assert/strict"
import { directLink } from "../src/links.ts"

const direct = "https://drive.usercontent.google.com/download?id=1AbC_d-9&export=download&confirm=t"

test("Google Drive share links become download links", () => {
    for (const link of ["https://drive.google.com/file/d/1AbC_d-9/view?usp=sharing", "https://drive.google.com/open?id=1AbC_d-9", "https://drive.google.com/uc?export=download&id=1AbC_d-9", "https://drive.google.com/file/u/0/d/1AbC_d-9/edit"]) {
        assert.equal(directLink(new URL(link)).href, direct, link)
    }
})

test("the key of an older Google Drive link is kept", () => {
    assert.equal(directLink(new URL("https://drive.google.com/file/d/1AbC_d-9/view?resourcekey=0-xy")).searchParams.get("resourcekey"), "0-xy")
})

test("other links stay as they are", () => {
    for (const link of ["https://example.com/a.mp4?id=5", "https://drive.google.com/drive/folders/1AbC", "https://drive.google.com.evil.example/file/d/1AbC/view"]) {
        assert.equal(directLink(new URL(link)).href, link)
    }
})
