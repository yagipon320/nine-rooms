// 一度開いたら、電波がなくても遊べるようにする。同じ住所に TEN PAIRS もあるので、消すのは自分の古い版だけ
const CACHE = "nine-rooms-v1";
const FILES = ["./", "./index.html", "./engine.js", "./bank.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("nine-rooms-") && k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
// 電波が弱いとき（3秒待っても返事がない）・エラーの返事のときも、とっておいた分で開く
const old = req => caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true })).then(r => r || (req.mode === "navigate" ? caches.open(CACHE).then(c => c.match("./index.html")) : undefined));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const net = fetch(e.request).then(r => { if (r.ok && r.type === "basic") { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {})); } return r; });
  const slow = new Promise(done => setTimeout(done, 3000));
  e.respondWith(Promise.race([net, slow]).then(async r => r && r.ok ? r : (await old(e.request)) || net).catch(async () => (await old(e.request)) || Response.error()));
});
