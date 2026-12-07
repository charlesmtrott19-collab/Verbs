// Verbes: Library, verb pages, Tense guide, Settings page, export, import and reset.
// Plain script, no build step. Loaded by index.html in this order: core.js, conjugate.js, audio.js, study.js, screens.js, scheduler.js, app.js.
"use strict";
/* =========================================================================
   LIBRARY
   ========================================================================= */
const libF = { q: "", type: "all" }, libOpen = new Set();
function libRowHTML(v, st) {
  const open = libOpen.has(v.id);
  return `<section class="lverb" id="lb-${esc(v.id)}"><button class="lrow" data-libtoggle="${esc(v.id)}" aria-expanded="${open}"><span class="lname"><span class="lfr" lang="fr">${esc(v.french)}</span><span class="ldash"> — </span><span>${esc(v.english)}</span></span>` +
    `${tenseDots(st)}<span class="lmeta">${esc(st.label)}${st.due ? " · " + esc(fmtDate(st.due)) : ""}</span><span class="lchev">${ICON.chev}</span></button><div class="lbody"${open ? "" : " hidden"}>${open ? verbDetailHTML(v) : ""}</div></section>`;
}
function libList() {
  const q = deacc(norm(libF.q)), ord = schedSections();
  return VERBS_OK.filter(v => (libF.type === "all" || (libF.type === "irregular" ? v.type === "irregular" : v.section === libF.type)) &&
    (!q || deacc(norm(v.french + " " + v.english + " " + v.id)).indexOf(q) >= 0))
    .sort((a, b) => ord.indexOf(a.section) - ord.indexOf(b.section) || a.rankNum - b.rankNum)
    .map(v => ({ v, st: verbStatus(v) }));
}
function renderLibList() {
  const list = libList();
  $("#libCount").textContent = `${plural(list.length, "verb")} shown.`;
  $("#libList").innerHTML = list.length ? list.map(x => libRowHTML(x.v, x.st)).join("")
    : `<div class="empty"><b>No verbs match${libF.q ? ` “${esc(libF.q)}”` : " this filter"}</b><p>Try the English word, another spelling or All.</p><button class="ghost" data-clearsearch>Clear search</button></div>`;
}
function setLibType(v) { libF.type = v; $$("#libTypes [data-type]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.type === v))); }
// How far through the verb bank you are: verbs whose every card has been introduced.
function bankText() {
  const n = VERBS_OK.length, done = VERBS_OK.filter(v => introduced(curState(), v)).length;
  const pc = n ? Math.round(done / n * 100) : 0;
  return `<b>${done} of ${plural(n, "verb")} learnt</b><span class="bar" aria-hidden="true"><i style="width:${pc}%"></i></span><span class="lsub">${pc}%. A verb counts once all its cards have been introduced. Tap a verb for its tables.</span>`;
}
function renderLibrary() {
  $("#libLede").innerHTML = VERBS_OK.length ? bankText() : "No verbs are loaded yet. Add them to verbs.js.";
  $("#problems").innerHTML = PROBLEMS.length ? `<details class="problems" open><summary>${plural(PROBLEMS.length, "problem")} in verbs.js. These parts were skipped; everything else loaded.</summary><ul>${PROBLEMS.map(p => `<li><b>${esc(p.where)}</b>: ${esc(p.errs.join("; "))}.</li>`).join("")}</ul></details>` : "";
  const it = curItem();
  $("#resume").innerHTML = it ? `<div class="resume"><p>${session.mode === "sched" ? "Session" : `Practice: <b>${esc(session.title)}</b>,`} card ${session.idx + 1} of ${session.queue.length}.</p><button class="primary sm" data-resume>Back to your ${session.mode === "sched" ? "session" : "card"}</button></div>` : "";
  renderLibList();
  loadLog().then(() => { if (currentScreen === "library") renderLibList(); });
}
$("#libSearch").addEventListener("input", e => { libF.q = e.target.value; renderLibList(); });

$("#scr-library").addEventListener("click", e => {
  const t = e.target;
  const pv = t.closest("[data-practise-verb]"); if (pv) { startPractice(BY_ID[pv.dataset.practiseVerb]); return; }
  const ty = t.closest("[data-type]"); if (ty) { setLibType(ty.dataset.type); renderLibList(); return; }
  if (t.closest("[data-clearsearch]")) { libF.q = ""; $("#libSearch").value = ""; setLibType("all"); renderLibList(); return; }
  const say = t.closest("[data-say]"); if (say) { speak(sayArg(say), say); return; }
  const tg = t.closest("[data-libtoggle]"); if (tg) { toggleVerbIn($("#libList"), libOpen, "lb", tg.dataset.libtoggle, undefined); return; }
  const g = t.closest("[data-guide]"); if (g) { navigate("guide", { tense: g.dataset.guide }); return; }
  if (t.closest("[data-resume]")) navigate("study");
});

/* =========================================================================
   VERB PAGES (tables, family, expressions)
   ========================================================================= */
// "Like prendre" on a family member; "Same pattern: apprendre, comprendre" on the verb the family is named after.
function familyText(v) {
  if (v.family) return v.family.charAt(0).toUpperCase() + v.family.slice(1);
  const kids = VERBS_OK.filter(x => x.family === "like " + v.french);
  return kids.length ? "Same pattern: " + kids.map(x => x.french).join(", ") : "";
}
function expressionsHTML(v) {
  if (!v.expressions.length) return "";
  return `<div class="ltense"><div class="lthead"><h3>Common expressions</h3></div><table class="conj persons"><tbody>` +
    v.expressions.map(x => `<tr><td class="c-fr" lang="fr">${esc(x.fr)}</td><td class="c-en">${esc(x.en)}</td><td class="c-ph">${esc(x.phon)}</td><td class="c-pl">${playBtn(x.fr, "", x.fr)}</td></tr>`).join("") + "</tbody></table></div>";
}
function verbDetailHTML(v) {
  const regular = v.type === "regular", fam = familyText(v);
  let h = `<div class="vhead"><div><div class="vfr" lang="fr">${esc(v.french)}</div><div class="vph">${esc(v.phonetic)}</div><div class="ven">${esc(v.english)}</div>` +
    `<p class="vmeta">${esc(typeName(v))}, importance ${esc(v.rank)}${v.auxiliary === "être" ? ", takes être in the passé composé" : ""}${v.impersonal ? ", used only with il (impersonal)" : ""}${fam ? ". " + esc(fam) : ""}</p></div>${playBtn(v.french, "Play")}</div>` +
    `<div class="vbtns"><button class="primary sm" data-practise-verb="${esc(v.id)}">Practise <span lang="fr">${esc(v.french)}</span></button><p class="shelp">Practice doesn’t change your daily schedule.</p></div>` +
    `<nav class="tjump" aria-label="Tenses">${TENSE_KEYS.map(t => `<button data-jump="${esc(t)}" lang="fr">${esc(TENSES[t].name)}</button>`).join("")}</nav>` + expressionsHTML(v);
  TENSE_KEYS.forEach(t => {
    const tab = v.tables[t];
    h += `<div class="ltense" data-t="${esc(t)}"><div class="lthead"><h3>${esc(TENSES[t].name)}</h3><span class="gloss">${esc(GLOSS[t] || "")}</span><button class="linkbtn sm" data-guide="${esc(t)}">How it works</button>${playAllBtn(tab.rows, "Play all")}</div>` +
      (regular && tab.rule ? `<p class="rule">${esc(tab.rule)}</p>` : "") +
      tableHTML(tab.rows, { en: true, phon: true, hl: regular && tab.source === "rules" }) + "</div>";
  });
  return h;
}
function verbRowHTML(v, set, prefix) {
  const open = set.has(v.id);
  return `<section class="lverb" id="${prefix}-${esc(v.id)}"><button class="lrow" data-toggle="${esc(v.id)}" aria-expanded="${open}"><span class="lname"><span>${esc(v.english)}</span><span class="ldash"> — </span><span class="lfr" lang="fr">${esc(v.french)}</span></span>${v.test ? '<span class="tag">test</span>' : ""}<span class="lchev">${ICON.chev}</span></button><div class="lbody"${open ? "" : " hidden"}>${open ? verbDetailHTML(v) : ""}</div></section>`;
}
function toggleVerbIn(root, set, prefix, id, open) {
  const sec = root && document.getElementById(prefix + "-" + id); if (!sec || !root.contains(sec)) return;
  const btn = $(".lrow", sec), body = $(".lbody", sec);
  if (open === undefined) open = !set.has(id);
  if (open) { set.add(id); if (!body.innerHTML) body.innerHTML = verbDetailHTML(BY_ID[id]); }
  else set.delete(id);
  body.hidden = !open; btn.setAttribute("aria-expanded", open);
}

/* =========================================================================
   TENSE GUIDE
   ========================================================================= */
function guideEndings(t) {
  const gs = Object.keys(RULESX).filter(g => !brokenGroups.has(g));
  if (!gs.length) return "";
  const rows = gs.map(g => {
    const G = RULESX[g], R = G.tenses[t];
    let text;
    if (R.from === "auxiliary") text = `avoir or être (présent) + past participle: stem + -${G.participle.fr}`;
    else {
      const stemDesc = R.from === "future" ? (G.futureStem.drop ? `the infinitive minus its last ${G.futureStem.drop === 1 ? "letter" : G.futureStem.drop + " letters"}` : "the whole infinitive") : "stem";
      text = `${stemDesc} + ${PERSONS.map(p => (R.endings[p].fr ? "-" + R.endings[p].fr : "(nothing)")).join(", ")}`;
    }
    const ex = VERBS_OK.find(v => v.type === "regular" && v.group === g && v.tables[t] && v.tables[t].source === "rules");
    return `<tr><th>${esc(G.name)}</th><td>${esc(text)}</td><td>${ex ? `<span class="gex" lang="fr">${esc(ex.tables[t].rows[0].fr)}</span>` : ""}</td></tr>`;
  });
  return `<h3>Regular endings</h3><table class="gtable"><tbody>${rows.join("")}</tbody></table>`;
}
function renderGuide() {
  $("#guideList").innerHTML = TENSE_KEYS.map(t => {
    const T = TENSES[t];
    return `<section class="gentry" id="g-${esc(t)}"><h2>${esc(T.name)}</h2>` +
      (filled(T.formation) ? `<h3>How it’s formed</h3><p>${esc(T.formation)}</p>` : "") +
      (filled(T.use) ? `<h3>When it’s used</h3><p>${esc(T.use)}</p>` : "") + guideEndings(t) + "</section>";
  }).join("");
}

/* =========================================================================
   SETTINGS PAGE
   ========================================================================= */
function switchRow(key, label, help) {
  return `<div class="srow"><div class="stext"><span class="slabel" id="lbl-${key}">${esc(label)}</span>${help ? `<p class="shelp">${esc(help)}</p>` : ""}</div><button class="switch" role="switch" aria-labelledby="lbl-${key}" data-setting="${key}"></button></div>`;
}
function segRow(key, label, opts, help) {
  return `<div class="srow col"><span class="slabel" id="lbl-${key}">${esc(label)}</span><div class="seg" role="group" aria-labelledby="lbl-${key}" data-seg="${key}">${opts.map(([v, l]) => `<button data-val="${esc(v)}">${esc(l)}</button>`).join("")}</div>${help ? `<p class="shelp">${esc(help)}</p>` : ""}</div>`;
}
function buildSettings() {
  $("#settingsBody").innerHTML =
    schedSettingsHTML() + `<section class="sgroup"><h2>Audio</h2>` +
    switchRow("autoplay", "Play French automatically", "Plays the French automatically: on the front when French is shown first, otherwise when the card flips.") +
    switchRow("aiVoices", "Use recorded voices", "Lines that aren’t recorded use the browser’s French voice.") +
    `<p class="shelp" id="aiStatus" role="status"></p><div class="btnrow"><button class="ghost sm" id="aiCacheClear">Clear saved audio</button></div></section>` +
    `<section class="sgroup"><h2>Your data</h2>` +
    switchRow("autoBackup", "Weekly backup to Downloads", "When you finish a session and your last backup is 7 or more days old, the app downloads a backup file.") + `<p class="shelp" id="backupInfo"></p>` +
    `<div class="btnrow wrap" style="margin-top:10px"><button class="primary sm" id="exportBtn">Export progress and settings</button><button class="ghost sm" id="importBtn">Import from a file</button></div>` +
    `<details class="sfold"><summary>Restore or reset</summary><h3 class="sh3">Copies kept in this browser</h3><div id="bundleList"></div>` +
    `<h3 class="sh3">Reset</h3><div class="btnrow wrap"><button class="ghost sm" data-reset="progress">Reset progress</button><button class="ghost sm" data-reset="settings">Reset settings</button><button class="danger sm" data-reset="all">Reset everything</button></div></details>` +
    `</section>` + syncHTML() + `<section class="sgroup"><h2>About</h2><p class="shelp" id="aboutText"></p></section>`;
}
function syncSettingsUI() {
  if (!$("#settingsBody").innerHTML) return;
  $$("#settingsBody [data-setting]").forEach(b => b.setAttribute("aria-checked", !!settings[b.dataset.setting]));
  $$("#settingsBody [data-seg]").forEach(g => { const k = g.dataset.seg; $$("button", g).forEach(b => b.setAttribute("aria-pressed", String(settings[k]) === b.dataset.val)); });
  renderBundles();
  refreshSyncUI();
  $("#aiStatus").textContent = !clipMan ? "No recorded audio was found, so the browser voice is used." : `${Object.keys(clipMan.clips).length.toLocaleString()} lines recorded. ${(aiDB.bytes / 1048576).toFixed(1)} MB saved on this device.`;
  $("#aboutText").textContent = `Version ${APP_VERSION}. ${plural(VERBS_OK.length, "verb")} loaded, ${plural(TENSE_KEYS.length, "tense")}${PROBLEMS.length ? `, ${plural(PROBLEMS.length, "problem")} in verbs.js (see the Library)` : ""}.`;
}
function renderBundles() {
  const el = $("#bundleList"); if (!el) return;
  const bs = listBundles();
  const name = l => l.replace(/^before-/, "Before ").replace(/-/g, " ");
  const when = a => { const d = new Date(a); return isNaN(d) ? "" : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
  el.innerHTML = bs.length
    ? '<p class="shelp">Saved automatically before each import, reset or restore. The newest 3 are kept.</p><ul class="blist">' +
      bs.map(b => `<li><span>${esc(name(b.label))} · ${esc(when(b.at))}</span><button class="ghost sm" data-restore="${esc(b.key)}">Restore</button></li>`).join("") + "</ul>"
    : '<p class="shelp">None yet. A copy of all your data is saved here automatically before each import, reset or restore.</p>';
}
async function restoreFromBrowser(key) {
  let b = null; try { b = JSON.parse(lsGet(key) || "null"); } catch (e) {}
  if (!isObj(b) || !isObj(b.stores)) { alertBox("Restore failed", "<p>That copy is damaged or no longer there. Nothing was changed.</p>"); renderBundles(); return; }
  const at = new Date(b.at), syncing = !!lsGet(KEYS.sync);
  const ok = await confirmBox("Restore this copy?",
    `<p>This puts back your schedule, settings and history as they were${isNaN(at) ? "" : " on " + esc(at.toLocaleString())}. A copy of your current data is kept first, and the app reloads.</p>` +
    (syncing ? "<p>GitHub sync is on: progress that is further ahead on your other device will merge back in at the next sync.</p>" : ""), "Restore", false);
  if (!ok) return;
  if (!makeBundle("before-restore")) { alertBox("Restore stopped", "<p>A copy of your current data couldn’t be kept first (storage may be full), so nothing was changed.</p>"); return; }
  restoreBundle(b);
  location.reload();
}
function wireSettings() {
  $("#settingsBody").addEventListener("click", async e => {
    const t = e.target;
    const sw = t.closest("[data-setting]");
    if (sw) { const k = sw.dataset.setting; settings[k] = !settings[k]; saveSettings(); syncSettingsUI(); return; }
    const sb = t.closest("[data-seg] button");
    if (sb) {
      const k = sb.closest("[data-seg]").dataset.seg, val = typeof DEFAULTS[k] === "number" ? Number(sb.dataset.val) : sb.dataset.val;
      if (CHOICES[k].includes(val)) { settings[k] = val; saveSettings(); syncSettingsUI(); }
      return;
    }
    const rs = t.closest("[data-reset]"); if (rs) { doReset(rs.dataset.reset); return; }
    const rb = t.closest("[data-restore]"); if (rb) { restoreFromBrowser(rb.dataset.restore); return; }
    if (t.closest("#exportBtn")) exportData();
    else if (t.closest("#importBtn")) { const f = $("#importFile"); f.value = ""; f.click(); }
    else if (t.closest("#aiCacheClear") && await confirmBox("Clear saved audio?", "<p>This deletes the audio clips kept on this device. They download again as you need them.</p>", "Clear", true)) { await aiDB.clear(); syncSettingsUI(); toast("Saved audio cleared."); }
  });
  $("#importFile").addEventListener("change", e => { const f = e.target.files && e.target.files[0]; if (f) importData(f); });
}

/* ---------- confirm / alert dialog ---------- */
function confirmBox(title, html, okText, danger, noCancel) {
  return new Promise(res => {
    const d = $("#confirmDlg");
    $("#cTitle").textContent = title; $("#cText").innerHTML = html;
    const ok = $("#cOk"), cancel = $("#cCancel");
    ok.textContent = okText || "OK"; ok.className = danger ? "danger" : "primary";
    cancel.hidden = !!noCancel;
    const fin = v => { ok.onclick = cancel.onclick = d.oncancel = null; if (d.open) d.close(); res(v); };
    ok.onclick = () => fin(true);
    cancel.onclick = () => fin(false);
    d.oncancel = e => { e.preventDefault(); fin(false); };
    d.showModal();
  });
}
const alertBox = (title, html) => confirmBox(title, html, "OK", false, true);

/* ---------- export / import / reset ---------- */
function daysSince(d) { return isDate(d) ? dayDiff(d, todayStr()) : 999; }
function maybeAutoBackup() { if (settings.autoBackup !== false && daysSince(lsGet(KEYS.lastbackup)) >= 7) exportData(true); }
async function exportData(auto) {
  auto = auto === true;
  let sess = null;
  try { sess = JSON.parse(lsGet(KEYS.session) || "null"); } catch (e) {}
  const log = await logDB.all();
  const data = { app: "french-verbs", schema: EXPORT_SCHEMA, appVersion: APP_VERSION, exportedAt: new Date().toISOString(), settings: Object.assign({}, settings), schedule, formsched: fsched, history: hist, days, timing, session: sess, log };
  try {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `french-verbs-backup-${todayStr()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    lsSet(KEYS.lastbackup, todayStr()); toast(auto ? "Weekly backup saved to your Downloads folder." : "Backup saved to your downloads.");
  } catch (e) { alertBox("Export failed", "<p>The backup file couldn’t be created in this browser.</p>"); }
}
function validateImport(d) {
  if (!isObj(d) || d.app !== "french-verbs") return "That file isn’t a backup from this app.";
  if (typeof d.schema !== "number") return "The backup has no version number.";
  if (d.schema > EXPORT_SCHEMA) return "The backup was made by a newer version of the app.";
  if (!isObj(d.settings)) return "The backup has no settings section.";
  const okE = e => isObj(e) && Number.isInteger(e.step) && e.step >= 0 && e.step <= 8 && isDate(e.due);
  if (d.schedule != null && !(isObj(d.schedule) && isObj(d.schedule.verbs) && Object.values(d.schedule.verbs).every(okE))) return "The schedule section is damaged.";
  if (d.formsched != null && !(isObj(d.formsched) && isObj(d.formsched.forms) && Object.values(d.formsched.forms).every(okE))) return "The form schedule section is damaged.";
  if (d.timing != null && !isObj(d.timing)) return "The timing section is damaged.";
  return "";
}
async function importData(file) {
  let text;
  try { text = await file.text(); } catch (e) { alertBox("Import failed", "<p>The file couldn’t be read. Nothing was changed.</p>"); return; }
  let d;
  try { d = JSON.parse(text); } catch (e) { alertBox("Import failed", "<p>That file isn’t a valid backup (it isn’t JSON). Nothing was changed.</p>"); return; }
  const err = validateImport(d);
  if (err) { alertBox("Import failed", `<p>${esc(err)} Nothing was changed.</p>`); return; }
  const sv = isObj(d.schedule) ? Object.keys(d.schedule.verbs) : [];
  const when = d.exportedAt ? new Date(d.exportedAt) : null;
  const ok = await confirmBox("Replace your data?",
    `<p>Backup${when && !isNaN(when) ? " from " + esc(when.toLocaleString()) : ""}: schedule for ${plural(sv.length, "regular verb")} and the irregular forms, plus settings and history.</p><p>This replaces everything on this device. A copy of the current data is kept in this browser first (Settings › Your data lists these copies). Your review log is kept and the backup's log is added to it.</p>`,
    "Replace", false);
  if (!ok) return;
  if (!makeBundle("before-import")) { alertBox("Import stopped", "<p>A copy of your current data couldn’t be kept in this browser first (storage may be full), so nothing was changed. Export a backup, then try again.</p>"); return; }
  settings = cleanSettings(d.settings);
  schedule = isObj(d.schedule) ? d.schedule : freshSchedule();
  if (!isObj(schedule.newLog)) schedule.newLog = {};
  fsched = isObj(d.formsched) ? d.formsched : freshForms();
  if (!isObj(fsched.newLog)) fsched.newLog = {};
  timing = freshTiming();
  if (isObj(d.timing)) CARD_TYPES.forEach(k => { if (Array.isArray(d.timing[k])) timing[k] = d.timing[k].filter(x => typeof x === "number" && x > 0); });
  hist = cleanHist(d.history); saveHist();
  if (isObj(d.days)) { days = mergeDays(days, d.days); saveDays(); }
  if (Array.isArray(d.log)) await logDB.merge(d.log.filter(okLogRec));
  saveSettings(); saveSchedule(); saveForms(); saveTiming();
  if (isObj(d.session) && d.session.schema === 2 && d.session.mode === "sched" && isDate(d.session.date) && Array.isArray(d.session.queue)) lsSet(KEYS.session, JSON.stringify(d.session)); else lsRemove(KEYS.session);
  session = null;
  syncSettingsUI();
  toast("Imported.");
}
async function doReset(kind) {
  const what = { progress: "This clears your schedule, your time averages and your history, on this device.", settings: "This puts every setting back to its default.", all: "This clears your schedule, time averages and history, and puts every setting back to its default, on this device." }[kind];
  const ok = await confirmBox(kind === "all" ? "Reset everything?" : `Reset ${kind}?`, `<p>${what}</p><p>A copy of all your data is kept in this browser first (Settings › Your data lists these copies), but export too if you might want it back.</p>`, "Reset", true);
  if (!ok) return;
  if (!makeBundle("before-reset-" + kind)) { alertBox("Reset stopped", "<p>A copy of your current data couldn’t be kept in this browser first (storage may be full), so nothing was changed. Export a backup, then try again.</p>"); return; }
  if (kind !== "settings") {
    logDB.mark("reset-" + kind);
    schedule = freshSchedule(); fsched = freshForms(); timing = freshTiming();
    saveSchedule(); saveForms(); saveTiming(); lsRemove(KEYS.session); session = null; hist = {}; saveHist();
  }
  if (kind !== "progress") { settings = freshDefaults(); saveSettings(); }
  syncSettingsUI();
  toast("Reset done.");
}

/* =========================================================================
   DAILY SCHEDULE (spaced repetition). Library practice never touches this.
   ========================================================================= */
// The ladder: the usual gap in days after a right answer at each step (1, 2, 4, 7, 16, 30, 120, then 180), which puts
// on-time reviews about 1, 3, 7, 14, 30, 60 and 180 days after a card is first learnt (OFFSETS, used for load forecasts).
// Since v6.3 gaps count from the last review (see applyResult).
const GAPS = [1, 2, 4, 7, 16, 30, 120], LT_GAP = 180, OFFSETS = [1, 3, 7, 14, 30, 60, 180];
const LADDER = GAPS.concat(LT_GAP);            // LADDER[k]: the ladder gap after a right answer at step k (k >= 7: 180)
const GOOD_FACTOR = 2.0;                        // Good: next gap = 2 x the days since the last review, kept within the ladder's range
const HARD_FACTOR = 1.2;                        // Hard: the card stays on its step; next gap = 1.2 x the days since the last review
const MAX_GAP = 365;
const LAPSE_TO = [0, 1, 1, 1, 2, 4, 5, 6, 6];   // a miss at step k returns the card to step LAPSE_TO[k]
const REVIEW_CAP = 120;                         // most reviews in one day; the rest wait, most at risk first
const DEF_COST = { main: 10, form: 10, listen: 12 };
const CARD_TYPES = ["main", "form", "listen"];
let schedule = { schema: 1, verbs: {}, newLog: {} };
let timing = { schema: 1, main: [], form: [], listen: [] };
const todayExpanded = new Set();

const pad2 = n => String(n).padStart(2, "0");
const dstr = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
const todayStr = () => dstr(new Date());
const isDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
function parseD(s) { const p = s.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2], 12); }
function addDays(s, n) { const d = parseD(s); d.setDate(d.getDate() + n); return dstr(d); }
function dayDiff(a, b) { return Math.round((parseD(b) - parseD(a)) / 86400000); }
function fmtDate(s) { return parseD(s).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }); }
