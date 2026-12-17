# NT Show app icon

Masters: `docs/brand/icon-macos.svg` (macOS shape with margin, used for Mac/Windows/Linux) and
`docs/brand/icon-fullbleed.svg` (square, for iOS/Android/web remote: the OS rounds it itself).
Other design variants are in `docs/brand/variants/`.

Regenerate:

    python3 scripts/icon/gen.py /tmp/icon-out
    node scripts/icon/render.js /tmp/icon-out    # needs Playwright Chromium

Then from `c-stack-*.png`: `public/icon.png` (512), `public/icon.ico` (16-256), `public/icon.icns`
(16-1024, e.g. `iconutil` on a Mac or `icnsutil`), `src/server/icon.png` (full-bleed, 512).
