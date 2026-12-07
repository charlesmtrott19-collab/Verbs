// Acceptance checks on a REAL exported backup. Your data never goes in the repository: point at it when running.
//   VERBES_EXPORT=~/Downloads/french-verbs-backup-2026-10-29.json npm test
// Without VERBES_EXPORT these tests are skipped.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const { loadApp, plain } = require("./lib/load-app");
const { exportToStorage } = require("./lib/export-to-storage");

const FILE = process.env.VERBES_EXPORT;
const skip = !FILE ? "set VERBES_EXPORT to a backup file to run these" : false;
const data = FILE ? JSON.parse(fs.readFileSync(FILE, "utf8")) : null;
const T = data ? data.exportedAt.slice(0, 10) : "";

test("opening the app on this data changes no card's step or due date", { skip }, async () => {
  const app = await loadApp({ localStorage: exportToStorage(data) });
  try {
    const F = plain(app.verbes.formsched.forms), R = plain(app.verbes.schedule.verbs);
    for (const [k, e] of Object.entries(data.formsched.forms)) assert.deepEqual([F[k].step, F[k].due], [e.step, e.due], k);
    for (const [k, e] of Object.entries(data.schedule.verbs)) assert.deepEqual([R[k].step, R[k].due], [e.step, e.due], k);
    [...Object.values(F), ...Object.values(R)].forEach(e => { if (e.enc > 0) assert.match(String(e.lastDate), /^\d{4}-\d\d-\d\d$/); });
  } finally { app.close(); }
});

test("a 365-day simulation from this data, with a 7-day break, never goes over 30 minutes a day", { skip }, async () => {
  const app = await loadApp({ localStorage: exportToStorage(data) });
  try {
    const V = app.verbes, brk = new Set([60, 61, 62, 63, 64, 65, 66]);
    for (const pass of [1, 0.85]) {
      const rows = V.simulate(365, pass, V.avgCosts(), T, false, brk).rows;
      const worst = Math.max(...rows.map(r => r.min));
      assert.ok(worst <= 30, `pass rate ${pass}: busiest day ${worst.toFixed(1)} min`);
      assert.ok(rows[67].reviews <= 120);
    }
  } finally { app.close(); }
});
