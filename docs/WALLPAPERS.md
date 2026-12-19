# Procedural wallpapers

The BetterTab project owner dedicates the original illustrations, cut-outs, thumbnails and procedural animation visuals in this collection to the public domain under CC0 1.0. Each scene is drawn from geometry, gradients, and seeded texture in the [Canvas 2D source](../tools/walls/scenes.js). [CC0 1.0 dedication](https://creativecommons.org/publicdomain/zero/1.0/)

| Scene | Source and composition | Artwork licence |
| --- | --- | --- |
| Basalt Atrium | `basalt` · Perspective-rendered graphite slabs and scored stone faces | Original · CC0 |
| Contour Basin | `contour` · Height field projected as a dark contour mesh with horizon haze | Original · CC0 |
| Branch Graph | `branches` · Designed development branches, merge points and guide marks | Original · CC0 |
| Brushed Alloy | `alloy` · Bevelled metal plates with anisotropic grain and milled grooves | Original · CC0 |
| Meniscus | `meniscus` · Layered Bézier paths, refracted bands and glass edge reflections | Original · CC0 |
| Signal Array | `signal` · Low-profile dishes, structural ribs and layered graphite ridges | Original · CC0 |
| Cold Aisle | `aisle` · Server cabinets, rack indicators and a single-point perspective floor | Original · CC0 |
| Clerestory | `clerestory` · Angled stone panels and muted beams from a high window row | Original · CC0 |
| Source Trace | `sourceTrace` · Authored programming motifs, indentation and connectors | Original · CC0 |
| Harbor Zero | `harbor` · Fictional midnight harbor with stepped towers and reflected windows | Original · CC0 |
| Blue Hour Field | `field` · Layered dark gradients with a subdued steel-blue glow | Original · CC0 |
| Orbital Dock | `orbit` · An elliptical docking structure above a dim planetary limb | Original · CC0 |

The animation visuals are the grid drift for Contour Basin and the aurora drift for Blue Hour Field. Both are generated locally. [Animation source](../js/anim-bg.js)

## Reproduce and inspect

Run from the repository root with Node 22 or later, Python 3, and Chrome installed at `/opt/google/chrome/google-chrome`. The tool launches an isolated headless profile under `/tmp` and a localhost preview server on port 8851. Set `BETTERTAB_WALLS_PORT` to another free port in 8800–8899 if needed. Chrome version, encoder and local monospace font can affect the exact bytes.

```bash
node tools/walls/render.mjs generate
node tools/walls/render.mjs final tools/walls/contact-sheet.jpg
node tools/walls/render.mjs depth tools/walls/depth-proof.jpg
node tools/walls/render.mjs benchmark
node --test tests/
```

The renderer uses seeded monochrome grain to limit banding and tries WebP quality 90 first, stepping down in five-point increments as needed to fit the file budget. The foreground layers are drawn independently at the same size and composited into each static wallpaper. Two draft reviews refined the contour mesh, the rack details, and which foreground edges overlap the clock. All four exported sizes were reviewed in Chrome, including the foreground overlays at 1080p, 1440p and 4K. [Contact sheet](../tools/walls/contact-sheet.jpg) · [Foreground proof with simulated clock](../tools/walls/depth-proof.jpg)

## File sizes

Sizes are decimal kB rounded to one decimal. Parentheses give the additional foreground WebP. Each background and foreground has a per-file budget of 250 kB at 1080p, 450 kB at 1440p, and 900 kB at 4K. Thumbnails are 480 × 270 and capped at 30 kB.

| Scene | 1080p | 1440p | 4K | Thumbnail |
| --- | ---: | ---: | ---: | ---: |
| Basalt Atrium | 99.8 (59.6) | 167.2 (96.8) | 348.4 (196.8) | 7.4 |
| Contour Basin | 183.5 | 295.0 | 573.0 | 12.0 |
| Branch Graph | 77.8 | 133.7 | 183.7 | 7.0 |
| Brushed Alloy | 153.6 | 253.3 | 534.1 | 11.9 |
| Meniscus | 100.3 | 171.0 | 356.4 | 8.6 |
| Signal Array | 97.5 (30.7) | 165.1 (46.5) | 347.8 (86.0) | 8.4 |
| Cold Aisle | 119.5 | 190.5 | 384.9 | 11.0 |
| Clerestory | 83.7 | 141.1 | 295.6 | 7.5 |
| Source Trace | 92.9 | 153.8 | 315.5 | 8.8 |
| Harbor Zero | 109.3 (36.7) | 169.8 (52.5) | 331.6 (96.5) | 11.6 |
| Blue Hour Field | 89.0 | 151.9 | 211.7 | 6.9 |
| Orbital Dock | 99.1 | 165.2 | 346.3 | 9.1 |

Total across all 57 WebPs is 8.51 MB.

## App integration

1. Import `WALLPAPERS` and append entries to the existing built-in map and picker order under their catalog IDs.
2. Choose the smallest width at least `Math.max(innerWidth, innerHeight * 16 / 9) * devicePixelRatio`, capped at 3840.
3. Use `wall.files[width]` for `bg`, `wall.fg?.[width]` for `fg` and `wall.thumb` for the picker. Keep the background and foreground crop aligned.
4. Overlay an `aria-hidden`, pointer-transparent canvas between the wallpaper and the clock. Call `start(canvas, wall.animated)` only when the app's wallpaper motion setting enables it.
5. Call `stop()` when switching wallpapers or disabling wallpaper motion. The module handles visibility and the system reduced-motion preference.

## Animation measurement

Measured on an AMD Ryzen 5 5500U using headless Chrome 158.0.8127.36. Each sample ran for five seconds at 1440 × 900 with the corresponding static wallpaper visible. The canvas rendered at 432 × 270 and the default 12 fps. The optional `fps` setting is capped at 30 fps. Chrome process CPU is summed across the browser, renderer and other Chrome subprocesses, with 100% representing one logical CPU. Renderer task and script times are from Chrome DevTools Protocol counters.

| Sample | Actual fps | Chrome CPU | Renderer task ms/s | Script ms/s |
| --- | ---: | ---: | ---: | ---: |
| Static wallpaper | 0 | 1.0% | 0.54 | 0.00 |
| Contour Basin grid drift | 12 | 8.2% | 6.44 | 1.30 |
| Blue Hour Field aurora drift | 12 | 7.8% | 7.30 | 2.09 |

Both effects stopped painting when the preview simulated a hidden tab and when Chrome emulated reduced motion. They resumed when the visibility or preference changed back. Calling `stop()` cancelled further painting.
