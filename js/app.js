// Verbes: Today and daily tasks, the look-ahead simulation, GitHub sync, schedule settings, navigation and start-up.
// Plain script, no build step. Loaded by index.html in this order: core.js, conjugate.js, audio.js, study.js, screens.js, scheduler.js, app.js.
"use strict";
/* ---------- daily tasks (v6.12) ----------
   Every day from the first day on v6.12 owes one task: one full session. A missed day stays owed and tasks are done
   oldest first; a catch-up task brings that day's new cards as well. Reviews always use the real date, so the spacing
   stays right. Key: frverbs.days { start, done: { taskDate: dateDone } }, synced and backed up. */
let days = { start: "", done: {} };
function cleanDays(o) {
  const d = { start: isObj(o) && isDate(o.start) ? o.start : "", done: {} };
  if (isObj(o) && isObj(o.done)) Object.keys(o.done).forEach(k => { if (isDate(k) && isDate(o.done[k])) d.done[k] = o.done[k]; });
  return d;
}
const saveDays = () => lsSet(KEYS.days, JSON.stringify(days));
function loadDays() {
  try { days = cleanDays(JSON.parse(lsGet(KEYS.days) || "null")); } catch (e) { days = cleanDays(null); }
  if (!days.start) { days.start = todayStr(); saveDays(); }
}
function mergeDays(L, R) {
  // v6.16: the later start wins, so a schedule reset (which starts tasks again on the reset day) clears the missed days everywhere.
  const a = cleanDays(L), b = cleanDays(R), out = { start: [a.start, b.start].filter(isDate).sort().pop() || "", done: Object.assign({}, b.done, a.done) };
  Object.keys(b.done).forEach(k => { if (a.done[k] && b.done[k] < a.done[k]) out.done[k] = b.done[k]; });
  return out;
}
// Tasks still owed, oldest first; today's is owed until it is done.
function owedDays(t) {
  t = t || todayStr(); const out = [];
  if (isDate(days.start)) for (let d = days.start; d <= t; d = addDays(d, 1)) if (!days.done[d]) out.push(d);
  return out;
}
function markTaskDone(d, on) { if (!isDate(d) || days.done[d]) return; days.done[d] = on; saveDays(); }
const dayName = d => parseD(d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
function tasksHTML(t, owed) {
  const strip = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(t, -i), st = d < days.start ? "pre" : days.done[d] ? "done" : d === t ? "today" : "missed";
    const inner = `<b aria-hidden="true">${{ pre: parseD(d).getDate(), done: "✓", today: parseD(d).getDate(), missed: "✕" }[st]}</b><span aria-hidden="true">${esc(parseD(d).toLocaleDateString(undefined, { weekday: "short" }))}</span><span class="sr">${esc(fmtDate(d))}: ${{ pre: "before daily tasks", done: "done", today: "today", missed: "missed, tap to do it now" }[st]}</span>`;
    // v6.16: a missed day is a button that starts that day's session.
    strip.push(st === "missed" ? `<button class="dday d-missed" data-taskday="${d}">${inner}</button>` : `<div class="dday d-${st}">${inner}</div>`);
  }
  const late = owed.filter(d => d < t);
  return `<div class="tasks"><div class="dstrip" role="group" aria-label="The last 7 days">${strip.join("")}</div>` +
    (late.length ? `<p class="tasksline owed"><b>${plural(late.length, "missed day")}.</b> Tap a ✕ to do that day’s session.</p>` : "") + "</div>";
}
/* ---------- Today screen ---------- */
function learnStepHTML(s) {
  const ids = liveIds(blk(s).learnIds), groups = {};
  ids.forEach(id => { const g = BY_ID[id].section; (groups[g] = groups[g] || []).push(id); });
  const heads = Object.keys(groups).map(g => {
    const all = sectionVerbs(g), pos = groups[g].map(id => all.findIndex(v => v.id === id) + 1).sort((a, b) => a - b);
    return `Learning: ${esc(sectionName(g))} (${pos.length === 1 ? "verb " + pos[0] : "verbs " + pos.join(", ")} of ${all.length})`;
  });
  return `<div class="sesshead" id="tHead">${sessHeadHTML(s)}</div>` +
    heads.map(h => `<p class="learnhead">${h}</p>`).join("") +
    `<p class="lede">Open each verb, read the tables and play the audio. Testing starts when you’re ready.</p>` +
    `<div class="btnrow" style="margin:12px 0"><button class="ghost sm" data-today="expand">Expand all</button><button class="ghost sm" data-today="collapse">Collapse all</button></div>` +
    `<div id="todayLearn">${ids.map(id => verbRowHTML(BY_ID[id], todayExpanded, "tv", s)).join("")}</div>` +
    `<button class="primary bigstart" data-today="ready">I’m ready — test me</button>`;
}
let hist = {};
function cleanHist(o) {
  const out = {}; if (!isObj(o)) return out;
  Object.keys(o).forEach(d => {
    if (!isDate(d) || !isObj(o[d])) return;
    const e = {};
    ["irr", "reg"].forEach(k => { const x = o[d][k]; if (isObj(x)) e[k] = { new: (Array.isArray(x.new) ? x.new : []).filter(y => Array.isArray(y) && typeof y[0] === "string").map(y => [y[0], (Array.isArray(y[1]) ? y[1] : []).filter(z => typeof z === "string")]) }; if (e[k] && typeof x.n === "number") e[k].n = x.n; });
    if (isDate(o[d].on)) e.on = o[d].on;   // v6.16: a missed day's session, done later on this date
    if (e.irr || e.reg) out[d] = e;
  });
  return out;
}
function loadHist() { try { return cleanHist(JSON.parse(lsGet(KEYS.history) || "{}")); } catch (e) { return {}; } }
function saveHist() { lsSet(KEYS.history, JSON.stringify(hist)); }
const SECN = ["Irregular", "Regular"], SECK = ["irr", "reg"];
const tenseWord = t => (t === "inf" ? "infinitive" : t === "x" ? "expressions" :(TENSES[t] ? TENSES[t].name.toLowerCase() : t));
function groupForms(keys) {
  const out = [], idx = {};
  keys.forEach(k => {
    const p = k.split("|"), t = p[1] || "inf";
    if (!BY_ID[p[0]]) return;
    if (!(p[0] in idx)) { idx[p[0]] = out.length; out.push([p[0], []]); }
    const a = out[idx[p[0]]][1]; if (a.indexOf(t) < 0) a.push(t);
  });
  return out;
}
function newOf(bi, keys) { keys = keys.filter(k => unitValid(k) && !BY_ID[k.split("|")[0]].pattern); return bi === 0 ? groupForms(keys) : Array.from(new Set(keys)).map(id => [id, []]); }
function histList(e) { return ((e && e.new) || []).filter(x => BY_ID[x[0]] && !BY_ID[x[0]].pattern).map(x => [x[0], x[1].filter(t => t === "inf" || t === "x" || TENSES[t])]); }
function recHist(s, bi) {
  const b = s.blocks[bi]; if (!b) return;
  const keys = liveIds(b.newIds);
  if (!keys.length && !liveIds(b.reviewIds).length) return;
  // A missed day's session is filed under that day, with the date it was really done (v6.16).
  const hd = isDate(s.task) && s.task < s.date ? s.task : s.date;
  const day = hist[hd] || (hist[hd] = {}), k = SECK[bi], e = day[k] || (day[k] = { new: [] });
  if (hd !== s.date) day.on = s.date;
  newOf(bi, keys).forEach(([id, ts]) => {
    const f = e.new.find(x => x[0] === id);
    if (f) ts.forEach(t => { if (f[1].indexOf(t) < 0) f[1].push(t); }); else e.new.push([id, ts]);
  });
  e.n = (e.n || 0) + Object.keys(s.vs).filter(k => s.vs[k].blk === bi && s.vs[k].final).length;
  saveHist();
}
function recordHist(s) { if (s.histDone) return; s.histDone = true; if (s.only === undefined) { recHist(s, 0); recHist(s, 1); } else recHist(s, s.only); }
function vlinks(list) {
  return `<div class="chips">${list.map(([id, ts]) => `<span class="chip"><button class="linkbtn" data-vlink="${esc(id)}" lang="fr">${esc(BY_ID[id].french)}</button>${ts.length ? ` <small>${esc(ts.map(tenseWord).join(", "))}</small>` : ""}</span>`).join("")}</div>`;
}
function secRow(bi, o) {
  const meta = [];
  if (bi === 0 && o.n) meta.push(plural(o.n, "new form"));
  if (bi === 1 && o.list.length) meta.push(plural(o.list.length, "new verb"));
  if (o.reviews) meta.push(plural(o.reviews, "review"));
  if (o.min) meta.push("about " + o.min + " min");
  if (!meta.length && !o.done) meta.push("Nothing due");
  const btn = o.done ? '<span class="tick">✓ Done</span>'
    : o.state === "start" ? `<button class="primary sm" data-sec="start:${bi}">Start</button>`
    : o.state === "continue" ? '<button class="primary sm" data-today="continue">Continue</button>'
    : o.state === "extra" ? `<button class="ghost sm" data-sec="extra:${bi}">Do now</button>` : "";
  return `<div class="sec${o.done ? " isdone" : ""}"><div class="sechead"><b>${SECN[bi]} verbs</b>${btn}</div>${meta.length ? `<p class="vsmall">${meta.join(" · ")}</p>` : ""}${o.list.length ? vlinks(o.list) : ""}</div>`;
}
// A session left unfinished on an earlier day closes when Today next opens: finished cards are already saved, and the
// rest are simply still due.
function closeStaleSession() {
  const s = schedSession(); if (!s || s.done || s.date >= todayStr()) return false;
  lsRemove(KEYS.session); if (session && session.mode === "sched") session = null;
  // v6.14: if every card was answered (only the closing steps were left), the session's task counts as done.
  if (allAnswered(s)) { markTaskDone(s.task, s.date); addNotice(`The session from ${fmtDate(s.date)} was closed. Every card in it was answered, so its task counts as done.`); }
  else addNotice(`The session from ${fmtDate(s.date)} was closed. Cards you finished are saved; the rest are due today.`);
  syncSoon();
  return true;
}
// Every card of the session had its result applied (first try, and any miss later put right).
function allAnswered(s) { const v = isObj(s && s.vs) ? Object.values(s.vs) : []; return !!(s && s.task) && v.length > 0 && v.every(x => x && x.final); }
function renderToday() {
  closeStaleSession();
  const t = todayStr(), body = $("#todayBody");
  $("#todayDate").textContent = parseD(t).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const s = schedSession(), prog = !!(s && !s.done);
  if (prog && s.part === "learn") { body.innerHTML = learnStepHTML(s); return; }
  if (!VERBS_OK.length) { body.innerHTML = '<p class="todayline">No verbs are loaded yet.</p><p class="lede">Add verbs to verbs.js.</p>'; return; }
  const C = avgCosts(), p = plan(t, curState(), C), sim = simulate(10, 1, C, t, false).rows;
  let h = p.held && !prog ? `<div class="notice"><p>${plural(p.held, "review")} will wait for another day: at most ${REVIEW_CAP} a day, the cards most at risk first. New cards pause until you’re caught up.</p></div>` : "";
  { const ds = daysSince(lsGet(KEYS.lastbackup)); if (ds >= 8) h += `<div class="notice warn"><p>Last backup: ${ds === 999 ? "never" : ds + " days ago"}.</p><button class="primary sm" data-today="backup">Save backup now</button></div>`; }
  // One session for the day. Each block shows what it holds; one button starts or continues the whole session.
  const doneB = [0, 1].map(bi => !!(hist[t] && hist[t][SECK[bi]]));
  const rows = [0, 1].map(bi => {
    if (doneB[bi]) return secRow(bi, { done: true, list: histList(hist[t][SECK[bi]]), reviews: 0, min: 0 });
    if (prog) {
      if (s.only !== undefined && s.only !== bi) return "";
      const b = s.blocks[bi];
      return secRow(bi, { list: newOf(bi, liveIds(b.newIds)), n: liveIds(b.newIds).length, reviews: liveIds(b.reviewIds).length, min: 0, state: "" });
    }
    const x = p.blocks[bi], list = newOf(bi, x.newIds), nn = x.newIds.filter(unitValid).length, has = x.reviews.length + list.length > 0;
    return secRow(bi, { list, n: nn, reviews: x.reviews.length, min: has ? Math.max(1, Math.round(x.sec / 60)) : 0, state: "" });
  });
  const todo = [0, 1].filter(bi => !doneB[bi] && (p.blocks[bi].reviews.length + p.blocks[bi].newIds.filter(unitValid).length > 0));
  // Daily tasks: the button always starts the oldest task still owed. Once today's session has run, a further task
  // is a catch-up session with its own new cards.
  const owed = owedDays(t), first = owed[0], late = first && first < t;
  // v6.18 hero: one card with the week, the missed-day note and one big button. First run explains the method instead.
  const forDay = late ? `Start ${dayDiff(first, t) < 7 ? parseD(first).toLocaleDateString(undefined, { weekday: "long" }) : dayName(first)}’s session` : "";
  const firstRun = !prog && !late && !Object.keys(hist).length && !Object.keys(days.done).length, allDone = !prog && !todo.length && !owed.length;
  const go = prog ? '<button class="primary big" data-today="continue">Continue the session</button>'
    : todo.length && !forDay ? `<button class="primary big" data-sec="start:${todo.length === 2 ? "all" : todo[0]}">${firstRun ? "Start your first session" : "Start today’s session"}</button>`
    : owed.length ? `<button class="primary big" data-task>${esc(forDay || "Start today’s session")}</button>` : "";
  const totalMin = prog ? plannedMin(s) : Math.round(todo.reduce((a, bi) => a + p.blocks[bi].sec, 0) / 60);
  h += `<section class="hero todaygo${allDone ? " alldone" : ""}"><h2>${prog ? "Session in progress" : allDone ? "All done for today" : firstRun ? "Learn French verbs out loud, about 30 minutes a day" : "Today’s session"}</h2>` +
    (allDone ? `<p class="sub">${plural(sim[1] ? sim[1].reviews : 0, "review")} due tomorrow.</p>` : totalMin ? `<p class="sub">About ${totalMin} min${prog ? " in all" : ""}</p>` : "") +
    (firstRun ? '<ol class="steps"><li><span>Each day the app picks your cards: new verbs, then the ones you’re about to forget.</span></li><li><span>Read or listen, then <b>say the answer out loud</b>.</span></li><li><span>Show the answer and mark how it went. Cards you miss come back sooner.</span></li></ol>' : tasksHTML(t, owed)) +
    go + (allDone ? '<button class="ghost wide" data-tab="library">Practise a verb in the Library</button>' : "") + "</section>" +
    `<h2 class="sect">${allDone ? "Done today" : "In today’s session"}</h2><div class="list">${rows.join("")}</div>`;
  const extraOK = [0, 1].map(bi => !prog && hist[t] && hist[t][SECK[bi]] && selectNew(bi, t, curState(), C, 0).ids.length > 0);
  h += `<details class="fold"><summary>Coming up <small>next ${plural(sim.length - 1, "day")}</small></summary>`;
  sim.slice(1).forEach((r, i) => {
    h += `<section class="day"><h3 class="dayh">${esc(fmtDate(r.date))}${i === 0 ? " <small>Tomorrow</small>" : ""}</h3><div class="list">` +
      [0, 1].map(bi => secRow(bi, { list: newOf(bi, bi === 0 ? r.pa : r.pb), n: r.pa.length, reviews: 0, min: 0, state: i === 0 && extraOK[bi] ? "extra" : "" })).join("") + "</div></section>";
  });
  h += "</details>";
  const hdays = Object.keys(hist).filter(isDate).sort().reverse();
  if (hdays.length) {
    h += `<details class="fold hist"><summary>History <small>${plural(hdays.length, "day")}</small></summary><div class="list">` + hdays.map(d => {
      const e = hist[d], ticks = [0, 1].filter(bi => e[SECK[bi]]).map(bi => "✓ " + SECN[bi]).join("  ");
      return `<div class="sec isdone"><div class="sechead"><b>${esc(fmtDate(d))}${e.on ? ` <small>done ${esc(fmtDate(e.on))}</small>` : ""}</b><span class="tick">${ticks}</span></div>` +
        [0, 1].filter(bi => e[SECK[bi]]).map(bi => { const l = histList(e[SECK[bi]]); return l.length ? `<p class="vsmall">${SECN[bi]}</p>${vlinks(l)}` : ""; }).join("") + "</div>";
    }).join("") + "</div></details>";
  }
  body.innerHTML = h;
}
$("#scr-today").addEventListener("click", e => {
  const t = e.target;
  const vl = t.closest("[data-vlink]"); if (vl) { navigate("learn", { scope: "all", verb: vl.dataset.vlink }); return; }
  const sc = t.closest("[data-sec]");
  if (sc) {
    closeStaleSession();
    const cur = schedSession();
    if (cur && !cur.done) { resumeSched(); return; }
    const a = sc.dataset.sec.split(":");
    (async () => {
      if (syncCfg()) { toast("Syncing…"); await Promise.race([syncNow("start"), new Promise(r => setTimeout(r, 8000))]); }
      const again = schedSession(); if (again && !again.done) { resumeSched(); return; }
      session = buildSession(a[1] === "all" ? undefined : Number(a[1]), a[0] === "extra");
      if (a[0] !== "extra") { session.task = owedDays()[0] || null; saveSession(); }
      nextPart();
    })();
    return;
  }
  // A further task today (catch-up, or today's after a catch-up), or a tapped missed day (v6.16): a whole session with its
  // own new cards. Its cards are graded as real reviews on today's date; the session counts for the day it was done for.
  const tk = t.closest("[data-task], [data-taskday]");
  if (tk) {
    closeStaleSession();
    const cur = schedSession(); if (cur && !cur.done) { resumeSched(); return; }
    (async () => {
      if (syncCfg()) { toast("Syncing…"); await Promise.race([syncNow("start"), new Promise(r => setTimeout(r, 8000))]); }
      const again = schedSession(); if (again && !again.done) { resumeSched(); return; }
      const today = todayStr(), extra = Array.isArray(fsched.newLog[today]) || Array.isArray(schedule.newLog[today]);
      session = buildSession(undefined, extra); session.task = tk.dataset.taskday || owedDays()[0] || null; saveSession();
      nextPart();
    })();
    return;
  }
  const b = t.closest("[data-today]");
  if (b) {
    const a = b.dataset.today;
    if (a === "backup") { exportData(true); renderToday(); }
    else if (a === "continue") resumeSched();
    else if (a === "ready") { session = schedSession(); if (session) enterPart("test"); }
    else if (a === "expand" || a === "collapse") {
      const s = schedSession();
      if (a === "expand" && s) liveIds(blk(s).learnIds).forEach(id => todayExpanded.add(id)); else todayExpanded.clear();
      renderToday();
    } else if (a === "library") navigate("library");
    return;
  }
  const say = t.closest("[data-say]"); if (say) { speak(sayArg(say), say); return; }
  const tg = t.closest("[data-toggle]"); if (tg) { toggleVerbIn($("#todayLearn"), todayExpanded, "tv", tg.dataset.toggle); return; }
  const g = t.closest("[data-guide]"); if (g) { navigate("guide", { tense: g.dataset.guide }); return; }
  const pv = t.closest("[data-practise-verb]"); if (pv) startPractice(BY_ID[pv.dataset.practiseVerb]);
});
document.addEventListener("visibilitychange", () => { if (!document.hidden && currentScreen === "today") renderToday(); });

