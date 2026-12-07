// Verbes: Study screen: cards, grading, undo and keys.
// Plain script, no build step. Loaded by index.html in this order: core.js, conjugate.js, audio.js, study.js, screens.js, scheduler.js, app.js.
"use strict";
/* =========================================================================
   SESSION
   ========================================================================= */
let session = null, busy = false;
// dir: "en-fr" (English shown, say the French) or "fr-en" (French shown, say the English); mode "listen": audio only.
function newItem(spec) { return { verbId: spec.verbId, kind: spec.kind, tense: spec.tense, person: spec.person || null, key: !!spec.key, xi: Number.isInteger(spec.xi) ? spec.xi : null, pat: spec.pat || null, mode: spec.mode || null, first: !!spec.first, retry: !!spec.retry, dir: spec.dir || null, revealed: false }; }
function curItem() { return session && !session.done && session.queue ? session.queue[session.idx] || null : null; }
function formRow(it) {
  const v = BY_ID[it.verbId], tab = v && v.tables[it.tense];
  return tab ? (tab.rows.find(r => r.key === it.person) || null) : null;
}
// French plays on the front for listening prompts always, otherwise only with auto-play.
const frontAudio = it => it.mode === "listen" || (settings.autoplay && it.dir === "fr-en");
// Ignore grading taps for a moment after a card appears, so a double tap can't grade a card you haven't seen.
let shownAt = 0;
const tooSoon = () => performance.now() - shownAt < 350;
function shuffled(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
const animOn = () => !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

// Library practice: a verb's cards, shuffled, each in one of the three modes at random. It never touches the schedule.
const PRACTICE_MODES = [{ dir: "en-fr" }, { dir: "fr-en" }, { mode: "listen", dir: "fr-en" }];
function startPractice(v) {
  const specs = verbCards(v).map(k => Object.assign(sampled(unitSpec(k)), PRACTICE_MODES[Math.floor(Math.random() * 3)]));
  session = { mode: "library", title: v.french, queue: shuffled(specs).map(newItem), idx: 0, known: 0, missed: 0, undo: [], done: false };
  navigate("study");
  presentCurrent(true);
}
function presentCurrent(animate) {
  const it = curItem(); if (!it) return;
  stopSpeech();
  if (!it.dir) it.dir = it.mode === "listen" ? "fr-en" : "en-fr";
  it.t0 = Date.now();
  renderStudy(animate);
  if (frontAudio(it) && !it.revealed) speak(speakText(it), $("#card .cplay .play"), it);
  aiPrefetchAhead();
}

function commit(it, knew, grade) {
  if (session.mode === "sched") { commitSched(it, knew ? [] : [it.person || "main"], grade); return; }
  session.undo.push({ idx: session.idx, known: session.known, missed: session.missed });
  if (knew) session.known++; else session.missed++;
}
function undo() {
  if (!session || !session.undo || !session.undo.length || busy) return;
  if (session.mode === "sched") { undoSched(); return; }
  const u = session.undo.pop();
  stopSpeech();
  Object.assign(session, { idx: u.idx, known: u.known, missed: u.missed, done: false });
  const old = session.queue[u.idx];
  session.queue[u.idx] = newItem(Object.assign(qSpec(old), { dir: old.dir }));
  if (currentScreen !== "study") navigate("study");
  renderStudy(true);
}
function advance(dir) {
  stopSpeech();
  session.idx++;
  if (session.mode === "sched") saveSession();
  const next = curItem();
  // start the next card's audio inside the tap, so phones allow it
  if (next) {
    if (!next.dir) next.dir = next.mode === "listen" ? "fr-en" : "en-fr";
    next.t0 = Date.now();
    if (frontAudio(next)) speak(speakText(next), undefined, next);
  }
  const finish = () => { if (next) renderStudy(true); else if (session.mode === "sched") nextPart(); else endPractice(); };
  if (dir && animOn()) flyOut(dir, finish); else finish();
}
function endPractice() {
  const s = session; session = null;
  toast(`Practice done: ${s.known} of ${s.queue.length} right.`);
  navigate("library");
}
function flyOut(dir, then) {
  const card = $("#card");
  busy = true;
  card.classList.add("fly");
  requestAnimationFrame(() => { card.style.transform = `translateX(${dir * 120}%) rotate(${dir * 9}deg)`; card.style.opacity = "0"; });
  setTimeout(() => { busy = false; card.classList.remove("fly"); then(); }, 210);
}
function turnCard() { if (!animOn()) return; const c = $("#card"); c.classList.remove("turn", "enter"); void c.offsetWidth; c.classList.add("turn"); }

// The front offers only Show answer; Again, Hard and Good grade the back. Hard: right, but slow or with a slip
// (scheduled sessions only).
function grade(knew, g) {
  const it = curItem(); if (!it || busy || tooSoon()) return;
  if (!it.revealed) { onFlip(); return; }
  commit(it, knew, g);
  advance(knew ? 1 : -1);
}
function onFlip() {
  const it = curItem(); if (!it || busy || tooSoon() || it.revealed) return;
  it.revealed = true; shownAt = performance.now();
  renderStudy(false); turnCard();
  if (settings.autoplay && it.dir === "en-fr" && it.mode !== "listen") speak(speakText(it), $("#card .cplay .play"), it);
}

/* =========================================================================
   STUDY SCREEN RENDERING
   ========================================================================= */
function renderStudy(animate) {
  const it = curItem(); if (!it) return;
  const s = session;
  $("#studyBack").setAttribute("aria-label", s.mode === "sched" ? "Close and save, back to Today" : "Back to Library");
  $("#studyBack").innerHTML = s.mode === "sched" ? ICON.close : ICON.back;
  if (s.mode === "sched") renderSchedTop();
  else {
    $("#sTitle").textContent = "Practice: " + s.title;
    $("#sScore").innerHTML = `<span>${Math.min(s.idx + 1, s.queue.length)} of ${s.queue.length}</span><span class="k">✓ ${s.known}</span><span class="m">✕ ${s.missed}</span>`;
    $("#sFill").style.width = (s.idx / s.queue.length * 100) + "%";
  }
  $("#undoBtn").disabled = !s.undo.length;
  renderCard(animate);
  renderActions();
}
const phonBlock = text => `<div class="cphon">${esc(text)}</div>`;
function playBtn(text, label, aria) {
  return `<button class="play" data-say="${esc(text)}" aria-label="Play ${esc(aria || label || text)}">${ICON.play}${label ? `<span>${esc(label)}</span>` : ""}</button>`;
}
// Every spoken line of a set of rows, in order. A row with sub-lines (il · elle · on, ils · elles) gives one clip per
// sub-line, so Play all says all nine forms instead of only the first of each row.
function clipsOf(rows) {
  const out = [];
  rows.forEach(r => { if (r.subs) r.subs.forEach(x => out.push(x.speak)); else out.push(r.speak); });
  return out.filter(Boolean);
}
function playAllBtn(rows, label) {
  const clips = clipsOf(rows);
  return `<button class="play" data-say="${esc(clips.join(". ") + ".")}" data-clips="${esc(JSON.stringify(clips))}" aria-label="Play ${esc(label)}">${ICON.play}<span>${esc(label)}</span></button>`;
}
function sayArg(el) {
  if (el.dataset.clips) { try { const a = JSON.parse(el.dataset.clips); if (Array.isArray(a) && a.length) return a; } catch (e) {} }
  return el.dataset.say;
}
function fullLink(v) { return `<p><button class="linkbtn" data-full="${esc(v.id)}">Show full verb</button></p>`; }
// Listening cards: audio only, no text until the answer is shown.
function listenFront(speakLine) {
  return `<div class="cplay big">${playBtn(speakLine, "Play again", "it again")}</div><p class="cask">Say what you heard, and what it means.</p>`;
}
function subsHTML(r, noEn) {
  return '<div class="subs">' + r.subs.map(x => `<div class="sub"><div class="sline"><span class="sfr" lang="fr">${esc(x.fr)}</span>${playBtn(x.speak, "", x.fr)}</div>` +
    `<div class="cphon">${esc(x.phon)}</div>` + (x.en && !noEn ? `<div class="cen">${escL(x.en)}</div>` : "") + "</div>").join("") + "</div>";
}
// v6.18: the front names the task only (never the verb or tense); the answer names the tense or type.
const modeChip = it => `<span class="mode">${it.mode === "listen" ? ICON.listen + "Listen" : it.dir === "fr-en" ? ICON.read + "What does it mean?" : ICON.speak + "Say it in French"}</span>`;
const tags = it => (it.pat ? `<span class="tag">-${esc(BY_ID[it.pat].group)} pattern</span>` : "") + (it.retry ? '<span class="tag retry">retry</span>' : "");
// A form card. The front shows only the prompt (no infinitive, tense or other hint); the answer shows everything.
function formHTML(it, v) {
  const r = formRow(it), T = TENSES[it.tense], listen = it.mode === "listen";
  let h = `<div class="ctop">${it.revealed ? `<span class="mode">${esc(T.name)}${listen ? ", listening" : ""}</span>` : modeChip(it)}${tags(it)}</div>`;
  if (!it.revealed) {
    if (listen) h += listenFront(r.speak);
    else if (it.dir === "fr-en") h += r.subs ? subsHTML(r, true) + '<p class="cask">Say what it means.</p>' : `<div class="cbig fr" lang="fr">${esc(r.fr)}</div>${phonBlock(r.phon)}<div class="cplay">${playBtn(r.speak, "Play")}</div><p class="cask">Say what it means.</p>`;
    else h += `<div class="cbig en">${escL(r.en || v.english)}</div><p class="cask">Say just this form in French, out loud.</p>`;
  } else {
    if (r.subs) h += subsHTML(r); else h += `<div class="cbig fr" lang="fr">${esc(r.fr)}</div>${phonBlock(r.phon)}<div class="cen">${escL(r.en || v.english)}</div><div class="cplay">${playBtn(r.speak, "Play")}</div>`;
    // Every form card's answer shows the whole tense, with English and Play all, the asked person highlighted (v6.11).
    const rows = v.tables[it.tense].rows;
    h += `<div class="ctable"><div class="ctablehead"><span>${esc(v.french)} · ${esc(T.name)}</span>${playAllBtn(rows, "Play all")}</div>${tableHTML(rows, { ask: it.person, en: true })}</div>`;
    h += fullLink(v);
  }
  return h;
}
// The conjugation table: each sub-line (il, elle, on) on its own row. ask: the person to highlight; hl: show endings.
function tableHTML(rows, o) {
  let h = `<table class="conj persons"><thead><tr><th class="c-fr">French</th>` + (o.en ? '<th class="c-en">English</th>' : "") + (o.phon ? '<th class="c-ph">Sounds like</th>' : "") +
    '<th class="c-pl"><span class="sr">Play</span></th></tr></thead><tbody>';
  let ci = 0;
  rows.forEach(r0 => (r0.subs || [r0]).forEach(r => {
    h += `<tr${o.ask === r0.key ? ' class="asked"' : ""} data-clips="${ci++}"><td class="c-fr" lang="fr">${esc(r.pron)}${o.hl && r.end ? esc(r.pre) + `<span class="end">${esc(r.end)}</span>` : esc(r.form)}</td>` +
      (o.en ? `<td class="c-en">${escL(r.en)}</td>` : "") + (o.phon ? `<td class="c-ph">${esc(r.phon)}</td>` : "") + `<td class="c-pl">${playBtn(r.speak, "", r.fr)}</td></tr>`;
  }));
  return h + "</tbody></table>";
}
// Expression card (D7): English → the French expression, or audio → meaning. The verb is named only on the answer.
function exprHTML(it, v) {
  const x = v.expressions[it.xi] || v.expressions[0], listen = it.mode === "listen";
  let h = `<div class="ctop">${it.revealed ? `<span class="mode">Expression · <span lang="fr">${esc(v.french)}</span>${listen ? ", listening" : ""}</span>` : modeChip(it)}${tags(it)}</div>`;
  if (!it.revealed) {
    if (listen) h += listenFront(x.fr);
    else if (it.dir === "fr-en") h += `<div class="cbig fr" lang="fr">${esc(x.fr)}</div>${phonBlock(x.phon)}<div class="cplay">${playBtn(x.fr, "Play")}</div><p class="cask">Say what it means.</p>`;
    else h += `<div class="cbig en">${esc(x.en)}</div><p class="cask">Say it in French, out loud.</p>`;
  } else h += `<div class="cbig fr" lang="fr">${esc(x.fr)}</div>${phonBlock(x.phon)}<div class="cen">${esc(x.en)}</div><div class="cplay">${playBtn(x.fr, "Play")}</div>` + fullLink(v);
  return h;
}
function mainHTML(it, v) {
  let h = `<div class="ctop">${it.revealed ? `<span class="mode">${esc(typeName(v))}</span>` : modeChip(it)}${tags(it)}</div>`;
  if (!it.revealed) {
    if (it.mode === "listen") h += listenFront(v.french);
    else if (it.dir === "fr-en") h += `<div class="cbig fr" lang="fr">${esc(v.french)}</div>${phonBlock(v.phonetic)}<div class="cplay">${playBtn(v.french, "Play")}</div><p class="cask">Say what it means.</p>`;
    else h += `<div class="cbig en">${esc(v.english)}</div><p class="cask">Say it in French, out loud.</p>`;
  } else {
    h += `<div class="cbig fr" lang="fr">${esc(v.french)}</div>${phonBlock(v.phonetic)}<div class="cen">${esc(v.english)}</div><div class="cplay">${playBtn(v.french, "Play")}</div>`;
    if (v.auxiliary === "être") h += '<p class="cnote">Takes être in the passé composé.</p>';
    if (familyText(v)) h += `<p class="cnote">${esc(familyText(v))}.</p>`;
    h += fullLink(v);
  }
  return h;
}
function renderCard(animate) {
  const it = curItem(); if (!it) return;
  const v = BY_ID[it.verbId], card = $("#card");
  card.className = "card" + (it.revealed ? "" : " front") + (animate && animOn() ? " enter" : "");
  card.style.transform = ""; card.style.opacity = "";
  if (animate) shownAt = performance.now();
  if (it.kind === "form" && !formRow(it)) { card.innerHTML = '<p class="cask">This card no longer matches your verb data. Press Got it to skip it.</p>'; return; }
  card.innerHTML = (it.kind === "main" ? (Number.isInteger(it.xi) ? exprHTML(it, v) : mainHTML(it, v)) : formHTML(it, v)) +
    (it.retry && !it.revealed ? '<p class="cnote">Retry: reread the full verb first if you need to.</p>' + fullLink(v) : "");
  const cp = card.querySelector(".cplay, .subs");   // v6.16: the voice button sits by the card's Play button (il/ils: under the forms)
  if (cp) cp.insertAdjacentHTML("beforeend", voiceBtn(it));
}
function renderActions() {
  const it = curItem(); if (!it) return;
  $("#actions").innerHTML = !it.revealed ? '<button class="act reveal" data-act="flip">Show answer<kbd>Space</kbd></button>'
    : '<button class="act miss" data-act="dont">Missed it<kbd>1</kbd></button>' + (session.mode === "sched" ? '<button class="act hard" data-act="hard">Hard<kbd>2</kbd></button>' : "") +
      '<button class="act know" data-act="know">Got it<kbd>3</kbd></button>';
}

/* ---------- study events ---------- */
$("#card").addEventListener("click", e => {
  const it = curItem(); if (!it) return;
  const t = e.target;
  if (t.closest("[data-voice]")) { changeVoice(it); return; }
  const say = t.closest("[data-say]");
  if (say) { say.blur(); speak(sayArg(say), say, it); return; }
  const full = t.closest("[data-full]");
  if (full) { navigate("learn", { verb: full.dataset.full, fromStudy: true }); return; }
  if (!t.closest("button, a, input, select")) onFlip();
});
$("#actions").addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  b.blur();
  const a = b.dataset.act;
  if (a === "know") grade(true); else if (a === "dont") grade(false); else if (a === "hard") grade(true, "hard"); else onFlip();
});
$("#undoBtn").innerHTML = ICON.undo;
$("#studyBack").addEventListener("click", () => navigate(homeOf()));
$("#undoBtn").addEventListener("click", e => { e.currentTarget.blur(); undo(); });

