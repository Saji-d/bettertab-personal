# Widget layout

Open **Layout → Edit Layout** to reveal the widget handles. Drag a handle or focus it and use the arrow keys. **Snap to grid** changes how drops are placed. In either mode the placement preview stays inside the usable area and avoids other widgets, the clock, date, and search. **Lock layout** disables editing in that mode. **Reset layout** asks for confirmation before clearing positions for that mode and leaves widget content intact.

## What caused the overlap and the jump

At 1280×720 on commit `deb6c64`, GitHub's left edge was at x=914.67 and the clock's right edge was at x=945.06. Their rectangles overlapped by 30.39 CSS pixels. `seedDefaultWidgets` passed an edge and a row to `widgets.add`. The old grid searched for free numbered cells using widget occupancy and the toolbar and dock bounds. The clock and search had no representation in that placement model.

The old grid renderer treated `gx/gy` as both the saved position and the current fit. It could choose new cells during resize or render, write those cells back, and schedule a whole-state save. `x/y` was a separate set of coordinates used by free mode and was refreshed on drop but could lag behind repacked cells. Settings swaps could change which representation the renderer picked. Grid calculations also included screen space and scroll offset, while the drag was measured in viewport pixels.

The CDP drag moved GitHub from (914.67, 77.09) to the center of the page. A second preview tab then saved an earlier snapshot of `state` while changing an unrelated setting, restoring GitHub to (914.67, 77.09). That reproduces the cross-tab jump. The blanket `selfWrite` interval in app settings could also ignore a legitimate event from the other tab. The extension layout now has its own writer identity and storage subscription.

## Positions and migration

- Each mode uses `layout:v1:<encoded mode id>` in `chrome.storage.local`. Positions are fractions of the viewport and keyed by widget ID. Lock and snap preferences are per mode, including when other settings are shared. Backups include these layout records.
- A drop merges its widget into the latest record under a Chrome Web Lock. Different widget edits survive concurrent writes. For the same widget the later explicit move wins. A reset clears earlier positions for the current mode and blocks an earlier delayed write from restoring them.
- Old normalized `x/y` values are read directly. Older grid-only positions are interpreted with the legacy grid sizing and converted once on a desktop viewport. Old records lack their original viewport dimensions and scroll offset, so grid-only conversion approximates coordinates from the first desktop viewport. A protected or otherwise occupied position temporarily reflows without overwriting the preferred coordinates.
- Work's starter widgets use side preferences and the same placement rules as later widgets. The first save stores the entire starter list with the rest of the new profile. Widget IDs are stable across simultaneous first opens.
- Window resizing only computes a view. Widgets that cannot fit can be opened from **Layout → Show widgets**. At 720px wide or less, or below 480px high, the shelf shows all widgets on request and editing is paused. Returning to a larger window restores legal saved positions. Clock entrance animation is excluded from the layout measurement so a reload cannot leave a placement calculated against the moving clock.

## Verification

Chrome ran headless with a clean profile and two local HTTP previews. The baseline was served from a Git archive of `deb6c64`; the revised version came from the working tree. CDP blocked HTTPS requests. Preview mode uses the existing `localStorage` fallback, so this run exercises the app and cross-tab logic without the installed profile's data or a real extension storage session.

Evidence is in `/tmp/bettertab-layout-evidence/`. The original snapshots are `before-1280x720.png`, `before-drag-moved.png`, and `before-drag-reverted.png`. The revised snapshots are `after-1280x720.png`, `after-1366x768.png`, `after-1440x900.png`, `after-1920x1080.png`, `after-2560x1440.png`, `after-3440x1440.png`, `after-edit-1440x900.png`, and `after-widget-shelf-480x800.png`. Screenshots use a generic greeting.

The scripts are `before.mjs`, `after.mjs`, and `restart.mjs` with `cdp.mjs`. Run them using Node with its built-in WebSocket, Chrome's debugger on port 9331, and HTTP previews on 8831 (baseline) and 8832 (revised). The checks compare fresh default rectangles at all six sizes, one snapped drag, ten free-mode drags with reloads and exact coordinate comparisons, narrow-to-desktop restoration, concurrent edits of different widgets, and the last move winning for the same widget across two tabs. The Work–Chill–Work round trip, persisted lock, and confirmed reset passed. Restarting Chrome with the same test profile restored the exact saved coordinate (627.578125, 508). The logs are `before.log`, `after.log`, `restart.log`, and `unit-tests.log`.
