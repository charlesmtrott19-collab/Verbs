// v6.12: two devices stay identical through GitHub sync (progress, the session in progress, the review log, study
// settings, daily tasks), and daily tasks are owed until done, oldest first, with catch-up sessions.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./lib/load-app");

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const sleep = ms => new Promise(r => setTimeout(r, ms));
// A sync already running returns false at once; wait for a sync of our own to finish.
async function synced(app, why) { for (let i = 0; i < 40; i++) { if (await app.verbes.syncNow(why)) return true; await sleep(50); } return false; }

// A private repository held in memory: the GitHub contents API as the app uses it (list, get, raw get, put with sha).
function fakeGitHub() {
  const files = {}; let n = 0;
  const res = (status, body, text) => ({ ok: status < 300, status, json: async () => body, text: async () => (text !== undefined ? text : JSON.stringify(body)) });
  const fetch = async (url, opts = {}) => {
    const name = decodeURIComponent(url.split("/contents/")[1] || "");
    if ((opts.method || "GET") === "GET") {
      if (!name) return res(200, Object.keys(files).map(k => ({ name: k, sha: files[k].sha })));
      const f = files[name]; if (!f) return res(404, {});
      const raw = Buffer.from(f.content, "base64").toString("utf8");
      return /raw/.test((opts.headers || {}).Accept || "") ? res(200, null, raw) : res(200, { sha: f.sha, content: f.content });
    }
    const b = JSON.parse(opts.body), f = files[name];
    if (f && b.sha !== f.sha) return res(409, {});
    files[name] = { content: b.content, sha: "s" + (++n) };
    return res(200, { content: { sha: files[name].sha } });
  };
  return { fetch, files };
}
const CFG = { "frverbs.sync": JSON.stringify({ user: "me", repo: "verbes-data", token: "test", path: "frverbs-data.json" }) };

test("laptop and phone stay identical: progress, the session in progress, the review log, study settings and tasks", async () => {
  const gh = fakeGitHub();
  const A = await loadApp({ fetch: gh.fetch, localStorage: CFG });
  let B;
  try {
    const w = A.window, d = w.document; let t = 1e6;
    w.performance.now = () => t; A.verbes.settings.animations = false;
    A.internals.setSetting("budget", 40); A.internals.saveSettings();
    d.querySelector('[data-sec^="start:"]').click(); await sleep(50);
    d.querySelector('[data-today="ready"]').click();
    const key = k => { t += 1000; d.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true })); };
    for (let i = 0; i < 3; i++) { key("3"); key("3"); }
    await sleep(30);
    assert.ok(await synced(A, "hide"), "laptop synced: " + (A.window.document.querySelector("#syncStatus") || {}).textContent);
    const sa = A.verbes.session, cardA = sa.queue[sa.idx];

    B = await loadApp({ fetch: gh.fetch, localStorage: CFG });
    assert.ok(await synced(B, "show"), "phone synced");
    assert.deepEqual(plain(B.verbes.formsched.forms), plain(A.verbes.formsched.forms), "same progress");
    const sb = B.verbes.session, cardB = sb.queue[sb.idx];
    assert.equal(sb.idx, sa.idx, "same place in the session");
    assert.deepEqual([cardB.verbId, cardB.tense, cardB.person, cardB.mode], [cardA.verbId, cardA.tense, cardA.person, cardA.mode], "same next question");
    assert.equal(B.verbes.settings.budget, 40, "study settings follow");
    const la = (await A.internals.logDB.all()).filter(r => !r.type).length, lb = (await B.internals.logDB.all()).filter(r => !r.type).length;
    assert.ok(la >= 3); assert.equal(lb, la, "same review log");
    assert.deepEqual(plain(B.internals.owedDays()), plain(A.internals.owedDays()), "same tasks");
    assert.ok(Object.keys(gh.files).some(f => /^frverbs-log-\d{4}-\d\d\.json$/.test(f)), "log kept per month");
  } finally { A.close(); if (B) B.close(); }
});