/* ---------- keyboard: Space shows the answer, then 1 Again, 2 Hard, 3 Good ---------- */
const dialogOpen = () => $$("dialog").some(d => d.open);
document.addEventListener("keydown", e => {
  if (currentScreen !== "study" || dialogOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = e.target && e.target.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
  const it = curItem(); if (!it) return;
  const k = e.key;
  if (k === " " || k === "Spacebar" || k === "Enter") { if (k === "Enter" && e.target.closest && e.target.closest("button")) return; e.preventDefault(); if (!e.repeat) onFlip(); }
  else if (k === "1") { e.preventDefault(); if (!e.repeat) grade(false); }
  else if (k === "2") { e.preventDefault(); if (!e.repeat) { if (!it.revealed) onFlip(); else if (session.mode === "sched") grade(true, "hard"); } }
  else if (k === "3") { e.preventDefault(); if (!e.repeat) grade(true); }
  else if (k === "p" || k === "P" || k === "r" || k === "R") { e.preventDefault(); speak(speakText(it), $("#card .cplay .play"), it); }
  else if (k === "u" || k === "U" || k === "Backspace") { e.preventDefault(); undo(); }
  else if (k === "Escape") { e.preventDefault(); navigate(homeOf()); }
});
// Space on a focused button must not also click it.
document.addEventListener("keyup", e => {
  if (currentScreen === "study" && e.key === " " && e.target.closest && e.target.closest("button")) e.preventDefault();
});
