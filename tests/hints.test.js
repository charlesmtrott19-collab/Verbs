// v6.17: no hints on the front of a card. The prompt alone: no infinitive, no tense name, no base verb on expression
// cards, no il/ils note. The answer side shows everything. (Kept: brackets on shared English words, the verb type.)
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./lib/load-app");

test("the front of a card gives no hints; the answer shows the tense", async () => {
  const app = await loadApp();
  try {
    const V = app.verbes, I = app.internals, verb = id => V.verbs.find(x => x.id === id);
    // What you can read on the card (the audio's text sits in attributes, not on screen).
    const txt = h => { const e = app.window.document.createElement("div"); e.innerHTML = h; return e.textContent; };
    const front = (spec, dir) => { const it = I.newItem(spec); it.dir = dir; return { it, h: txt(I.formHTML(it, verb(spec.verbId))) }; };
    for (const dir of ["en-fr", "fr-en"]) {
      const { it, h } = front({ verbId: "aller", kind: "form", tense: "futur", person: "nous" }, dir);
      assert.doesNotMatch(h, /Futur|futur simple|class="cue"|class="gloss"/i, dir + ": no tense name");
      if (dir === "en-fr") assert.doesNotMatch(h, /aller/, "no infinitive on a speaking card");
      it.revealed = true;
      assert.match(txt(I.formHTML(it, verb("aller"))), /Futur simple/, "the answer names the tense");
    }
    const l = front({ verbId: "voir", kind: "form", tense: "present", person: "il", mode: "listen" }, "fr-en").h;
    assert.doesNotMatch(l, /Présent|sound the same|voit|voir/, "listening front: audio only, no note");
    const valoir = verb("valoir"), x = I.newItem({ verbId: "valoir", kind: "main", xi: 0 }); x.dir = "en-fr";
    assert.doesNotMatch(txt(I.exprHTML(x, valoir)), /valoir/, "expression card front: no base verb");
    x.revealed = true;
    assert.match(I.exprHTML(x, valoir), /valoir/, "named on the answer");
  } finally { app.close(); }
});