/* ---------- simulation (works on a copy; never saved) ---------- */
function rng(seed) { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// skip: optional set of day indexes on which no session happens (to test breaks).
function simulate(days, passRate, C, start, stopWhenAllIn, skip) {
  const S = JSON.parse(JSON.stringify(curState()));
  const rnd = rng(20261018), rows = [];
  let d = start, allIn = null;
  for (let i = 0; i < days; i++) {
    if (skip && skip.has(i)) { rows.push({ date: d, pa: [], pb: [], reviews: 0, added: 0, min: 0, minI: 0, minR: 0, held: 0, skipped: true }); d = addDays(d, 1); continue; }
    const p = plan(d, S, C), [a, b] = p.blocks;
    a.picked.forEach(k => { S.forms[k] = { step: 0, enc: 0, due: d, intro: d }; });
    b.picked.forEach(id => { S.verbs[id] = { step: 0, enc: 0, due: d, intro: d }; });
    S.fNewLog[d] = (S.fNewLog[d] || []).concat(a.picked); S.newLog[d] = (S.newLog[d] || []).concat(b.picked);
    const secs = [0, 0];
    p.blocks.forEach((x, bi) => {
      const run = (k, isNew) => {
        const e = unitStore(S, k)[k], c = unitCost(k, C, isNew ? "en-fr" : (e.dir || "en-fr")), pass = rnd() < passRate;
        secs[bi] += c + (pass ? 0 : c * 0.5) + (settings.secondPass && isNew ? C.listen : 0);
        applyResult(e, pass, d);
      };
      x.reviews.forEach(k => run(k, false)); x.newIds.forEach(k => run(k, true));
      x.learnIds.forEach(id => { secs[bi] += learnCost(BY_ID[id]); });
    });
    rows.push({ date: d, pa: a.picked.slice(), pb: b.picked.slice(), reviews: a.reviews.length + b.reviews.length, added: a.picked.length + b.picked.length, min: (secs[0] + secs[1]) / 60, minI: secs[0] / 60, minR: secs[1] / 60, held: p.held || 0 });
    if (!allIn && VERBS_OK.length && VERBS_OK.every(v => introduced(S, v))) { allIn = d; if (stopWhenAllIn) break; }
    d = addDays(d, 1);
  }
  return { rows, allIn };
}
/* ---------- GitHub sync ---------- */
let syncing = false, syncTimer = null, syncErr = "", syncNotified = false;
const b64 = x => { const b = new TextEncoder().encode(x); let o = ""; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(o); };
const unb64 = x => { const o = atob(x.replace(/\s/g, "")), b = new Uint8Array(o.length); for (let i = 0; i < o.length; i++) b[i] = o.charCodeAt(i); return new TextDecoder().decode(b); };
function syncCfg() { try { const c = JSON.parse(lsGet(KEYS.sync) || "null"); return isObj(c) && c.user && c.repo && c.token ? c : null; } catch (e) { return null; } }
const ghUrl = c => `https://api.github.com/repos/${encodeURIComponent(c.user)}/${encodeURIComponent(c.repo)}/contents/${c.path || "frverbs-data.json"}`;
function ghFetch(c, url, opts) {
  opts = opts || {};
  opts.headers = Object.assign({ Authorization: "Bearer " + c.token, Accept: "application/vnd.github+json" }, opts.headers || {});
  opts.cache = "no-store";
  return fetch(url, opts);
}
const okEntry = e => isObj(e) && Number.isInteger(e.step) && e.step >= 0 && e.step <= 8 && isDate(e.due);
function better(a, b) {
  if (!a) return b; if (!b) return a;
  const ea = a.enc || 0, eb = b.enc || 0;
  if (ea !== eb) return ea > eb ? a : b;
  const la = a.lastDate || "", lb = b.lastDate || "";
  if (la !== lb) return la > lb ? a : b;
  return (a.step || 0) >= (b.step || 0) ? a : b;
}
function mergeUnits(L, R) {
  const out = {};
  Object.keys(R || {}).concat(Object.keys(L || {})).forEach(k => { if (k in out) return; const e = better(okEntry(L && L[k]) ? L[k] : null, okEntry(R && R[k]) ? R[k] : null); if (e) out[k] = e; });
  return out;
}
function mergeLogs(L, R) {
  const out = {};
  [L, R].forEach(o => { if (!isObj(o)) return; Object.keys(o).forEach(d => { if (!isDate(d) || !Array.isArray(o[d])) return; out[d] = Array.from(new Set((out[d] || []).concat(o[d].filter(x => typeof x === "string")))); }); });
  return out;
}
function mergeHist(L, R) {
  const out = cleanHist(L), r = cleanHist(R);
  Object.keys(r).forEach(d => {
    out[d] = out[d] || {};
    if (r[d].on && !out[d].on) out[d].on = r[d].on;
    ["irr", "reg"].forEach(k => {
      if (!r[d][k]) return;
      const a = out[d][k]; if (!a) { out[d][k] = r[d][k]; return; }
      r[d][k].new.forEach(([id, ts]) => { const f = a.new.find(x => x[0] === id); if (f) ts.forEach(t => { if (f[1].indexOf(t) < 0) f[1].push(t); }); else a.new.push([id, ts]); });
      if (typeof r[d][k].n === "number") a.n = Math.max(a.n || 0, r[d][k].n);
    });
  });
  return out;
}
const syncCore = o => [o.forms, o.verbs, o.fNewLog, o.newLog, o.hist, o.days, o.session, o.study];
const stable = o => JSON.stringify(o, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => (a[x] = v[x], a), {}) : v));
function syncPayload() { return { app: "french-verbs-sync", v: 1, savedAt: new Date().toISOString(), forms: fsched.forms, verbs: schedule.verbs, fNewLog: fsched.newLog, newLog: schedule.newLog, hist,
  days, session: sessRaw(), study: { at: lsGet(KEYS.studyat) || "", s: studyOf(settings) } }; }
