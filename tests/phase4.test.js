// Overhaul Phase 4 (v6.18): redesign. First-run Today, the card's mode chip, Library filter chips, empty search and
// the verb page's tense chips.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./lib/load-app");
const sleep = ms => new Promise(r => setTimeout(r, ms));

test("first run: Today explains the method and offers one Start button, without the week strip", async () => {
  const app = await loadApp();
  try {
    const d = app.window.document;
    assert.equal(d.querySelectorAll("#todayBody .steps li").length, 3);
    assert.equal(d.querySelector("#todayBody .hero [data-sec]").textContent, "Start your first session");
    assert.equal(d.querySelector("#todayBody .dstrip"), null);
  } finally { await sleep(30); app.close(); }
});

test("a card front names the task in a chip; the answer names the tense", async () => {
  const app = await loadApp();
  try {
    const w = app.window, d = w.document; let t = 1e6;
    w.performance.now = () => t; app.verbes.settings.animations = false;
    d.querySelector('[data-sec^="start:"]').click();
    d.querySelector('[data-today="ready"]').click();
    assert.ok(d.querySelector("#card").classList.contains("front"));
    assert.match(d.querySelector("#card .mode").textContent, /^(Listen|Say it in French|What does it mean\?)$/);
    t += 1000; d.dispatchEvent(new w.KeyboardEvent("keydown", { key: " ", bubbles: true }));
    assert.ok(!d.querySelector("#card").classList.contains("front"));
    assert.doesNotMatch(d.querySelector("#card .mode").textContent, /^(Listen|Say it in French|What does it mean\?)$/);
  } finally { await sleep(30); app.close(); }
});

test("Library: filter chips, an empty search with Clear search, and tense chips on a verb page", async () => {
  const app = await loadApp();
  try {
    const w = app.window, d = w.document, I = app.internals;
    I.navigate("library");
    d.querySelector('#libTypes [data-type="er"]').click();
    assert.equal(d.querySelector('#libTypes [data-type="er"]').getAttribute("aria-pressed"), "true");
    assert.equal(d.querySelector('#libTypes [data-type="all"]').getAttribute("aria-pressed"), "false");
    const n = d.querySelectorAll("#libList .lverb").length;
    assert.ok(n > 0 && n < 267, "only -er verbs");
    const s = d.querySelector("#libSearch"); s.value = "zzzz"; s.dispatchEvent(new w.Event("input"));
    assert.match(d.querySelector("#libList .empty").textContent, /No verbs match “zzzz”/);
    d.querySelector("[data-clearsearch]").click();
    assert.equal(d.querySelectorAll("#libList .lverb").length, 267, "search and filter cleared");
    I.navigate("learn", { verb: "aller" });
    assert.equal(d.querySelectorAll("#lb-aller .tjump [data-jump]").length, 5);
    assert.ok(d.querySelector('#lb-aller .ltense[data-t="present"]'));
    await sleep(50);
  } finally { app.close(); }
});
