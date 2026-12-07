// Verbes: Conjugation engine: builds every table from verbs.js, and the card lists for practice.
// Plain script, no build step. Loaded by index.html in this order: core.js, conjugate.js, audio.js, study.js, screens.js, scheduler.js, app.js.
"use strict";
/* =========================================================================
   CONJUGATION ENGINE
   ========================================================================= */
const VOWEL_START = /^[aàâäeéèêëiîïoôöuùûüyÿœæ]/i;
function vowelStart(form, v) {
  const f = form.trim();
  if (VOWEL_START.test(f)) return true;
  if (/^h/i.test(f)) return !v.hAspire;
  return false;
}
function stripAgree(s) { return s.replace(/\((?:e|s)\)/g, ""); }

// One row of a table: the app adds the pronoun (elision, liaison) to a form.
// Impersonal verbs (persons: ["il"]) use il alone: il faut, il pleut. Reflexive pronouns for reflexive: true.
const IMPERS = { label: "il", fr: "il", speak: "il", phon: "eel" };
const REFL = { je: ["me", "m'", "muh", "m"], tu: ["te", "t'", "tuh", "t"], il: ["se", "s'", "suh", "s"], nous: ["nous", "", "noo", ""], vous: ["vous", "", "voo", ""], ils: ["se", "s'", "suh", "s"] };
// Adds the reflexive pronoun to a generated or override form (me lève, m'appelle, nous nous levons, vous vous êtes).
function reflx(v, p, form, phon, pre) {
  if (!v.reflexive) return [form, phon, pre];
  const R = REFL[p], vow = vowelStart(form, v), el = vow && R[1];
  const fr = el ? R[1] : R[0] + " ", ph = el ? R[3] : R[2] + " " + (vow ? "z" : "");
  return [fr + form, ph + phon, pre == null ? null : fr + pre];
}
function makeRow(v, p, form, phon, en, pre, end) {
  const P = v.impersonal && p === "il" ? IMPERS : PRONOUNS[p];
  const vowel = vowelStart(form, v);
  const elide = vowel && filled(P.elided);
  const pron = elide ? P.elided : P.fr + " ";
  const phonPron = elide ? (typeof P.phonElided === "string" ? P.phonElided : P.phon)
                         : P.phon + " " + (vowel && filled(P.liaison) ? P.liaison : "");
  const speakPron = elide ? P.elided : (filled(P.speak) ? P.speak : P.fr) + " ";
  return {
    key: p, person: p, label: filled(P.label) ? P.label : p,
    pron, form, pre: pre == null ? form : pre, end: end || "",
    fr: pron + form, phon: (phonPron + phon).trim(), en: en || "",
    speak: speakPron + stripAgree(form), elided: elide, vowel, fphon: phon
  };
}

function buildTable0(v, t) {
  const own = isObj(v.raw.conjugations) && isObj(v.raw.conjugations[t]) ? v.raw.conjugations[t] : null;
  if (own) {
    return {
      source: v.type === "irregular" ? "data" : "override",
      rule: v.type === "regular" ? "This verb has its own forms for this tense." : "",
      rows: v.persons.map(p => { const x = reflx(v, p, own[p].fr.trim(), own[p].phon.trim()); return makeRow(v, p, x[0], x[1], own[p].en); })
    };
  }
  const G = RULESX[v.group], R = G.tenses[t];
  const stem = v.inf.slice(0, v.inf.length - G.infinitiveEnding.length);
  if (R.from === "auxiliary") {
    const aux = v.auxiliary, A = AUX[aux], agree = aux === "être" ? AUX.agreement : null;
    const part = stem + G.participle.fr, partPh = v.stemPhon + G.participle.phon;
    return {
      source: "rules",
      rule: `${aux} (présent) + past participle ${part}${agree ? ", which agrees with the subject" : ""}`,
      rows: v.persons.map(p => {
        const ag = agree && !v.impersonal ? agree[p] : "";
        const pre = A[p].fr + " " + stem, x = reflx(v, p, pre + G.participle.fr + ag, A[p].phon + " " + partPh, pre);
        return makeRow(v, p, x[0], x[1], "", x[2], G.participle.fr + ag);
      })
    };
  }
  const future = R.from === "future";
  const base = future ? v.inf.slice(0, v.inf.length - (G.futureStem.drop || 0)) : stem;
  const basePh = future ? v.stemPhon + G.futureStem.phon : v.stemPhon;
  return {
    source: "rules",
    rule: `stem ${base}- + ` + PERSONS.map(p => (R.endings[p].fr ? "-" + R.endings[p].fr : "(nothing)")).join(", "),
    rows: v.persons.map(p => { const x = reflx(v, p, base + R.endings[p].fr, basePh + R.endings[p].phon, base); return makeRow(v, p, x[0], x[1], "", x[2], R.endings[p].fr); })
  };
}

