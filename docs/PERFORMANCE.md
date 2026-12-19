# Performance

Method: headless Chrome 158, 1440×900, fresh profile each run, 5 runs, median. Script: a small CDP harness (not committed; it only reads `performance` entries and `Performance.getMetrics`). Both builds served from localhost, so network time is near zero and the numbers show page work only.

| Median of 5 | Upstream 1.0.1 | This fork (fresh install) |
|---|---|---|
| First contentful paint | 192 ms | 176 ms |
| Clock text first drawn | 250 ms | 215 ms |
| DOMContentLoaded | 290 ms | 237 ms |
| Load event | 667 ms | 456 ms |
| Script time | 43 ms | 64 ms |
| Layout time | 55 ms | 51 ms |
| JS heap | 2.9 MB | 2.3 MB |
| DOM nodes | 704 | 1093 |
| Requests / transferred | 61 / 3.3 MB | 56 / 1.2 MB |
| Event listeners | 209 | 277 |

Read this fairly:

- The fork's fresh install shows Work mode with the Mountains picture (small) and four seeded widgets. Upstream starts in Chill with Dusk (a 1.3 MB picture). That explains the load and transfer gap; it is not a code speed-up.
- Script time is 21 ms higher: widgets, greeting and the premium layer. Nodes and listeners are higher because four widgets are on screen.
- The clock is not held back by any of the new code: it draws from the same first `tick()`; widgets are added 450 ms after boot and are not on the critical path.
- No timers were added besides the existing one-second clock tick. Dock magnification and parallax attach pointer listeners only while enabled, and are removed when switched off. Enhanced motion is the only continuous animation, and it pauses when the tab is hidden.
- Not measured: memory over a long session, GPU cost of `backdrop-filter`, depth inference time (unchanged code path; results are cached in IndexedDB by the existing wallpaper store).
