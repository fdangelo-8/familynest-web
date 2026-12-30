/**
 * Source of the service worker `/sw.js` (#148, F7a). It is served by a route
 * so that every build has its own `version`: the browser then installs the new
 * worker, which downloads the offline page again and drops the old caches.
 *
 * Rules (issue #148, point 4), to keep when F8 (#508) adds the push here:
 * - only the offline page and the static files it needs are kept, all asked
 *   without cookies; never the HTML of a page, nothing of `/auth/`, `/api/`,
 *   `/desideri/` or of Supabase, nothing that is not a GET;
 * - a navigation always goes to the network: the offline page is the answer
 *   only when the network is missing, at the same address;
 * - requests it does not answer are left to the browser (`return`).
 */

import { OFFLINE_PATH } from "@/lib/pwa";

export const SERVICE_WORKER_PATH = "/sw.js";
export const CACHE_PREFIX = "fn-shell-";

/** Static files kept besides those the offline page asks for. */
const EXTRA_FILES = ["/favicon.ico"];

export function serviceWorkerSource(version: string): string {
  const config = JSON.stringify({
    prefix: CACHE_PREFIX,
    cache: `${CACHE_PREFIX}${version}`,
    offline: OFFLINE_PATH,
    extra: EXTRA_FILES,
  });
  return `"use strict";
const CONFIG = ${config};
const STATIC = "/_next/static/";
const PRIVATE = ["/api/", "/auth/", "/desideri/"];

function get(url) {
  return fetch(url, { credentials: "omit", cache: "reload" }).then((response) => {
    if (!response.ok) throw new Error("not found: " + url);
    return response;
  });
}

async function precache() {
  const cache = await caches.open(CONFIG.cache);
  const page = await get(CONFIG.offline);
  const html = await page.clone().text();
  await cache.put(CONFIG.offline, page);

  const files = new Set(CONFIG.extra);
  for (const match of html.matchAll(/\\/_next\\/static\\/[^"'\\s\\\\()<>]+/g)) {
    files.add(match[0]);
  }
  // The fonts and images the style sheets ask for.
  const sheets = [...files].filter((file) => file.split("?")[0].endsWith(".css"));
  for (const sheet of sheets) {
    const response = await get(sheet);
    const css = await response.clone().text();
    await cache.put(sheet, response);
    files.delete(sheet);
    for (const match of css.matchAll(/url\\(\\s*["']?([^"')]+)["']?\\s*\\)/g)) {
      if (match[1].startsWith("data:") || match[1].startsWith("#")) continue;
      const url = new URL(match[1], new URL(sheet, self.location.origin));
      if (url.origin === self.location.origin && url.pathname.startsWith(STATIC)) {
        files.add(url.pathname + url.search);
      }
    }
  }
  await Promise.all(
    [...files].map(async (file) => cache.put(file, await get(file))),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CONFIG.prefix) && key !== CONFIG.cache)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function fromCache(key) {
  const cache = await caches.open(CONFIG.cache);
  return cache.match(key, { ignoreVary: true });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (PRIVATE.some((prefix) => url.pathname.startsWith(prefix))) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async (error) => {
        const offline = await fromCache(CONFIG.offline);
        if (offline) return offline;
        throw error;
      }),
    );
    return;
  }

  if (url.pathname.startsWith(STATIC) || CONFIG.extra.includes(url.pathname)) {
    event.respondWith(
      fromCache(request).then((cached) => cached || fetch(request)),
    );
  }
});
`;
}
