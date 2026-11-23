// v6.13: front-of-card hints fade as a card climbs; listening cards never name the tense before the reveal.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./lib/load-app");

test("hints fade with the card's step; listening never shows the tense; the answer shows everything", async () => {
  const app = await loadApp();
  try {
    const w = app.window, d = w.document, V = app.verbes, I = app.internals;
    d.querySelector('[data-sec^="start:"]').click(); await new Promise(r => setTimeout(r, 50));
    d.querySelector('[data-today="ready"]').click();
    const v = V.verbs.find(x => x.id === "aller"), k = "aller|present|nous";
    V.formsched.forms[k] = { step: 0, enc: 0, due: "2026-11-23" };
    const card = (mode, step) => {
      V.formsched.forms[k].step = step;
      const it = I.newItem({ verbId: "aller", kind: "form", tense: "present", person: "nous", mode }); it.dir = mode === "listen" ? "fr-en" : "en-fr";
      return { it, h: I.formHTML(it, v) };
    };
    let c = card("en-fr", 1);
    assert.equal(I.hintLevel(c.it), 2); assert.match(c.h, /class="cue"><span lang="fr">aller<\/span> · Présent/);
    c = card("en-fr", 3);
    assert.equal(I.hintLevel(c.it), 1); assert.match(c.h, /class="cue">Présent</); assert.doesNotMatch(c.h, /class="cue"><span lang="fr">aller/);
    c = card("en-fr", 4);
    assert.equal(I.hintLevel(c.it), 0); assert.doesNotMatch(c.h, /class="cue"/); assert.doesNotMatch(c.h, /Présent/); assert.match(c.h, /Speaking/);
    c = card("listen", 0);
    assert.doesNotMatch(c.h, /Présent/, "listening front never names the tense"); assert.match(c.h, /Listening/);
    c.it.revealed = true;
    assert.match(I.formHTML(c.it, v), /Présent/, "the answer names it");
    await new Promise(r => setTimeout(r, 30));
  } finally { app.close(); }
});