function sessRaw() { try { const o = JSON.parse(lsGet(KEYS.session) || "null"); return isObj(o) ? o : null; } catch (e) { return null; } }
function applyRemote(R) {
  fsched.forms = mergeUnits(fsched.forms, R.forms); schedule.verbs = mergeUnits(schedule.verbs, R.verbs);
  fsched.newLog = mergeLogs(fsched.newLog, R.fNewLog); schedule.newLog = mergeLogs(schedule.newLog, R.newLog);
  hist = mergeHist(hist, R.hist);
  saveForms(); saveSchedule(); saveHist();
  // v6.12: daily tasks, study settings (newest change wins) and the session in progress (newest wins), so the other
  // device opens exactly where this one stopped.
  if (isObj(R.days)) { days = mergeDays(days, R.days); saveDays(); }
  if (isObj(R.study) && isObj(R.study.s) && R.study.at && R.study.at > (lsGet(KEYS.studyat) || "")) {
    const c = cleanSettings(Object.assign({}, settings, R.study.s)); STUDY_KEYS.forEach(k => { settings[k] = c[k]; });
    lsSet(KEYS.studyat, R.study.at); saveSettings(true);
  }
  const L = sessRaw();
  // v6.14: a session from an earlier day is never brought back (it was closed); if every card in it was answered,
  // its task counts as done. Today's sessions follow the newest copy.
  if (isObj(R.session) && isDate(R.session.date) && R.session.date < todayStr()) { if (allAnswered(R.session)) markTaskDone(R.session.task, R.session.date); }
  else if (isObj(R.session) && (R.session.u || 0) > ((L && L.u) || 0)) {
    lsSet(KEYS.session, JSON.stringify(R.session));
    if (!session || session.mode === "sched") { session = restoreSession(R.session); if (currentScreen === "study") resumeSched(); }
  }
}
function setSyncStatus(m) { const el = $("#syncStatus"); if (el) el.textContent = m; }
function syncIdleText() {
  const c = syncCfg(), at = lsGet(KEYS.syncat);
  return syncErr ? syncErr : c ? `Connected to ${c.user}/${c.repo}.` + (at ? " Last synced " + new Date(at).toLocaleString() + "." : "") : "Not connected.";
}
async function syncNow(why) {
  const c = syncCfg(); if (!c || syncing) return false;
  syncing = true; setSyncStatus("Syncing…");
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await ghFetch(c, ghUrl(c));
      let sha = null, remote = null;
      if (r.status === 404) { /* no file yet */ }
      else if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? "GitHub refused the token. Check it hasn’t expired and has Contents: Read and write." : "GitHub error " + r.status);
      else {
        const j = await r.json(); sha = j.sha;
        let txt = j.content ? unb64(j.content) : "";
        if (!txt) { const r2 = await ghFetch(c, ghUrl(c), { headers: { Accept: "application/vnd.github.raw+json" } }); txt = await r2.text(); }
        try { remote = JSON.parse(txt); } catch (e) { throw new Error("The synced file on GitHub is damaged."); }
      }
      if (remote && remote.app === "french-verbs-sync") applyRemote(remote);
      const mine = syncPayload();
      if (!(remote && stable(syncCore(remote)) === stable(syncCore(mine)))) {
        const body = { message: "Verbes sync", content: b64(JSON.stringify(mine)) };
        if (sha) body.sha = sha;
        const p = await ghFetch(c, ghUrl(c), { method: "PUT", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
        if (p.status === 409 || p.status === 422) continue;
        if (!p.ok) throw new Error(p.status === 404 ? "Repository not found, or the token can’t write to it." : p.status === 401 || p.status === 403 ? "GitHub refused the token. Check it has Contents: Read and write." : "GitHub error " + p.status);
      }
      if (why !== "auto") await syncLog(c).catch(() => {});   // the review log goes on open, switch, close and finish
      lsSet(KEYS.syncat, new Date().toISOString()); syncErr = ""; syncNotified = false;
      setSyncStatus(syncIdleText());
      return true;
    }
    throw new Error("Two devices wrote at once. Try again.");
  } catch (e) {
    syncErr = e instanceof TypeError ? "Offline. Your progress is safe on this device and will sync later." : "Sync failed: " + (e && e.message ? e.message : e);
    setSyncStatus(syncErr);
    if (!(e instanceof TypeError) && !syncNotified) { syncNotified = true; addNotice(syncErr + " (Settings > Sync)"); }
    return false;
  } finally { syncing = false; }
}
// The review log, one file per month (frverbs-log-2026-11.json) so each stays small. A month is fetched only when its
// file changed since this device last saw it, and written only when this device has records the file lacks.
async function syncLog(c) {
  const base = `https://api.github.com/repos/${encodeURIComponent(c.user)}/${encodeURIComponent(c.repo)}/contents/`;
  const r = await ghFetch(c, base); if (!r.ok) return;
  const list = await r.json(), remote = {};
  (Array.isArray(list) ? list : []).forEach(f => { const m = /^frverbs-log-(\d{4}-\d\d)\.json$/.exec((f && f.name) || ""); if (m) remote[m[1]] = f.sha; });
  let seen = {}; try { seen = JSON.parse(lsGet(KEYS.logsync) || "{}") || {}; } catch (e) {}
  await loadLog();
  const byM = () => { const o = {}; LOG.forEach(x => { if (x && isDate(x.d)) (o[x.d.slice(0, 7)] = o[x.d.slice(0, 7)] || []).push(x); }); return o; };
  let local = byM();
  for (const m of Array.from(new Set(Object.keys(local).concat(Object.keys(remote)))).sort()) {
    const s = seen[m] || {}, sha = remote[m] || null, url = base + `frverbs-log-${m}.json`;
    let n = s.n || 0, now = sha;
    if (sha && sha !== s.sha) {
      const g = await ghFetch(c, url, { headers: { Accept: "application/vnd.github.raw+json" } });
      if (!g.ok) continue;
      let recs; try { const j = JSON.parse(await g.text()); recs = Array.isArray(j.recs) ? j.recs.filter(okLogRec) : []; } catch (e) { continue; }
      if (recs.length) await logDB.merge(recs);
      n = recs.length; local = byM();
    }
    const mine = local[m] || [];
    if (mine.length > n) {
      const body = { message: "Verbes log " + m, content: b64(JSON.stringify({ app: "french-verbs-log", month: m, recs: mine })) };
      if (sha) body.sha = sha;
      const p = await ghFetch(c, url, { method: "PUT", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
      if (!p.ok) continue;   // tried again at the next sync
      try { now = (await p.json()).content.sha; } catch (e) { now = null; }
      n = mine.length;
    }
    seen[m] = { sha: now, n };
  }
  lsSet(KEYS.logsync, JSON.stringify(seen));
}
// After each card: a few seconds later, so the other device is up to date within moments (v6.12; was 20 s).
function syncSoon() { if (!syncCfg()) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow("auto"), 3000); }
function syncHTML() {
  const f = (id, label, type) => `<div class="srow col"><label class="slabel" for="${id}">${label}</label><input id="${id}" type="${type || "text"}" autocomplete="off" autocapitalize="off" spellcheck="false" style="min-height:44px;border:1px solid var(--line);border-radius:10px;padding:0 12px;background:var(--paper)"></div>`;
  return `<section class="sgroup"><h2>Sync between devices (GitHub)</h2><p class="shelp">Keeps your progress the same on your laptop and phone, using a private GitHub repository you own. Audio settings stay separate on each device. Use one device at a time.</p>` +
    f("syUser", "GitHub username") + f("syRepo", "Repository name") + f("syToken", "Access token", "password") +
    `<div class="btnrow wrap" style="margin-top:10px"><button class="primary sm" id="syncSave">Save and sync</button><button class="ghost sm" id="syncNow">Sync now</button><button class="ghost sm" id="syncOff">Disconnect</button></div><p class="shelp" id="syncStatus"></p>` +
    `<details class="shelpbox"><summary>How to set this up (about 5 minutes)</summary>` +
    `<p><b>1. Make the repository.</b> On github.com press + then New repository. Name it <b>verbs-data</b>, choose <b>Private</b>, tick <b>Add a README file</b>, then Create repository.</p>` +
    `<p><b>2. Make a token.</b> Click your profile picture, then Settings, then Developer settings, then Personal access tokens, then Fine-grained tokens, then Generate new token. Name it Verbes and pick the longest expiry allowed. Under Repository access choose <b>Only select repositories</b> and pick verbs-data. Under Repository permissions set <b>Contents</b> to <b>Read and write</b>. Generate the token and copy it now; GitHub shows it only once.</p>` +
    `<p><b>3. Connect.</b> Type your username, verbs-data and the token above, then press Save and sync. Do the same on your other device.</p>` +
    `<p>The token stays on that device and is never put in backup files. If a device is lost, delete the token on GitHub. When a token expires, make a new one and paste it here.</p></details></section>`;
}
function refreshSyncUI() {
  const c = syncCfg();
  if ($("#syUser") && c && !$("#syUser").value) { $("#syUser").value = c.user; $("#syRepo").value = c.repo; $("#syToken").placeholder = "Saved on this device"; }
  setSyncStatus(syncIdleText());
  const ds = daysSince(lsGet(KEYS.lastbackup));
  if ($("#backupInfo")) $("#backupInfo").textContent = "Last backup: " + (ds === 999 ? "never" : ds === 0 ? "today" : ds + " days ago") + ".";
}
function wireSync() {
  $("#settingsBody").addEventListener("click", async e => {
    if (e.target.closest("#syncSave")) {
      const old = syncCfg(), user = $("#syUser").value.trim(), repo = $("#syRepo").value.trim(), tok = $("#syToken").value.trim() || (old ? old.token : "");
      if (!user || !repo || !tok) { setSyncStatus("Fill in the username, repository name and token."); return; }
      lsSet(KEYS.sync, JSON.stringify({ user, repo, token: tok, path: "frverbs-data.json" })); $("#syToken").value = "";
      if (await syncNow("save")) toast("Synced.");
    } else if (e.target.closest("#syncNow")) {
      if (!syncCfg()) { setSyncStatus("Not connected yet."); return; }
      if (await syncNow("manual")) toast("Synced.");
    } else if (e.target.closest("#syncOff")) { lsRemove(KEYS.sync); lsRemove(KEYS.syncat); setSyncStatus("Disconnected. The token was removed from this device."); }
  });
}

/* ---------- schedule settings ---------- */
function schedSettingsHTML() {
  const nums = (a, f) => a.map(n => [String(n), f ? f(n) : String(n)]);
  return `<section class="sgroup"><h2>Daily session</h2>` +
    segRow("budget", "Minutes per day", nums([20, 25, 30, 35, 40, 45]), "One session a day, within about this time. Reviews come first (at most 120 a day, the cards most at risk first); new cards fill the time that is left.") +
    segRow("maxNewForms", "New irregular forms per day, at most", nums([10, 15, 20, 25, 30]), "Introduced verb by verb in rank order: the infinitive, then présent (je to ils), then the other tenses.") +
    segRow("maxNew", "New regular verbs per day, at most", nums([2, 4, 6, 8, 10, 12])) +
    switchRow("secondPass", "Second pass", "At the end of each block, one more go at today’s new cards (as listening) and at every card you missed or marked Hard. It never changes when a card is next due.") +
    `</section>`;
}

/* =========================================================================
   NAVIGATION
   ========================================================================= */
let currentScreen = "";
const SCREENS = ["today", "library", "study", "guide", "settings"];
// Two tabs. Settings sit behind the gear on Today; a verb's page opens in the Library.
const TAB_OF = { today: "today", library: "library", guide: "library", settings: "today" };
function showScreen(name) {
  if (currentScreen === "study" && name !== "study") stopSpeech();
  SCREENS.forEach(s => { $("#scr-" + s).hidden = s !== name; });
  currentScreen = name;
  $("#tabs").hidden = name === "study";
  document.body.classList.toggle("in-study", name === "study");
  $$("#tabs [data-tab]").forEach(b => b.setAttribute("aria-current", b.dataset.tab === TAB_OF[name] ? "page" : "false"));
  $$(".subnav [data-tab]").forEach(b => b.setAttribute("aria-current", b.dataset.tab === name ? "page" : "false"));
}
function navigate(name, extra) {
  const st = Object.assign({ screen: name }, extra || {});
  try { history.pushState(st, ""); } catch (e) {}
  route(st);
}
function route(st) {
  st = st || {};
  let name = st.screen === "learn" || SCREENS.includes(st.screen) ? st.screen : "library";
  // A verb link ("learn") opens that verb's page in the Library, with the search cleared.
  if (name === "learn") {
    name = "library";
    if (st.verb && BY_ID[st.verb]) { libF.q = ""; setLibType("all"); $("#libSearch").value = ""; libOpen.add(st.verb); }
  }
  if (name === "study" && !curItem()) name = session && session.mode === "sched" ? "today" : "library";
  if (name === "today") renderToday();
  else if (name === "library") renderLibrary();
  else if (name === "study") renderStudy(false);
  else if (name === "guide") renderGuide();
  else if (name === "settings") syncSettingsUI();
  showScreen(name);
  if (name === "library" && st.verb && document.getElementById("lb-" + st.verb)) {
    document.getElementById("lb-" + st.verb).scrollIntoView({ block: "start" });
  } else if (name === "guide" && st.tense && document.getElementById("g-" + st.tense)) {
    const el = document.getElementById("g-" + st.tense);
    el.scrollIntoView({ block: "start" });
    if (animOn()) { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); }
  } else window.scrollTo(0, 0);
}
window.addEventListener("popstate", e => route(e.state || { screen: "library" }));
document.addEventListener("click", e => { const b = e.target.closest(".tabs [data-tab], .subnav [data-tab], .pagehead [data-tab], .alldone [data-tab]"); if (b && b.dataset.tab !== currentScreen) navigate(b.dataset.tab); });
document.addEventListener("click", e => {
  const j = e.target.closest("[data-jump]"), sec = j && j.closest(".lbody, body").querySelector(`.ltense[data-t="${j.dataset.jump}"]`);
  if (sec) { sec.scrollIntoView({ block: "start", behavior: animOn() ? "smooth" : "auto" }); return; }
  const b = e.target.closest("[data-dismiss]");
  if (b) { const i = notices.findIndex(n => n.id === b.dataset.dismiss); if (i >= 0) notices.splice(i, 1); renderNotices(); }
});

