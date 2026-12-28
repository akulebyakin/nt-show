# Mac install window

The window that opens from `NTShow-arm64.dmg`. The background is drawn in `background.html` (600 x 400)
and saved as `public/dmg.png` and `public/dmg@2x.png`:

    node scripts/dmg/render.js   # needs Playwright Chromium

Icon size and positions, and the window title, are in the `dmg` section of `config/building/electron-builder.yaml`.
If you move an icon there, move its card in `background.html` too.

- Finder writes the names under the icons in black when the window has a background picture, so they need a light card.
- The title bar covers part of the height: keep the lowest 32 px empty.
