// 오프라인에서도 앱 껍데기는 열리게 (API 응답은 캐시하지 않음)
const CACHE = "shell-v1";
const SHELL = ["./", "index.html", "style.css", "tokens.css", "app.js", "api.js", "copy.js", "screens.js", "manifest.json"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
