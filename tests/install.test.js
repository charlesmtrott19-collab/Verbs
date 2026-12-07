// v6.19: the app installs to a phone's home screen (manifest, icons) and opens offline (sw.js, network first).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

test("the manifest makes a standalone app with a 192 and a 512 px icon (one maskable)", () => {
  const m = JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));
  assert.equal(m.name, "Verbes"); assert.equal(m.display, "standalone"); assert.equal(m.start_url, "./");
  for (const ic of m.icons) {
    const b = fs.readFileSync(path.join(root, ic.src)), n = Number(ic.sizes.split("x")[0]);
    assert.equal(b.toString("ascii", 1, 4), "PNG", ic.src);
    assert.equal(b.readUInt32BE(16), n, ic.src + " width"); assert.equal(b.readUInt32BE(20), n, ic.src + " height");
  }
  assert.ok(m.icons.some(i => i.purpose === "maskable" && i.sizes === "512x512"));
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  // v6.20: always light, even when the phone is in dark mode.
  assert.match(html, /<meta name="color-scheme" content="only light">/);
  assert.doesNotMatch(html, /prefers-color-scheme/);
});

test("the service worker saves the app's own files, but not audio clips or other sites", () => {
  global.self = { location: { origin: "https://example.github.io" }, addEventListener() {} };
  const { handled, SHELL } = require("../sw.js");
  test.after(() => { delete global.self; });
  for (const f of SHELL) if (f !== "./" && f !== "audio/manifest.json") assert.ok(fs.existsSync(path.join(root, f)), f + " exists");
  for (const s of [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1])) assert.ok(SHELL.includes(s), s + " is saved for offline");
  const req = (url, method) => ({ url: "https://example.github.io/Verbs/" + url, method: method || "GET" });
  assert.equal(handled(req("index.html")), true);
  assert.equal(handled(req("js/app.js")), true);
  assert.equal(handled(req("audio/manifest.json")), true);
  assert.equal(handled(req("audio/marin/abc.mp3")), false, "clips stay in IndexedDB");
  assert.equal(handled(req("index.html", "POST")), false);
  assert.equal(handled({ url: "https://api.github.com/repos/x", method: "GET" }), false, "sync goes straight to GitHub");
});
