/* My Finance · service worker.
 * 1) Avisos push (el servidor solo manda título, texto, enlace interno y etiqueta).
 * 2) Sin conexión: guarda la app (HTML, JS, CSS, iconos) del mismo origen. NUNCA guarda /api ni Supabase:
 *    los datos sin conexión son la copia que la app guarda en el dispositivo y se borra al cerrar sesión. */
const VERSION = "mf-1.2.0";
const SHELL = `${VERSION}-shell`, ASSETS = `${VERSION}-assets`;
const PRECACHE = ["/", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png"];
const MAX_ASSETS = 120;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await Promise.all(PRECACHE.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("mf-") && !k.startsWith(VERSION)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function trim(name) {
  const c = await caches.open(name), keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_ASSETS; i++) await c.delete(keys[i]);
}
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  // Páginas: primero la red (versión nueva); sin red, la última app guardada.
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) { const c = await caches.open(SHELL); await c.put("/", res.clone()); }
        return res;
      } catch {
        return (await caches.match("/", { cacheName: SHELL })) || Response.error();
      }
    })());
    return;
  }
  // Ficheros con hash y recursos fijos: primero la caché.
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/vendor/") || /\.(png|svg|ico|webmanifest|woff2?)$/.test(url.pathname)) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === "basic") {
        const c = await caches.open(ASSETS); await c.put(req, res.clone()); event.waitUntil(trim(ASSETS));
      }
      return res;
    })());
  }
});

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : "" }; }
  const url = typeof d.url === "string" && d.url.startsWith("/") && !d.url.startsWith("//") ? d.url : "/";
  event.waitUntil(self.registration.showNotification(String(d.title || "My Finance").slice(0, 80), {
    body: String(d.body || "").slice(0, 200), tag: String(d.tag || "my-finance").slice(0, 80),
    data: { url }, icon: "/icon-192.png", badge: "/icon-192.png"
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of open) {
      if (c.url.startsWith(self.location.origin)) { await c.focus(); if ("navigate" in c) await c.navigate(url); return; }
    }
    await self.clients.openWindow(url);
  })());
});
