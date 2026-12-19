// Search rules with no DOM in them, so they can be tested: services, /prefixes, URL detection.
//
// Query-prefilled links (what each service does with ?q=):
//   Google, GitHub, Perplexity, DuckDuckGo, YouTube...  documented search URLs: they run the search.
//   Claude   claude.ai/new?q=     fills the prompt box; it is not documented for the website, so it
//                                 can change. Ctrl/⌘+Enter copies your text and opens claude.ai instead.
//   ChatGPT  chatgpt.com/?q=      fills the prompt box; undocumented, and OpenAI blocks auto-sending
//                                 from outside links. Ctrl/⌘+Enter is the same copy-and-open fallback.
//   Gemini   no prefill link      the text is copied first, then gemini.google.com opens.
// BetterTab never presses Send, reads a conversation or runs code on those sites.

const q = (u) => (s) => u.replace('%s', s);

export const ENGINES = [
  { id: 'google', prefix: 'g', ph: 'Search Google or jump to an app', name: 'Google', host: 'google.com', home: 'https://www.google.com/', url: q('https://www.google.com/search?q=%s') },
  { id: 'claude', prefix: 'c', ai: true, prefill: 'unofficial', ph: 'Ask Claude anything or open an app', name: 'Claude', host: 'claude.ai', home: 'https://claude.ai/new', url: q('https://claude.ai/new?q=%s') },
  { id: 'chatgpt', prefix: 'ai', ai: true, prefill: 'unofficial', ph: 'Ask ChatGPT anything or open an app', name: 'ChatGPT', host: 'chatgpt.com', home: 'https://chatgpt.com/', url: q('https://chatgpt.com/?q=%s') },
  { id: 'perplexity', prefix: 'p', ai: true, ph: 'Ask Perplexity or open an app', name: 'Perplexity', host: 'perplexity.ai', home: 'https://www.perplexity.ai/', url: q('https://www.perplexity.ai/search?q=%s') },
  { id: 'github', prefix: 'gh', ph: 'Find code on GitHub or open an app', name: 'GitHub', host: 'github.com', home: 'https://github.com/', url: q('https://github.com/search?q=%s') },
  { id: 'gemini', ai: true, copy: true, ph: 'Ask Gemini anything or open an app', name: 'Gemini', host: 'gemini.google.com', home: 'https://gemini.google.com/app', url: q('https://gemini.google.com/app?q=%s') },
  { id: 'youtube', ph: 'Find a video or open an app', name: 'YouTube', host: 'youtube.com', home: 'https://www.youtube.com/', url: q('https://www.youtube.com/results?search_query=%s') },
  { id: 'duckduckgo', ph: 'Search privately or jump to an app', name: 'DuckDuckGo', host: 'duckduckgo.com', home: 'https://duckduckgo.com/', url: q('https://duckduckgo.com/?q=%s') },
  { id: 'bing', ph: 'Search Bing or jump to an app', name: 'Bing', host: 'bing.com', home: 'https://www.bing.com/', url: q('https://www.bing.com/search?q=%s') },
  { id: 'yahoo', ph: 'Search Yahoo or jump to an app', name: 'Yahoo', host: 'yahoo.com', home: 'https://search.yahoo.com/', url: q('https://search.yahoo.com/search?p=%s') },
  { id: 'brave', ph: 'Search Brave or jump to an app', name: 'Brave Search', host: 'search.brave.com', home: 'https://search.brave.com/', url: q('https://search.brave.com/search?q=%s') },
  { id: 'wikipedia', ph: 'Look something up or open an app', name: 'Wikipedia', host: 'wikipedia.org', home: 'https://en.wikipedia.org/', url: q('https://en.wikipedia.org/w/index.php?search=%s') },
  { id: 'maps', ph: 'Find a place or open an app', name: 'Google Maps', host: 'maps.google.com', home: 'https://www.google.com/maps', url: q('https://www.google.com/maps/search/%s') },
  { id: 'amazon', ph: 'Shop Amazon or open an app', name: 'Amazon', host: 'amazon.in', home: 'https://www.amazon.in/', url: q('https://www.amazon.in/s?k=%s') },
  { id: 'reddit', ph: 'Search Reddit or open an app', name: 'Reddit', host: 'reddit.com', home: 'https://www.reddit.com/', url: q('https://www.reddit.com/search/?q=%s') },
];

export const engineById = (id) => ENGINES.find((e) => e.id === id) || ENGINES[0];
export const PREFIXES = Object.fromEntries(ENGINES.filter((e) => e.prefix).map((e) => [e.prefix, e.id]));

/** "/c explain closures" → { engine: 'claude', query: 'explain closures' }. Only whole prefixes followed by a space. */
export function parsePrefix(raw) {
  const m = /^\/([a-z]{1,3})\s+([\s\S]*)$/i.exec(String(raw || ''));
  const id = m && PREFIXES[m[1].toLowerCase()];
  return id ? { engine: id, query: m[2] } : null;
}

const GTLD = new Set('com org net io dev app ai co edu gov mil int info biz me xyz tech cloud site online store blog page news wiki tv fm so sh to gg ly im is it de uk fr nl se no fi dk es pt pl ru jp cn kr in au ca nz br mx ar ch at be ie za bd sg hk tw id my th vn ph tr gr cz hu ro ua il ae sa eu'.split(' '));
/** A link you typed, made safe to open: http(s) only. Anything else (javascript:, data:, a file name) is not a link. */
export function asUrl(raw) {
  const s = String(raw || '').trim();
  if (!s || /\s/.test(s) || s.length > 2048) return null;
  try {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
      const u = new URL(s);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
    }
    if (/^(localhost|(\d{1,3}\.){3}\d{1,3})(:\d{1,5})?([/?#]\S*)?$/i.test(s)) return new URL('http://' + s).href;
    const m = /^((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+([a-z]{2,24}))(:\d{1,5})?([/?#]\S*)?$/i.exec(s);
    if (m && GTLD.has(m[2].toLowerCase())) return new URL('https://' + s).href;
  } catch { /* not a link */ }
  return null;
}

export const searchUrl = (engine, text) => engine.url(encodeURIComponent(text));