const SUBP = { il: [["il", "eel", ""], ["elle", "el", ""], ["on", "oh(n)", "n"]], ils: [["ils", "eel", "z"], ["elles", "el", "z"]] };
function agreeSub(x, who) {
  if (!x || x.indexOf("(e)") < 0) return x || "";
  return who === "elle" || who === "elles" ? x.replace("(e)", "e") : who === "on" ? x.replace("(e)", "(e)(s)") : x.replace("(e)", "");
}
const SUBJ_RE = /^(I|you|he|she|one|we|they|it)\b/i;
const escL = x => esc(x).replace(/\n/g, "<br>");
// "I was / have been" -> ["I was", "I have been"]: one option per line, subject repeated.
function enAlts(en) {
  if (!en) return [];
  const parts = en.split(" / ").map(x => x.trim()).filter(Boolean), m = SUBJ_RE.exec(parts[0]), subj = m ? m[1] : "";
  return parts.map((p, i) => (i === 0 || !subj || SUBJ_RE.test(p) ? p : subj + " " + p));
}
function addSubs(rows, v) {
  const nous = rows.find(r => r.key === "nous");
  rows.forEach(r => {
    if (v && v.impersonal && r.key === "il") { r.enL = enAlts(r.en); r.en = r.enL.join("\n"); return; }
    let L = r.key === "il" ? enAlts((r.en || "").replace(/^he\/she\/one/i, "he")) : enAlts(r.en);
    const nousL = r.key === "il" && nous ? enAlts(nous.en) : [];
    if (r.key === "tu") L = L.map(x => x + " (informal)");
    if (r.key === "vous") L = L.map(x => x + " (formal, or plural)");
    const Lp = r.key === "il" ? L.map(x => x.replace("himself/herself", "himself")) : L;
    r.en = Lp.join("\n"); r.enL = Lp;
    if (r.key === "il") r.label = "il · elle · on";
    if (r.key === "ils") r.label = "ils · elles";
    const defs = SUBP[r.key]; if (!defs) return;
    r.subs = defs.map(([w, ph, lia]) => {
      const form = agreeSub(r.form, w), end = agreeSub(r.end, w);
      let lines = L;
      if (r.key === "il") {
        const sw = w === "il" ? "he" : w === "elle" ? "she" : "one";
        lines = L.map(x => x.replace(/^he\b/, sw).replace("himself/herself", sw === "he" ? "himself" : sw === "she" ? "herself" : "oneself"));
        if (w === "on") lines = lines.concat(nousL.map(x => "casual: " + x));
      }
      return { key: r.key, label: w, pron: w + " ", form, pre: r.pre, end, fr: w + " " + form, phon: ph + " " + (r.vowel && lia ? lia : "") + r.fphon, en: lines.join("\n"), speak: w + " " + stripAgree(form), elided: false };
    });
  });
}
function buildTable(v, t) { const tb = buildTable0(v, t); if (v.type === "regular") tb.rows.forEach(r => { if (!r.en) r.en = enRegular(v, t, r.key); }); addSubs(tb.rows, v); return tb; }

/* ---------- English for regular verbs (v6.11) ----------
   Built from the verb's first English meaning ("to look for" -> "he looks for", "I looked / have looked for"), in the same
   shape as the irregular verbs' data. Irregular English verbs come from EN_IRR (past, participle); everything else by rule. */
const EN_IRR = { be: ["was", "been"], begin: ["began", "begun"], buy: ["bought", "bought"], choose: ["chose", "chosen"], cost: ["cost", "cost"],
  do: ["did", "done"], draw: ["drew", "drawn"], eat: ["ate", "eaten"], fall: ["fell", "fallen"], feed: ["fed", "fed"], find: ["found", "found"],
  get: ["got", "got"], give: ["gave", "given"], go: ["went", "gone"], grow: ["grew", "grown"], hang: ["hung", "hung"], have: ["had", "had"],
  hear: ["heard", "heard"], keep: ["kept", "kept"], leave: ["left", "left"], lend: ["lent", "lent"], lose: ["lost", "lost"], meet: ["met", "met"],
  pay: ["paid", "paid"], put: ["put", "put"], sell: ["sold", "sold"], show: ["showed", "shown"], sing: ["sang", "sung"], speak: ["spoke", "spoken"],
  spend: ["spent", "spent"], swim: ["swam", "swum"], take: ["took", "taken"], teach: ["taught", "taught"], tell: ["told", "told"],
  think: ["thought", "thought"], throw: ["threw", "thrown"], wake: ["woke", "woken"], wear: ["wore", "worn"] };
