import { lazy } from 'react';

const RELOAD_STORAGE_KEY = 'stackyr_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15000;

export function isChunkLoadError(err) {
  const msg = String(err?.message || err || '');
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /Unable to preload CSS/i.test(msg) ||
    err?.name === 'ChunkLoadError'
  );
}

export function reloadOnceForStaleAssets() {
  if (typeof window === 'undefined') return false;
  try {
    const now = Date.now();
    const last = Number(sessionStorage.getItem(RELOAD_STORAGE_KEY) || 0);
    if (now - last < RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now));
  } catch {
    // Proceed cleanly even if sessionStorage is unavailable
  }
  window.location.reload();
  return true;
}

/**
 * Wraps React.lazy() so transient mobile network blips retry once and
 * stale post-deploy hashed chunk URLs transparently reload into the latest build.
 */
export function lazyWithRetry(importer) {
  return lazy(async () => {
    try {
      return await importer();
    } catch (firstErr) {
      if (!isChunkLoadError(firstErr)) throw firstErr;

      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        return await importer();
      } catch (secondErr) {
        if (isChunkLoadError(secondErr) && reloadOnceForStaleAssets()) {
          return new Promise(() => {});
        }
        throw secondErr;
      }
    }
  });
}
