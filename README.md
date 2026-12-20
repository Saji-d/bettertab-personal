<div align="center">
  <img src="assets/banner.svg" alt="BetterTab Personal banner" width="100%">

  <p><code>My own dark, quiet new tab for Chrome: a clock, one wide search bar, a dock and only the widgets I actually use</code></p>

  <p>
    <a href="https://github.com/Saji-d/bettertab-personal"><img src="https://img.shields.io/badge/SOURCE-Saji--d%2Fbettertab--personal-8b7cf6?style=for-the-badge&logo=github&logoColor=8b7cf6&labelColor=0B0E1A" alt="Source code"></a>
    <img src="https://img.shields.io/badge/TESTS-79_PASSING-34d399?style=for-the-badge&labelColor=0B0E1A" alt="79 tests passing">
    <img src="https://img.shields.io/badge/STATUS-DAILY_DRIVER-fbbf24?style=for-the-badge&labelColor=0B0E1A" alt="Status: daily driver">
    <img src="https://img.shields.io/badge/LICENSE-MIT-8b7cf6?style=for-the-badge&labelColor=0B0E1A" alt="MIT license">
  </p>

  <p>
    <img src="https://img.shields.io/badge/JavaScript-0B0E1A?style=flat-square&logo=javascript&logoColor=8b7cf6" alt="JavaScript">
    <img src="https://img.shields.io/badge/HTML5-0B0E1A?style=flat-square&logo=html5&logoColor=8b7cf6" alt="HTML5">
    <img src="https://img.shields.io/badge/CSS3-0B0E1A?style=flat-square&logo=css3&logoColor=8b7cf6" alt="CSS3">
    <img src="https://img.shields.io/badge/Chrome_MV3-0B0E1A?style=flat-square&logo=googlechrome&logoColor=8b7cf6" alt="Chrome Manifest V3">
    <img src="https://img.shields.io/badge/ONNX_Runtime_Web-0B0E1A?style=flat-square&logo=onnx&logoColor=8b7cf6" alt="ONNX Runtime Web">
    <img src="https://img.shields.io/badge/Node_test_runner-0B0E1A?style=flat-square&logo=nodedotjs&logoColor=8b7cf6" alt="Node test runner">
  </p>

  <p>
    <a href="#-overview">Overview</a> · <a href="#-highlights">Highlights</a> · <a href="#-preview">Preview</a> · <a href="#-architecture">Architecture</a> · <a href="#-privacy-and-permissions">Privacy</a> · <a href="#-tech-stack">Tech Stack</a> · <a href="#-getting-started">Getting Started</a> · <a href="#-project-structure">Structure</a>
  </p>

  <p><sub>A personal fork by Sajidur Rahman Sajid. Original project by Rahul Codes.</sub></p>
</div>

<img src="assets/divider.svg" alt="" width="100%">

## ◈ Overview

