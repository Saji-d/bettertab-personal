// Optional permissions: BetterTab asks only when you switch a feature on, and only for what it needs.
// Outside an extension (local preview) everything counts as granted so the page still works.
const api = globalThis.chrome?.permissions;

/** Origins each optional feature needs. */
export const FEATURE_ORIGINS = {
  gmail: ['https://mail.google.com/*'],
  prime: ['*://*.primevideo.com/*', '*://*.amazon.in/gp/video/*', '*://*.amazon.com/gp/video/*', '*://*.amazon.co.uk/gp/video/*', '*://*.amazon.de/gp/video/*', '*://*.amazon.ca/gp/video/*', '*://*.amazon.com.au/gp/video/*', '*://*.amazon.com.mx/gp/video/*', '*://*.amazon.co.jp/gp/video/*', '*://*.amazon.fr/gp/video/*', '*://*.amazon.es/gp/video/*', '*://*.amazon.it/gp/video/*'],
  netflix: ['*://www.netflix.com/*'],
  hotstar: ['*://*.hotstar.com/*', '*://*.jiohotstar.com/*'],
  sites: ['https://*/*', 'http://*/*'], // finding icons and names for any link you add
};

export const has = async (req) => (api ? api.contains(req).catch(() => false) : true);

/** Ask for permissions. Must run from a click. Resolves true only if granted. */
export async function request(req) {
  if (!api) return true;
  try { return await api.request(req); } catch { return false; }
}
export const hasOrigins = (origins) => has({ origins });
export const requestOrigins = (origins, permissions = []) => request(permissions.length ? { origins, permissions } : { origins });
export const revokeOrigins = (origins) => (api ? api.remove({ origins }).catch(() => false) : Promise.resolve(true));
