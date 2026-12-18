# ntshow.app

Landing page for NT Show, built from the approved mockup "3 · Слова на экране" (`src/Lyrics.dc.html`).

- `python3 website/build.py` turns the mockup into `public/index.html` (same markup and CSS animations; only asset paths, meta tags and a phone-width grid fix change).
- `public/` is what the site serves. `worker/worker.js` is the Cloudflare Worker `ntshow-site` on ntshow.app: it serves `website/public` from `main`, so a merged change goes live within about 5 minutes.
- Photos and clips: [Mixkit](https://mixkit.co), Mixkit Free License (clips 478, 486, 483, 472, 4269, 4632, 22708, 22718, 22711, 41718, 4392, 4487, 26108, 5030).
