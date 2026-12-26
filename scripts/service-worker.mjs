// Runs after "next build". Writes out/sw.js, which keeps a copy of the app's own
// files so it opens without a connection. It never touches personal data: that
// stays encrypted in the browser's database and goes only to GitHub.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const out = new URL("../out/", import.meta.url).pathname;
const base = process.env.BASE_PATH ?? "";

const files = readdirSync(out, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => relative(out, join(f.parentPath, f.name)).split(sep).join("/"))
  .filter((f) => f !== "sw.js" && f !== "index.html" && !f.endsWith(".txt") && !f.startsWith("404") && !f.startsWith("_not-found"))
  .sort();

const hash = createHash("sha256");
for (const f of ["index.html", ...files]) hash.update(f).update(readFileSync(join(out, f)));
const version = hash.digest("hex").slice(0, 12);

writeFileSync(
  join(out, "sw.js"),
  `const CACHE = "app-${version}";
const HOME = ${JSON.stringify(`${base}/`)};
const FILES = ${JSON.stringify([`${base}/`, ...files.map((f) => `${base}/${f}`)])};

// All or nothing: a version is only used once every file of it is here.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))),
  );
});

// Sent from the login screen, where nothing can be lost by reloading.
self.addEventListener("message", (event) => {
  if (event.data === "use-new-version") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith("app-") && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(HOME)) return;
  const key = event.request.mode === "navigate" ? HOME : url.pathname;
  event.respondWith(
    caches.open(CACHE).then((cache) => cache.match(key)).then((hit) => hit ?? fetch(event.request)),
  );
});
`,
);
console.log(`Offline copy: ${files.length + 1} files, version ${version}`);
