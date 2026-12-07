// Phase 4 (v6.4): one daily session with one shared budget, old sessions closing, recall-based To review,
// and the il/ils note on the front of listening cards.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./lib/load-app");

function drive(app) {
  const w = app.window, d = w.document; let clock = 1e6;
  w.performance.now = () => clock; app.verbes.settings.animations = false;
  const press = act => { clock += 1000; const b = d.querySelector(`#actions [data-act="${act}"]`); if (b) b.click(); return !!b; };
  return {
    w, d,
    starts: () => [...d.querySelectorAll("#todayBody [data-sec]")].map(b => b.dataset.sec),
    // Answer everything right until the session is done. Returns the parts seen, in order.
    runAll() {
      const seen = [];
      for (let i = 0; i < 3000; i++) {
        const s = app.verbes.session; if (!s || s.done) break;
        const tag = (s.bi || 0) + ":" + s.part; if (seen[seen.length - 1] !== tag) seen.push(tag);
        const ready = d.querySelector('[data-today="ready"]');
        if (s.part === "learn" && ready) { ready.click(); continue; }
        if (!press("flip")) press("know"); else press("know");
      }
      return seen;
    }
  };
}

test("Today offers one Start for the whole day, and one session runs both blocks within the budget", async () => {
  const app = await loadApp(); const D = drive(app);
  try {
    assert.deepEqual(D.starts(), ["start:all"]);
    D.d.querySelector('[data-sec="start:all"]').click();
    const s = app.verbes.session;
    assert.equal(s.only, undefined);
    assert.ok(s.plannedSec <= (app.verbes.settings.budget + 2) * 60, `planned ${Math.round(s.plannedSec / 60)} min`);
    const parts = D.runAll();
    assert.deepEqual(parts, ["0:learn", "0:test", "0:second", "1:learn", "1:test", "1:second"]);
    const t = s.date, h = plain(app.verbes.history || {})[t] || JSON.parse(app.window.localStorage.getItem("frverbs.history"))[t];
    assert.ok(h.irr && h.reg, "both blocks recorded as done");
    assert.match(D.d.querySelector("#todayBody").textContent, /✓ Done/);
    assert.deepEqual(D.starts().filter(x => x.startsWith("start")), [], "no second Start today");
  } finally { await new Promise(r => setTimeout(r, 150)); app.close(); }   // let the end-of-session sync and backup settle
});

test("a session left unfinished on an earlier day closes when Today opens", async () => {
  const a = await loadApp(); const A = drive(a); let ls;
  try {
    A.d.querySelector('[data-sec="start:all"]').click();
    A.d.querySelector('[data-today="ready"]').click();
    ls = a.storage();
    const sess = JSON.parse(ls["frverbs.session"]);
    sess.date = a.internals.addDays(sess.date, -1);
    ls["frverbs.session"] = JSON.stringify(sess);
  } finally { a.close(); }
  const b = await loadApp({ localStorage: ls }); const B = drive(b);
  try {
    assert.equal(b.window.localStorage.getItem("frverbs.session"), null, "closed");
    assert.ok(B.starts().some(x => x.startsWith("start")), "Today offers Start, not Continue");
    assert.match(b.window.document.body.textContent, /was closed\. Cards you finished are saved/);
  } finally { b.close(); }
});
