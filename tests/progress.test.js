// The status model behind the Library rings (v6.7, trimmed in v6.17), the verbs-done figure, and Library practice
// leaving the schedule alone.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./lib/load-app");

const T = "2026-12-31";
let n = 0;
const rec = (k, d, g, o = {}) => Object.assign({ id: `t${n++}|${d}|${k}`, d, k, g, step: 3, gap: 1, m: "speak", kind: "form", s: 30, t: n }, o);
async function withApp(fn) { const app = await loadApp(); try { await app.internals.loadLog(); return await fn(app, app.internals); } finally { app.close(); } }
const entry = (step, due = T) => ({ step, due, enc: 1, lastDate: "2026-12-01", intro: "2026-10-01" });

test("cardStatus: one synthetic history per status", () => withApp(async (app, I) => {
  const F = app.verbes.formsched.forms, add = (k, step, recs) => { F[k] = entry(step); return recs; };
  const recs = [].concat(
    add("aller|present|je", 2, [rec("aller|present|je", "2026-12-01", "pass", { gap: 1 }), rec("aller|present|je", "2026-12-04", "pass", { gap: 3 })]),
    add("aller|present|tu", 4, [rec("aller|present|tu", "2026-12-10", "pass", { gap: 7 })]),
    add("aller|present|il", 6, [rec("aller|present|il", "2026-12-20", "hard", { gap: 31 })]),
    add("aller|present|nous", 8, [rec("aller|present|nous", "2026-12-20", "pass", { gap: 61 }), rec("aller|present|nous", "2026-12-24", "pass", { gap: 65, m: "listen" })]),
    add("aller|present|vous", 3, [rec("aller|present|vous", "2026-12-01", "pass", { gap: 31 }), rec("aller|present|vous", "2026-12-10", "miss", { gap: 20, step: 6 })]),
    add("aller|futur|je", 2, [rec("aller|futur|je", "2026-12-20", "pass", { gap: 40, p: "practice" })]));
  F["aller|imparfait|je"] = entry(7);                              // learnt before the log began
  await app.internals.logDB.merge(recs);
  const st = k => I.cardStatus(k).status;
  assert.equal(st("aller|conditionnel|je"), "new");
  assert.equal(st("aller|present|je"), "learning");
  assert.equal(st("aller|present|tu"), "reviewing");
  assert.equal(st("aller|present|il"), "retained", "Hard counts as right at the first try");
  assert.equal(st("aller|present|nous"), "mastered", "60+ days in both speaking and listening");
  assert.equal(st("aller|present|vous"), "learning", "a lapse starts the climb again");
  assert.equal(st("aller|futur|je"), "learning", "old practice records never count");
  assert.equal(st("aller|imparfait|je"), "retained", "inferred from the step");
  const v = I.verbStatus(app.verbes.verbs.find(x => x.id === "aller"));
  assert.equal(v.status, "learning"); assert.equal(v.tenses.conditionnel, "new");
}));

test("the Library row shows each verb's status, and the header how many verbs are done", () => withApp(async (app, I) => {
  const vs = app.verbes.verbs.filter((v, i) => i % 26 === 0).slice(0, 10), F = app.verbes.formsched.forms;
  vs.forEach((v, i) => { if (v.type === "irregular") I.verbUnits(v).forEach((k, j) => { F[k] = entry(j % 9); }); else app.verbes.schedule.verbs[v.id] = entry(i % 9); });
  const rows = new Map(I.libList().map(x => [x.v.id, x.st.label]));
  vs.forEach(v => assert.equal(rows.get(v.id), I.verbStatus(v).label, v.id));
  I.navigate("library");
  assert.match(app.window.document.querySelector("#libLede").textContent, /^10 of 267 verbs learnt4%\./, "CURRENT (Phase 4 changes)");
}));

test("Library practice runs a verb's cards and never changes the schedule or the log", () => withApp(async (app, I) => {
  const w = app.window, d = w.document; let t = 1e6; w.performance.now = () => t;
  const before = JSON.stringify([app.verbes.schedule, app.verbes.formsched]), logN = (await I.logDB.all()).length;
  d.querySelector("#tabs [data-tab=library]").click();
  d.querySelector('[data-libtoggle="etre"]').click();
  d.querySelector('#libList [data-practise-verb="etre"]').click();
  const s = app.verbes.session;
  assert.equal(s.mode, "library"); assert.equal(s.queue.length, 11, "être's 11 cards");
  assert.ok(s.queue.every(it => it.mode === "listen" || it.dir === "en-fr" || it.dir === "fr-en"));
  const acts = () => [...d.querySelectorAll("#actions [data-act]")].map(b => b.dataset.act);
  assert.deepEqual(acts(), ["flip"]);
  t += 1000; d.dispatchEvent(new w.KeyboardEvent("keydown", { key: " ", bubbles: true }));
  assert.deepEqual(acts(), ["dont", "know"], "no Hard in practice");
  t += 1000; d.querySelector('#actions [data-act="know"]').click();
  assert.equal(s.known, 1); assert.equal(s.idx, 1);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(JSON.stringify([app.verbes.schedule, app.verbes.formsched]), before);
  assert.equal((await I.logDB.all()).length, logN);
}));