BetterTab Personal is my daily new tab page. It started as a fork of [BetterTab](https://github.com/rahul-codes-insta/better-tab) by Rahul Codes, a good extension with a depth-aware clock that sits behind the subject of the wallpaper. I kept that engine and rebuilt most of what surrounds it for how I work: a full-stack developer, a few companies, a few time zones, and a lot of tabs.

I wanted three things. A page that is calm to look at. Search and shortcuts that never get in the way. And no extension that can read every site I visit just because it replaces the new tab.

- **What it is:** a Chrome Manifest V3 extension in plain HTML, CSS and JavaScript. No framework, no build step, no backend.
- **What changed:** layout, look, search, dock, widgets, wallpapers, a command palette, a Focus mode and a much tighter permission model.
- **Honest scope:** I load it unpacked on my own machine. It is not on the Chrome Web Store, and it is tuned to my setup (Work and Chill modes, Dhaka, Sydney and New York clocks). Treat it as a starting point you can fork.

<img src="assets/divider.svg" alt="" width="100%">

## ◈ Highlights

<table>
<tr>
<td width="33%" valign="top"><b>Wide universal search</b><br>One 670px bar for apps and the web. <code>/g</code> Google, <code>/c</code> Claude, <code>/ai</code> ChatGPT, <code>/gh</code> GitHub, <code>/p</code> Perplexity, plus URL detection. Nothing is ever submitted for me.</td>
<td width="33%" valign="top"><b>Command palette</b><br>Alt+K opens a Raycast-style palette for apps, projects, snippets, settings, modes, developer tools and inline calculations, with favourites and recents.</td>
<td width="33%" valign="top"><b>Layouts that stay put</b><br>Edit, lock or reset the layout per mode. Positions are saved separately from the rest of the state, so a second tab can no longer put a widget back.</td>
</tr>
<tr>
<td valign="top"><b>Work, Chill and Focus</b><br>Each mode has its own wallpaper, dock, widgets, clock and motion. Focus shows one task and a timer, hides entertainment shortcuts and exits in one click.</td>
<td valign="top"><b>22 wallpapers</b><br>Dark original scenes at 1080p, 1440p and 4K, with depth cut-outs on several, two optional animated backgrounds and the old mountain photos kept.</td>
<td valign="top"><b>A dock that behaves</b><br>Brand-coloured icons on one tile style, transform-only magnification, auto-hide, keyboard navigation and labels that never hide behind the search bar.</td>
</tr>
<tr>
<td valign="top"><b>Widget library</b><br>Only the basics load by default. Projects, Work hours, Snippets, Developer toolbox, Meetings and Focus task are switched on when I want them and loaded on first use.</td>
<td valign="top"><b>GitHub widget</b><br>Real contribution graph and recent public activity without signing in. Optional token for open pull requests and assigned issues, badged as signed-in data.</td>
<td valign="top"><b>Local by default</b><br>Notes, snippets, projects and hours live in <code>chrome.storage.local</code>. No analytics, no telemetry, no remote code, and updates never replace files by themselves.</td>
</tr>
</table>

<details>
<summary><b>The extra widgets in detail</b></summary>

| Widget | What it does |
| :--- | :--- |
| Projects | Name, icon and links per project (GitHub, Figma, staging, production, docs, tasks). Starts with empty examples, so no invented URLs. |
| Work hours | Per-company and per-project timer and manual entries, daily, weekly and monthly totals against targets I set, editable history and CSV export. |
| Snippets and prompts | Terminal commands, SQL, code and prompts with tags, favourites, search, one-click copy and JSON import and export. Warns before saving anything that looks like a secret. |
| Developer toolbox | JSON formatter, UUID, Base64, URL encode, Unix time, HEX/RGB/HSL, text case and a line diff. Everything runs locally. |
| Meetings | Upcoming meetings with a countdown, shown in local, Dhaka, Sydney and New York time. |

</details>

<img src="assets/divider.svg" alt="" width="100%">

## ◈ Preview

<div align="center">
<img src="docs/screenshots/preview-1920.png" alt="BetterTab Personal in Work mode at 1920 by 1080" width="100%">
</div>

Captured from the real unpacked extension in headless Chrome at 1920×1080 on a fresh profile. Before and after shots, the settings panel and the ultrawide layout are in [`docs/screenshots/`](docs/screenshots/).

<img src="assets/divider.svg" alt="" width="100%">

## ◈ Architecture

Plain ES modules loaded by one page. A small `js/store.js` wraps `chrome.storage.local`, and everything optional is imported only when it is first needed.

```mermaid
flowchart TD
  H["newtab.html<br/>styles.css + premium.css"] --> A["app.js<br/>state, modes, settings"]
  A --> S["store.js<br/>chrome.storage.local"]
  A --> L["layout.js<br/>per-mode widget positions"]
  A --> W["widgets.js, widgets-more.js<br/>core widgets"]
  A -.->|"first use only"| P["palette.js"]
  A -.->|"first use only"| X["toolbox, snippets, hours,<br/>projects, focus"]
  A --> D["wallpaper engine<br/>engine.js, ONNX depth"]
  B["background.js<br/>optional site scripts"] --> M["perms.js<br/>optional permissions"]
```

- **Layout is its own store.** Widget positions are saved per mode under a separate key, as fractions of the viewport. A resize only computes a view and never writes back, and two tabs merge by widget id. The cause of the old "widget jumps back" bug is written up in [`docs/LAYOUT.md`](docs/LAYOUT.md).
- **Modes are independent.** Work, Chill and the optional Focus each keep their own wallpaper, dock, widgets, clock and motion settings.
- **Depth wallpapers still work.** The ONNX depth model runs in the extension's own page, and the clock is drawn between the background and the cut-out foreground.

<img src="assets/divider.svg" alt="" width="100%">

## ◈ Privacy and permissions

The upstream extension asked for access to every site at install. This fork does not.

| | Upstream | This fork |
| :--- | :--- | :--- |
| Install-time site access | All sites | `github.com` and `api.github.com` only |
| Streaming-site scripts | Declared at install | Registered only after I allow each site |
| Geolocation, sign-in, request rules | Required | Optional, asked for when I use the feature |
| Self-update | Can replace its own files | Off. Merging upstream is a manual git step |
| Extra Content Security Policy | Basic | `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'` |

Every outside request, what it sends and whether it is on by default is listed in [`docs/PRIVACY.md`](docs/PRIVACY.md). Chrome's own "Customize Chrome" footer on the new tab is Chrome's, not mine, and [`docs/CHROME-FOOTER.md`](docs/CHROME-FOOTER.md) explains how to hide it.

<img src="assets/divider.svg" alt="" width="100%">

## ◈ Tech Stack

| Layer | Technologies | Purpose |
|---|---|---|
| Platform | Chrome Manifest V3 | New tab override, service worker, optional permissions |
| Language | JavaScript (ES modules), HTML, CSS | No framework and no build step |
| Design | CSS custom properties in `premium.css` | One token set for glass, spacing, accent and motion |
| Storage | `chrome.storage.local`, IndexedDB | Settings and layouts, and large wallpaper and depth data |
| Depth effect | ONNX Runtime Web (WASM) | On-device depth maps for the clock-behind-subject look |
| Wallpapers | Procedural Canvas renders to WebP | Original scenes at 1080p, 1440p and 4K |
| Data | GitHub REST and GraphQL, Open-Meteo | Contributions and activity, weather |
| Testing | Node's built-in test runner, headless Chrome with CDP | Pure logic tests, plus real extension loads |

<img src="assets/divider.svg" alt="" width="100%">

## ◈ Getting Started

### Load it in Chrome

1. Clone the repo.

```bash
git clone https://github.com/Saji-d/bettertab-personal.git
cd bettertab-personal
```

2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.
4. Open a new tab.

After pulling changes, press **↻** on the extension card and open a new tab. If you already run another BetterTab, remove or disable it first, because two extensions cannot both own the new tab.

### Run the tests

```bash
node --test tests/    # 79 tests, no install step
```

They cover search parsing, the GitHub data layer, widget layout maths, the work-hours and snippet logic, the wallpaper catalog and the updater safety rules. Real extension loads, drag persistence across reloads and a second tab were checked with headless Chrome. What I could not check is written down in [`docs/TESTING.md`](docs/TESTING.md), including signed-in GitHub data and Google Calendar import, which needs your own OAuth client ID.

### Take upstream changes

```bash
git remote add upstream https://github.com/rahul-codes-insta/better-tab
git fetch upstream
git merge upstream/main
```

The conflict hot spots and the checks to run afterwards are in [`docs/UPSTREAM-MERGE.md`](docs/UPSTREAM-MERGE.md).

<img src="assets/divider.svg" alt="" width="100%">

## ◈ Project Structure

<details>
<summary>Open the folder map</summary>

```text
manifest.json            # MV3 manifest, narrow permissions, strict CSP
newtab.html              # the new tab page
styles.css               # original upstream styles
premium.css              # design tokens and the personal look on top
css/features.css         # styles for the lazy-loaded feature panels
js/
├── app.js               # state, modes, settings, boot
├── layout.js            # per-mode widget layout, edit and lock
├── widgets*.js          # clock, to-do, notes, calendar, GitHub, weather
├── palette.js           # Alt+K command palette
├── search*.js           # search UI and the pure parsing rules
├── toolbox.js, snippets.js, hours.js, projects.js, focus.js   # optional, loaded on demand
├── wallpapers-catalog.js, anim-bg.js, engine.js               # wallpapers and depth
└── perms.js, background.js                                    # optional permissions
assets/apps/             # bundled app icons (Simple Icons, CC0, in brand colours)
assets/walls/            # original wallpapers, three sizes each
tools/walls/             # the generator that renders them
tests/                   # node --test suites
docs/                    # layout, privacy, performance, testing, wallpapers, features
```

</details>

<img src="assets/divider.svg" alt="" width="100%">

## ◈ Credits and Author

BetterTab is by [Rahul Codes](https://github.com/rahul-codes-insta/better-tab) and is MIT licensed, so this fork keeps that licence and the original notice. The original README is kept in [`docs/UPSTREAM-README.md`](docs/UPSTREAM-README.md). App glyphs come from [Simple Icons](https://simpleicons.org) (CC0), and each logo belongs to its owner. The new wallpapers are original and generated by the scripts in `tools/walls`, with sources noted in [`docs/WALLPAPERS.md`](docs/WALLPAPERS.md).

**Sajidur Rahman Sajid**: Full-Stack Developer and AI engineer from Dhaka.<br>
BSc in CSE at American International University-Bangladesh (AIUB).

<p>
  <a href="https://www.sajidur.me"><img src="https://img.shields.io/badge/Portfolio-0B0E1A?style=flat-square&logo=googlechrome&logoColor=9B8CFA" alt="Portfolio"></a>
  <a href="https://www.linkedin.com/in/sajidur-rahman-sajid/"><img src="https://img.shields.io/badge/LinkedIn-0B0E1A?style=flat-square&logo=linkedin&logoColor=8B7CF6" alt="LinkedIn"></a>
  <a href="https://github.com/Saji-d"><img src="https://img.shields.io/badge/GitHub-0B0E1A?style=flat-square&logo=github&logoColor=EEF0FA" alt="GitHub"></a>
  <a href="mailto:sajid.stem@gmail.com"><img src="https://img.shields.io/badge/Email-0B0E1A?style=flat-square&logo=gmail&logoColor=9B8CFA" alt="Email"></a>
</p>

<sub>Released under the MIT licence, the same as the project it is forked from.</sub>
