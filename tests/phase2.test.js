// Phase 2 (v6.16): a schedule reset clears missed days everywhere; a tapped missed day runs that day's session as real
// reviews and is filed under that day; the voice button on a card writes a voice off for that card's line.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./lib/load-app");

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function dates() { const p = await loadApp(); const a = p.internals.addDays; p.close(); const t = today(); return { t, a: n => a(t, n) }; }
async function ok(d) { for (let i = 0; i < 200 && !(d.querySelector("#confirmDlg") || {}).open; i++) await sleep(5); d.querySelector("#cOk").click(); }

test("importing a reset backup clears the missed days (the later task start wins)", async () => {
  const { t, a } = await dates();
  const app = await loadApp({ localStorage: { "frverbs.days": JSON.stringify({ start: a(-5), done: { [a(-5)]: a(-4) } }) } });
  try {
    const I = app.internals, d = app.window.document;
    assert.equal(I.owedDays().length, 5);
    const done = I.importData({ text: async () => JSON.stringify({ app: "french-verbs", schema: 4, settings: {}, progress: { verbs: {} }, days: { start: t, done: { [a(-5)]: a(-4) } } }) });
    await ok(d); await done;
    assert.deepEqual(plain(I.owedDays()), [t]);
    I.navigate("today");
    assert.equal(d.querySelectorAll(".dstrip .d-missed").length, 0, "no crosses");
    assert.equal(JSON.parse(app.window.localStorage.getItem("frverbs.days")).done[a(-5)], a(-4), "a done day is kept");
  } finally { await sleep(50); app.close(); }
});

test("tapping a missed day runs that day's session: graded today, ticked and filed under that day", async () => {
  const { t, a } = await dates();
  const app = await loadApp({ localStorage: { "frverbs.days": JSON.stringify({ start: a(-3), done: {} }) } });
  try {
    const w = app.window, d = w.document, I = app.internals; let c = 1e6;
    w.performance.now = () => c; app.verbes.settings.animations = false;
    const btn = d.querySelector(`.dstrip [data-taskday="${a(-2)}"]`);
    assert.ok(btn, "a missed day is a button");
    btn.click(); await sleep(50);
    const s = app.verbes.session;
    assert.equal(s.task, a(-2), "the session is for the day tapped, not the oldest");
    d.querySelector('[data-today="ready"]').click();
    const key = k => { c += 1000; d.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true })); };
    const k0 = s.queue[s.idx].verbId; key("3"); key("3");
    const e = Object.values(app.verbes.formsched.forms).find(x => x.enc === 1);
    assert.equal(e.lastDate, t, "graded as a real review today");
    I.enterPart("done"); I.navigate("today");
    assert.deepEqual(plain(I.owedDays()), [a(-3), a(-1), t], "only that day is ticked");
    const h = JSON.parse(w.localStorage.getItem("frverbs.history"));
    assert.ok(h[a(-2)] && h[a(-2)].irr, "history filed under the day it was for");
    assert.equal(h[a(-2)].on, t, "with the date it was done");
    assert.equal(h[t], undefined, "today's own session is still to do");
    assert.match(d.querySelector(".hist").textContent, /done/);
    assert.ok(k0);
  } finally { await sleep(80); app.close(); }
});

// A fake site whose manifest gives every card line the listed voices.
async function siteApp(voices, ls) {
  const probe = await loadApp(), lines = plain(probe.internals.allClipLines("cards")); probe.close();
  const clips = {}; lines.forEach((L, i) => { clips[L.lang + "|" + L.t] = Object.fromEntries(voices.map(v => [v, v + i])); });
  const man = { voices, clips };
  const fetch = async url => /manifest/.test(url) ? { ok: true, status: 200, json: async () => man }
    : { ok: true, status: 200, blob: async () => new (require("buffer").Blob)([new Uint8Array([1])]) };
  const app = await loadApp({ fetch, localStorage: ls });
  await app.internals.loadManifest();
  return app;
}
async function firstRevealed(app) {
  const w = app.window, d = w.document; let c = 1e6;
  w.performance.now = () => c; app.verbes.settings.animations = false;
  d.querySelector('[data-sec^="start:"]').click(); await sleep(50);
  d.querySelector('[data-today="ready"]').click();
  c += 1000; d.dispatchEvent(new w.KeyboardEvent("keydown", { key: " ", bubbles: true }));
  return app.verbes.session.queue[app.verbes.session.idx];
}

test("the voice button writes the current voice off for that card's line, and the choice survives a reload", async () => {
  const app = await siteApp(["marin", "cedar", "coral"]);
  let ls;
  try {
    const I = app.internals, d = app.window.document, it = await firstRevealed(app);
    const line = I.speakText(it), b = d.querySelector("#card .vbtn");
    assert.ok(b, "a voice button by the card's Play button");
    const was = it.aiVoice;
    assert.match(b.getAttribute("aria-label"), new RegExp(was), "CURRENT (Phase 4 changes): the voice is named in the label; the button reads Other voice");
    assert.match(b.textContent, /Other voice/);
    b.click();
    assert.notEqual(it.aiVoice, was, "another voice now");
    assert.ok(!plain(I.voicesFor("fr", line)).includes(was), "the old voice is written off for this line");
    assert.equal(plain(I.voicesFor("fr", line)).length, 2);
    assert.match(d.querySelector("#card .vbtn").getAttribute("aria-label"), new RegExp(it.aiVoice));
    ls = app.storage();
    await sleep(30);
  } finally { app.close(); }
  const again = await siteApp(["marin", "cedar", "coral"], { "frverbs.aibad": ls["frverbs.aibad"] });
  try { assert.equal(Object.keys(JSON.parse(again.window.localStorage.getItem("frverbs.aibad"))).length, 1, "kept on the device"); }
  finally { again.close(); }
});

test("no voice button when a line has only one voice", async () => {
  const app = await siteApp(["marin"]);
  try { await firstRevealed(app); assert.equal(app.window.document.querySelector("#card .vbtn"), null); await sleep(30); }
  finally { app.close(); }
});
