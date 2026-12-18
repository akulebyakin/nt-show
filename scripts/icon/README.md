# NT Show logo and app icon

The logo is the fan of three slides with "NT Show" on the front one, from the start screen of the
phone app mockup. Masters in `docs/brand/`:

- `logo.svg`: the logo, transparent background (also `public/logo.svg`, `website/public/media/logo.svg`).
- `logo-mark.svg`: the fan without the words, for small places (site header).
- `icon-macos.svg`: app icon, macOS shape with margin (Mac, Windows, Linux).
- `icon-fullbleed.svg`: square app icon for iOS/Android/web remote (the OS rounds it).

Text is converted to outlines (font Onest ExtraBold 800, SIL OFL), so the SVGs need no font.
Earlier icon variants are in `docs/brand/variants/`.

Regenerate:

    python3 scripts/icon/gen.py <Onest-800 .ttf/.woff2> /tmp/icon-out   # pip install fonttools brotli
    node scripts/icon/render.js /tmp/icon-out                            # needs Playwright Chromium

Then from the PNGs: `public/icon.png` (512), `public/icon.ico` (16-256), `public/icon.icns` (16-1024,
`iconutil` on a Mac or `icnsutil`), `src/server/icon.png` (full-bleed, 512),
`website/public/media/icon-64.png`, `icon-256.png` (macOS shape), `icon-180.png` (full-bleed).
