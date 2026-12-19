// App icons bundled with the extension (assets/apps). Shortcuts to these sites use them, so adding
// or showing the dock makes no icon request at all. Glyphs: Simple Icons (CC0), see assets/apps/LICENSE.txt.
const BY_HOST = [
  [/(^|\.)claude\.ai$/, 'claude'], [/(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/, 'chatgpt'], [/(^|\.)github\.com$/, 'github'],
  [/^mail\.google\.com$/, 'gmail'], [/^drive\.google\.com$/, 'drive'], [/(^|\.)figma\.com$/, 'figma'],
  [/(^|\.)slack\.com$/, 'slack'], [/(^|\.)linkedin\.com$/, 'linkedin'], [/(^|\.)youtube\.com$/, 'youtube'],
  [/^calendar\.google\.com$/, 'calendar'], [/^open\.spotify\.com$/, 'spotify'], [/(^|\.)netflix\.com$/, 'netflix'],
  [/(^|\.)primevideo\.com$/, 'prime'], [/(^|\.)perplexity\.ai$/, 'perplexity'],
];
export function localIconFor(url) {
  try {
    const h = new URL(url).hostname.toLowerCase();
    const hit = BY_HOST.find(([re]) => re.test(h));
    return hit ? `assets/apps/${hit[1]}.svg` : null;
  } catch { return null; }
}
export const localIcon = (url) => { const src = localIconFor(url); return src ? { kind: 'local', src, source: 'custom' } : null; };
