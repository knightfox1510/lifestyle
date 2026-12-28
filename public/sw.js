/* Daybeat service worker: app shell + offline fallback.
 * - Static build assets, icons and 3D models: cache-first (hashed or versioned names).
 * - Page navigations: network-first, falling back to the last cached copy,
 *   then to /offline. Pages are cached per device and wiped on sign-out.
 *   On a slow connection (no answer in 1.5 s) the last copy shows at once;
 *   when the fresh page arrives it's cached and the open page is told to refresh.
 * - API, auth and Supabase calls are never cached.
 */
const VERSION = "v9";
const SHELL_CACHE = `shell-${VERSION}`;
const PAGE_CACHE = `pages-${VERSION}`;
// Files shared into the app (Android share sheet), picked up by /dining/share.
const SHARE_CACHE = "share-inbox";
const SHELL = ["/offline", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon.svg"];

// A new version waits until the user taps "Reload" on the update banner (or
// all tabs close), so the page never reloads under someone mid-entry.
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL_CACHE, PAGE_CACHE, SHARE_CACHE].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "clear-user-data") {
    event.waitUntil(Promise.all([caches.delete(PAGE_CACHE), caches.delete(SHARE_CACHE)]));
  }
});

async function receiveShare(request) {
  const form = await request.formData();
  const files = form.getAll("photos").filter((f) => f && typeof f !== "string").slice(0, 6);
  await caches.delete(SHARE_CACHE);
  const cache = await caches.open(SHARE_CACHE);
  await Promise.all(
    files.map((f, i) =>
      cache.put(`/share-inbox/${i}`, new Response(f, { headers: { "Content-Type": f.type || "image/jpeg", "X-File-Name": encodeURIComponent(f.name || `shared-${i}.jpg`) } })),
    ),
  );
  return Response.redirect(`/dining/share?files=${files.length}`, 303);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const shareUrl = new URL(req.url);
  if (req.method === "POST" && shareUrl.origin === self.location.origin && shareUrl.pathname === "/dining/share") {
    event.respondWith(receiveShare(req).catch(() => Response.redirect("/dining/share?files=0", 303)));
    return;
  }
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/models/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // The workout screen is never kept: an old copy would show the wrong day and the wrong numbers.
  if (req.mode === "navigate" && url.pathname.startsWith("/my-body/workout")) {
    event.respondWith(fetch(req).catch(async () => (await caches.match("/offline")) || Response.error()));
    return;
  }

  if (req.mode === "navigate") {
    const network = fetch(req).then((res) => {
      if (res.ok && !res.redirected && url.pathname !== "/login") {
        const copy = res.clone();
        caches.open(PAGE_CACHE).then((c) => c.put(req, copy));
      }
      return res;
    });
    event.respondWith(
      (async () => {
        const cached = await caches.match(req);
        if (!cached) return network.catch(async () => (await caches.match("/offline")) || Response.error());
        let slow = false;
        const timer = new Promise((resolve) => setTimeout(() => { slow = true; resolve(null); }, 1500));
        const first = await Promise.race([network.catch(() => null), timer]);
        if (first) return first;
        if (!slow) return cached; // the network failed: offline copy
        // Slow: show the last copy now, and tell the page when the fresh one is in.
        event.waitUntil(
          network
            .then(async (res) => {
              if (!res.ok) return;
              for (let i = 0; i < 10; i++) {
                const client = event.resultingClientId ? await self.clients.get(event.resultingClientId) : null;
                if (client) return client.postMessage({ type: "page-fresh" });
                await new Promise((r) => setTimeout(r, 300));
              }
            })
            .catch(() => {}),
        );
        return cached;
      })(),
    );
  }
});

// ------------------------------------------------------------ push --------
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Daybeat", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Daybeat", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: data.tag,
      actions: Array.isArray(data.actions) ? data.actions.slice(0, 2) : [],
      data: { url: data.url || "/", ...(data.data && typeof data.data === "object" ? data.data : {}) },
    }),
  );
});

// "+250 ml" on a water reminder: log it without opening the app.
async function logWaterFromNotification(ml) {
  try {
    const res = await fetch("/api/water/log", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ ml }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "failed");
    await self.registration.showNotification(body.title || "💧 +" + ml + " ml", { body: body.message || "", icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", tag: "water-logged", data: { url: "/food" } });
  } catch {
    await self.clients.openWindow("/food?water=1");
  }
}

// "Taken" on a medicine reminder: log the dose without opening the app.
async function logDoseFromNotification(d) {
  try {
    // A family heads-up carries the owner and every late medicine at that time; your own reminder, one medicine.
    const payload = d.ownerId ? { ownerId: d.ownerId, medicineIds: String(d.medicineIds || "").split(",").filter(Boolean), time: d.time, date: d.date } : { medicineId: d.medicineId, time: d.time, date: d.date };
    const res = await fetch("/api/quick/dose", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "failed");
    await self.registration.showNotification(body.title || "💊 Logged", { body: body.message || "", icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", tag: "dose-logged", data: { url: "/medicines" } });
  } catch {
    await self.clients.openWindow("/medicines");
  }
}

function openUrl(url) {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
    for (const w of wins) {
      if (w.url.startsWith(self.location.origin) && "focus" in w) {
        w.navigate(url);
        return w.focus();
      }
    }
    return self.clients.openWindow(url);
  });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "water-250") {
    event.waitUntil(logWaterFromNotification(250));
    return;
  }
  if (event.action === "dose-taken") {
    event.waitUntil(logDoseFromNotification(event.notification.data || {}));
    return;
  }
  // "Say it" on a meal reminder: open the quick log, already listening.
  if (event.action === "say-it") {
    event.waitUntil(openUrl(new URL("/log?say=1", self.location.origin).href));
    return;
  }
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if (w.url.startsWith(self.location.origin) && "focus" in w) {
          w.navigate(url);
          return w.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

// The page asks a freshly installed version to take over ("Reload" on the update banner).
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});