const EN_DOUBLE = new Set(["chat", "regret", "skip", "stop", "travel", "prefer", "plan", "shop", "drop", "admit"]);
const EN_SUBJ = { je: "I", tu: "you", il: "he/she/one", nous: "we", vous: "you", ils: "they" };
const en3 = h => (h === "have" ? "has" : /(s|sh|ch|x|z|o)$/.test(h) ? h + "es" : /[^aeiou]y$/.test(h) ? h.slice(0, -1) + "ies" : h + "s");
function enPast(h) {
  if (EN_IRR[h]) return EN_IRR[h];
  const p = /e$/.test(h) ? h + "d" : /[^aeiou]y$/.test(h) ? h.slice(0, -1) + "ied" : EN_DOUBLE.has(h) ? h + h.slice(-1) + "ed" : h + "ed";
  return [p, p];
}
function enRegular(v, t, p) {
  const g = String(v.gloss || "").split(/,|;| \/ /)[0].replace(/\([^)]*\)/g, "").replace(/^\s*to\s+/, "").replace(/\s+/g, " ").trim();
  if (!g) return "";
  const sp = g.indexOf(" "), h = sp < 0 ? g : g.slice(0, sp), rest = sp < 0 ? "" : g.slice(sp);
  const s = v.impersonal ? "it" : EN_SUBJ[p], third = p === "il", sing1 = p === "je";
  const [past, pp] = enPast(h);
  const be = (pres) => (pres ? (sing1 ? "am" : third ? "is" : "are") : (sing1 || third ? "was" : "were"));
  const pres = h === "be" ? be(true) : third ? en3(h) : h, pst = h === "be" ? be(false) : past;
  const have = third ? "has" : "have";
  const out = {
    present: `${s} ${pres}${rest}`,
    passe_compose: `${s} ${pst}${rest} / ${have} ${pp}${rest}`,
    imparfait: `${s} ${pst}${rest} / used to ${h}${rest}`,
    futur: `${s} will ${h}${rest}`,
    conditionnel: `${s} would ${h}${rest}`
  }[t];
  return out || "";
}

function prepareVerb(raw) {
  const en = raw.english.trim().replace(/^to go \/ come home$/, "to go home, to come home"), G = RULESX[raw.group];
  const persons = Array.isArray(raw.persons) ? PERSONS.filter(p => raw.persons.includes(p)) : PERSONS.slice();
  const v = {
    id: raw.id, type: raw.type, group: raw.group, english: filled(raw.hint) ? en + " (" + raw.hint.trim() + ")" : en, gloss: en, hint: filled(raw.hint) ? raw.hint.trim() : "",
    french: raw.french.trim(), inf: raw.reflexive ? raw.french.trim().replace(/^(se |s')/, "") : raw.french.trim(), reflexive: !!raw.reflexive,
    persons, impersonal: persons.length === 1 && persons[0] === "il", family: filled(raw.family) ? raw.family.trim() : "",
    expressions: Array.isArray(raw.expressions) ? raw.expressions : [], section: isObj(G) && filled(G.like) ? G.like : raw.group,
    phonetic: raw.phonetic.trim(), auxiliary: raw.reflexive ? "être" : raw.auxiliary || "avoir", stemPhon: raw.stemPhon || "",
    hAspire: !!raw.hAspire, test: !!raw.test, raw, tables: {},
    rank: raw.rank, rankNum: parseFloat(raw.rank.slice(1))
  };
  TENSE_KEYS.forEach(t => { v.tables[t] = buildTable(v, t); });
  return v;
}

function groupLabel(g) { return g === "irregular" ? "Irregular" : (isObj(RULESX[g]) && filled(RULESX[g].name) ? RULESX[g].name : g); }
function typeName(v) { return v.type === "irregular" ? "Irregular verb" : "Regular -" + RULESX[v.group].infinitiveEnding + " verb"; }