/* =========================================================================
   START
   ========================================================================= */
function showFatal(msg) {
  const f = $("#fatal");
  f.hidden = false;
  f.innerHTML = `<h1>Verbes can’t start</h1><p>${esc(msg)}</p><p>Your saved progress is untouched. Fix the problem and reload the page.</p>`;
  SCREENS.forEach(s => { $("#scr-" + s).hidden = true; });
  $("#tabs").hidden = true;
}
function init() {
  settings = loadSettings();
  if (lsGet(KEYS.studysnap) === null) lsSet(KEYS.studysnap, JSON.stringify(studyOf(settings)));   // so the first change syncs (v6.12)
  schedule = loadSchedule();
  fsched = loadForms();
  hist = loadHist();
  timing = loadTiming();
  loadData();
  if (FATAL) { showFatal(FATAL); return; }
  loadDays();
  buildSettings();
  wireSettings();
  wireSync();
  loadLog();
  aiDB.open().then(syncSettingsUI);
  loadManifest().then(syncSettingsUI);
  // v6.19: offline opening for the home-screen app, on the live site only (localhost stays uncached for development).
  if (location.protocol === "https:" && navigator.serviceWorker) navigator.serviceWorker.register("sw.js").catch(() => {});
  const raw = loadSessionRaw();
  if (raw) session = restoreSession(raw);
  if (synth) {
    loadVoices();
    if (synth.addEventListener) synth.addEventListener("voiceschanged", loadVoices); else synth.onvoiceschanged = loadVoices;
    [250, 1000, 2500, 5000].forEach(ms => setTimeout(loadVoices, ms));
  }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
  renderNotices();
  try { history.replaceState({ screen: "today" }, ""); } catch (e) {}
  route({ screen: "today" });
  window.addEventListener("storage", e => { if (e.key && e.key.indexOf("frverbs.") === 0 && e.key.indexOf(KEYS.backup) !== 0 && e.key !== KEYS.syncat) addNotice("Verbes seems to be open in another tab. Use one tab at a time, or progress can be overwritten."); });
  setTimeout(() => { if (synth && !voices.length) addNotice("No French voice found on this device, so lines that aren’t recorded can’t be played."); }, 6000);
  document.addEventListener("visibilitychange", () => {
    if (!syncCfg()) return;
    if (document.hidden) syncNow("hide"); else syncNow("show").then(() => { if (currentScreen === "today" && !(session && session.mode === "sched" && !session.done)) renderToday(); });
  });
  if (syncCfg()) syncNow("open").then(() => { if (currentScreen === "today") renderToday(); });
  window.addEventListener("error", e => { if (e && e.filename && /verbs\.js/i.test(e.filename)) return; toast("Something went wrong: " + (e.message || "unknown error")); });
}
try { init(); }
catch (e) { showFatal("Something went wrong while starting: " + (e && e.message || e)); }

// Exposed for checking from the browser console.
window.__verbes = { get verbs() { return VERBS_OK; }, get problems() { return PROBLEMS; }, get settings() { return settings; }, get schedule() { return schedule; }, get formsched() { return fsched; }, curState, avgCosts, get session() { return session; }, plan: (d) => plan(d || todayStr(), curState(), avgCosts()), simulate, formHTML, mainHTML, tableHTML, syncNow, mergeUnits };