test("daily tasks: missed days stay owed, oldest first; a second task today is a catch-up with its own new cards", async () => {
  const t0 = today(), probe = await loadApp(), addDays = probe.internals.addDays; probe.close();
  const d2 = addDays(t0, -2), d1 = addDays(t0, -1);
  const app = await loadApp({ localStorage: { "frverbs.days": JSON.stringify({ start: d2, done: {} }) } });
  try {
    const I = app.internals, d = app.window.document;
    assert.deepEqual(plain(I.owedDays()), [d2, d1, t0]);
    assert.match(d.querySelector(".tasksline").textContent, /3 tasks to do: .*Tap a ✕ day/);
    assert.equal(d.querySelectorAll(".dstrip .d-missed").length, 2);
    d.querySelector("[data-task]").click(); await sleep(50);   // v6.16: with a missed day owed, Start is the catch-up button
    assert.equal(app.verbes.session.task, d2, "the first session is the oldest task");
    I.enterPart("done");
    assert.deepEqual(plain(I.owedDays()), [d1, t0], "done, and the next one is owed");
    I.navigate("today");
    const btn = d.querySelector("[data-task]");
    assert.ok(btn, "a catch-up button"); assert.match(btn.textContent, new RegExp(String(new Date(d1 + "T12:00").getDate())));
    btn.click(); await sleep(50);
    const s = app.verbes.session;
    assert.equal(s.task, d1);
    assert.ok(s.blocks.some(b => b.newIds.length > 0), "the catch-up brings new cards");
    I.enterPart("done"); I.navigate("today");
    assert.deepEqual(plain(I.owedDays()), [t0]);
    await sleep(80);
  } finally { app.close(); }
});

test("v6.14: a closed session from an earlier day never comes back from sync, its notice shows once, and a fully answered one counts", async () => {
  const gh = fakeGitHub(), t0 = today(), probe = await loadApp(), addDays = probe.internals.addDays; probe.close();
  const y = addDays(t0, -1);
  const stale = { mode: "sched", schema: 2, date: y, task: y, u: Date.now(), part: "second", bi: 1, idx: 0, queue: [], blocks: [{ reviewIds: [], newIds: [], learnIds: [] }, { reviewIds: [], newIds: [], learnIds: [] }],
    vs: { "etre|inf": { blk: 0, final: true, st: "done" }, "parler": { blk: 1, final: true, st: "done" } } };
  // The stale session sits on GitHub, as it did when a device closed its own copy but the synced one remained.
  gh.files["frverbs-data.json"] = { content: Buffer.from(JSON.stringify({ app: "french-verbs-sync", v: 1, forms: {}, verbs: {}, fNewLog: {}, newLog: {}, hist: {}, review: { items: {} }, days: { start: y, done: {} }, session: stale })).toString("base64"), sha: "s0" };
  const app = await loadApp({ fetch: gh.fetch, localStorage: CFG });
  try {
    for (let i = 0; i < 3; i++) assert.ok(await synced(app, "show"));
    assert.equal(app.verbes.session, null, "not brought back");
    assert.deepEqual(plain(app.internals.owedDays()), [t0], "yesterday counts: every card was answered");
    const remote = JSON.parse(Buffer.from(gh.files["frverbs-data.json"].content, "base64").toString("utf8"));
    assert.equal(remote.session, null, "the synced copy is cleared");
    app.internals.navigate("today");
    const notes = [...app.window.document.querySelectorAll(".notice p")].map(p => p.textContent).filter(x => /was closed/.test(x));
    assert.ok(notes.length <= 1, "at most one notice");
    await sleep(50);
  } finally { app.close(); }
});

test("v6.15: a past day can be marked done by hand, after a confirm; the next task then comes first", async () => {
  const t0 = today(), probe = await loadApp(), addDays = probe.internals.addDays; probe.close();
  const d2 = addDays(t0, -2), d1 = addDays(t0, -1);
  const app = await loadApp({ localStorage: { "frverbs.days": JSON.stringify({ start: d2, done: {} }) } });
  try {
    const d = app.window.document;
    d.querySelector(`[data-markday="${d2}"]`).click();
    for (let i = 0; i < 200 && !(d.querySelector("#confirmDlg") || {}).open; i++) await sleep(5);
    d.querySelector("#cOk").click(); await sleep(30);
    assert.deepEqual(plain(app.internals.owedDays()), [d1, t0]);
    assert.ok(d.querySelector(`[data-markday="${d1}"]`), "the next missed day is offered");
    await sleep(50);
  } finally { app.close(); }
});
