# Mac install window

The window that opens from `NTShow-arm64.dmg`. The background is drawn in `background.html` and saved as `background.tiff`:

    node scripts/dmg/render.js   # needs Playwright Chromium, and Python with Pillow

Icon size and positions, and the window title, are in the `dmg` section of `config/building/electron-builder.yaml`.
If you move an icon there, move its plate in `background.html` too.

- The window shows the top left 600 x 400 of the picture. The rest covers the space when the window is made larger or scrolled, where Finder would show white.
- Finder writes the names under the icons in black when the window has a background picture, so each name needs a light plate.
- The title bar covers part of the height: keep the lowest 32 px empty.
- `hiddenFiles.js` moves the hidden files of the image out of sight, for people who have hidden files turned on in Finder.
