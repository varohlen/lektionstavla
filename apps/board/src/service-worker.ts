/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />

/**
 * Keeps a copy of the app in the browser, so the board opens without a network.
 *
 * The page itself always comes from the server when it can be reached. That way
 * a new release shows at once and the visitor count (see `hooks.server.ts`)
 * still sees every opening. The copy is only used when the server cannot answer.
 */
import { build, files, version } from "$service-worker";

const worker = globalThis as unknown as ServiceWorkerGlobalScope;

const CACHE_PREFIX = "lektionstavla-app-";
const CACHE = `${CACHE_PREFIX}${version}`;
const PAGE = "/";
/** On a network that is up but dead, show the copy rather than wait. */
const PAGE_TIMEOUT_MS = 5000;

// Letters no board in Swedish needs. They still load from the server if used.
const assets = [...build, ...files].filter(
  (path) => !/-(cyrillic|greek|vietnamese)(-ext)?-|\.woff$/.test(path),
);
const cachedPaths = new Set(assets);

worker.addEventListener("install", (event) => {
  // The page and its files belong together, so they are stored in one go. A
  // new release waits until no open board uses the old one.
  const page = new Request(PAGE, { cache: "reload" });
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([page, ...assets])));
});

worker.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(CACHE_PREFIX) && key !== CACHE) await caches.delete(key);
      }
      // Requests sent by the browser itself look like ordinary visits. Those
      // sent from here do not, and would not be counted.
      await worker.registration.navigationPreload?.enable();
      // The board that is open now can fetch the rest of its files from here.
      await worker.clients.claim();
    })(),
  );
});

async function getPage(event: FetchEvent): Promise<Response> {
  const cached = await caches.match(PAGE, { cacheName: CACHE });
  const fromServer = (async () => {
    const preloaded = (await event.preloadResponse) as Response | undefined;
    return preloaded ?? fetch(event.request);
  })();
  if (!cached) return fromServer;

  const timeout = new Promise<undefined>((resolve) => setTimeout(resolve, PAGE_TIMEOUT_MS));
  const response = await Promise.race([fromServer.catch(() => undefined), timeout]);
  return response && response.status < 500 ? response : cached;
}

async function getAsset(request: Request): Promise<Response> {
  const cached = await caches.match(request, { cacheName: CACHE });
  return cached ?? fetch(request);
}

worker.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== worker.location.origin) return;

  if (request.mode === "navigate") {
    if (url.pathname === PAGE) event.respondWith(getPage(event));
  } else if (cachedPaths.has(url.pathname)) {
    event.respondWith(getAsset(request));
  }
});
