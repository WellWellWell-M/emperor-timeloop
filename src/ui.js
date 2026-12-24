// Complete v0.5 B playable AVG UI.
// Story prose comes strictly from EmperorV03Script (docs/18) and EmperorV03Slots (docs/23).
// System/UI/notebook/toast copy comes strictly from docs/27.
(() => {
const TIMES = EmperorV03Engine.TIMES;
const $ = id => document.getElementById(id);
function isFlashbackChapter(c) {
 return !!(c && (c.key === "K18" || c.key === "flashback_intro" || c.key === "flashback_plan" || c.isFlashbackPlan || c.isFlashback));
}
function isInFlashbackAudioMute() {
 return mode === "read" && isFlashbackChapter(chapters[chapter]);
}
const sound = id => { if (!isInFlashbackAudioMute()) window.lmaSe?.(id); };

let engine = EmperorV03Engine.createEngine();
let ACTION = EmperorV03Engine.ACTIONS;

const state = () => engine.state;
const has = k => engine.has(k);
const valid = (k, t) => engine.valid(k, t);
const ids = () => engine.ids();
const sortedAvail = () => engine.sortedAvail();
const cardMeta = k => engine.cardMeta(k);

let mode = "", page = 0, slotFirst = null, book = [], bookToday = [], bookIndex = 0, pageCount = 1;
let chapters = [], chapter = 0, beat = 0, played = new Set(), toastPlayed = new Set(), audioMood = "";
const liveExpr = typeof EmperorLiveExpr !== "undefined" ? EmperorLiveExpr : null;
const blinkCtrl = liveExpr ? liveExpr.createBlinkController(
 () => ({ emperor: $("actorEmperor"), girl: $("actorGirl") }),
 () => (mode === "prologue" || mode === "read" || mode === "morning") && !isOnFlashbackPlan()
) : null;

function visibleProgress() {
 const s = state();
 if ((mode === "read" || mode === "morning") && chapters.length) {
  const c = chapters[chapter];
  const line = c && c.lines && c.lines[beat];
  if (line && line.snap) {
   return line.snap;
  }
 }
 const f = s.f;
 let headerDate = f.won ? "八月初九" : "八月初八";
 let headerLimit = f.won ? "初九 · 生机" : f.trial ? "曾至戌时" : f.anomaly ? "酉时大限" : "昨回 · 酉时";
 let headerBroken = !!(f.won || f.trial);
 return {
  f,
  today: null,
  headerDate,
  headerLimit,
  headerBroken,
  hideRecord: mode === "intro" || mode === "prologue",
  historyCount: s.history.length
 };
}

function updateHeaderLimit(customDate = null, customLabel = null, customBroken = null) {
 const vp = visibleProgress();
 const date = customDate || vp.headerDate || "八月初八";
 const broken = customBroken !== null ? customBroken : !!vp.headerBroken;
 const label = customLabel || vp.headerLimit || "昨回 · 酉时";
 $("headDate").textContent = date;
 $("headLimit").textContent = label;
 $("headLimit").classList.toggle("broken", broken || date === "八月初九");
 const recBtn = $("recordBtn");
 if (recBtn) {
  recBtn.hidden = !!vp.hideRecord;
 }
}

function view(newMode) {
 mode = newMode;
 document.body.dataset.phase = mode;
 if (blinkCtrl) {
  if (mode === "prologue" || mode === "read" || mode === "morning") blinkCtrl.start();
  else blinkCtrl.stop();
 }
 for (const id of ["intro", "plan", "stage"]) {
  $(id).classList.toggle("hide", id !== (mode === "intro" || mode === "plan" ? mode : "stage"));
 }
 updateHeaderLimit();
 syncNoteHints();
 if (mode === "intro") { syncCoverSaveUI(); audioMood = "dawn"; window.lmaScene?.("intro"); }
 if (mode === "plan") { audioMood = "ink"; window.lmaScene?.("plan"); }
 if (mode === "prologue") { audioMood = "dawn"; window.lmaScene?.("read"); }
 if (mode === "end") { audioMood = "morrow"; window.lmaScene?.("end"); }
}

function focus(k, v) {
 document.querySelector('[data-do="' + k + '"]' + (v == null ? "" : '[data-id="' + v + '"]'))?.focus({ preventScroll: true });
}

let bookScrollMode = true;
let seenFactMaxRev = new Map();
let unreadSnapshot = new Set();

const SAVE_KEY = "emperor_timeloop_v05b_save_v1";

function getStore() {
 try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}

function readSavedState() {
 const store = getStore();
 if (!store) return null;
 try {
  const raw = store.getItem(SAVE_KEY);
  if (!raw) return null;
  const parsed = JSON.parse(raw);
  if (!parsed || parsed.v !== 1 || !parsed.engine || !parsed.engine.data) return null;
  return parsed;
 } catch {
  return null;
 }
}

function clearProgress() {
 const store = getStore();
 if (!store) return;
 try { store.removeItem(SAVE_KEY); } catch {}
}

function saveProgress() {
 const store = getStore();
 if (!store) return;
 if (engine.state.done) { clearProgress(); return; }
 const engSave = engine.exportSave?.();
 if (!engSave) return;
 try {
  store.setItem(SAVE_KEY, JSON.stringify({
   v: 1,
   ts: Date.now(),
   engine: engSave,
   seenFactMaxRev: [...seenFactMaxRev.entries()]
  }));
 } catch {}
}

function syncCoverSaveUI() {
 const saved = readSavedState();
 const contBtn = $("continueBtn");
 const contLbl = $("continueLabel");
 const proBtn = $("prologueBtn");
 const proLbl = $("prologueLabel");
 if (!contBtn || !proBtn) return;
 const hasSave = !!(saved && saved.engine && typeof saved.engine.round === "number");
 contBtn.hidden = !hasSave;
 contBtn.classList.toggle("is-continue", hasSave);
 if (hasSave && contLbl) {
  contLbl.textContent = "继续轮回 · 第" + saved.engine.round + "回";
 }
 proBtn.classList.toggle("as-secondary", hasSave);
 if (proLbl) {
  proLbl.textContent = hasSave ? "重新开启轮回" : "开启轮回";
 }
}

function esc(str) {
 return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function currentNotebook() {
 const vp = visibleProgress();
 return engine.getNotebook({
  f: vp.f,
  today: vp.today,
  historyCount: vp.historyCount
 });
}

function getUnreadFacts() {
 const nb = currentNotebook();
 return nb.facts.filter(item => item[2] && (seenFactMaxRev.get(item[2]) || 0) < item[3]);
}

function syncNoteHints() {
 const vp = visibleProgress();
 const unread = getUnreadFacts();
 const badge = $("noteBadge");
 const btn = $("recordBtn");
 const show = unread.length > 0 && !vp.hideRecord && mode !== "intro" && mode !== "prologue";
 if (badge) {
  badge.hidden = !show;
  badge.textContent = show ? "新" : "";
 }
 if (btn) btn.classList.toggle("has-unread", show);
}

function renderLedgerRows(rows) {
 if (!Array.isArray(rows) || !rows.length) {
  return '<p class="ledger-empty">尚未记下一整日的行程。</p>';
 }
 return '<dl class="ledger-list">' + rows.map(([t, desc]) =>
  '<div class="ledger-row"><dt>' + esc(t) + '</dt><dd>' + esc(desc) + '</dd></div>'
 ).join("") + '</dl>';
}

function showBook() {
 const pageEl = $("bookPage");
 const navEl = $("bookNav");
 pageEl.classList.toggle("is-scroll", bookScrollMode);
 if (navEl) navEl.hidden = bookScrollMode || book.length <= 1;

 if (bookScrollMode) {
  let html = "";
  if (bookToday && bookToday.length) {
   html += '<article class="book-entry is-today"><h4>今日进展</h4><p>' + bookToday.map(t => esc(t)).join("<br>") + '</p></article>';
  }
  html += book.map(([h, p, k]) => {
   const isNew = k && unreadSnapshot.has(k);
   return '<article class="book-entry' + (isNew ? ' is-unread' : '') + '"><h4>' + esc(h) + (isNew ? '<em class="entry-new">新</em>' : '') + '</h4><p>' + esc(p).replace(/\n/g, "<br>") + '</p></article>';
  }).join("");
  pageEl.innerHTML = html;
  pageEl.scrollTop = 0;
  return;
 }

 const [h, rows] = book[bookIndex] || ["日终记事", []];
 pageEl.innerHTML =
  '<article class="ledger-page">' +
   '<h3>' + esc(h) + '</h3>' +
   (Array.isArray(rows) ? renderLedgerRows(rows) : '<p class="ledger-empty">' + esc(rows) + '</p>') +
  '</article>';
 $("bookCount").textContent = (bookIndex + 1) + " / " + book.length;
}

function chooseSection(key) {
 const nb = currentNotebook();
 const isFacts = key === "facts";
 bookScrollMode = isFacts;
 if (isFacts) {
  unreadSnapshot = new Set(nb.facts.filter(x => x[2] && (seenFactMaxRev.get(x[2]) || 0) < x[3]).map(x => x[2]));
  for (const x of nb.facts) {
   if (x[2]) seenFactMaxRev.set(x[2], Math.max(seenFactMaxRev.get(x[2]) || 0, x[3]));
  }
  syncNoteHints();
  saveProgress();
  bookToday = nb.today || [];
 } else {
  unreadSnapshot = new Set();
  bookToday = [];
 }
 book = isFacts ? nb.facts : (nb.history.length ? nb.history : [["日终记事", []]]);
 bookIndex = 0;
 for (const el of document.querySelectorAll("#bookTabs button")) {
  el.setAttribute("aria-pressed", String(el.dataset.id === key));
 }
 showBook();
}

function openBook() {
 $("bookTabs").hidden = false;
 $("bookTitle").textContent = "御前记事簿";
 chooseSection("facts");
 $("notebook").showModal?.();
 sound("se-page");
}

function openPlan() {
 page = 0;
 slotFirst = null;
 view("plan");
 plan();
 saveProgress();
 $("planTitle").focus({ preventScroll: true });
}

function plan(message = "") {
 const s = state();
 $("round").textContent = "第" + s.round + "回";
 $("runLabel").textContent = "过完今日";
 $("reuse").textContent = "照昨日安排";
 $("morning").textContent = engine.morningHint();
 $("askName").hidden = true;

 const permitBtn = $("permitBox");
 const allowPermit = engine.canPermit();
 permitBtn.hidden = !allowPermit;

 const { main, folded } = engine.pool();
 const foldBtn = $("foldToggle");
 foldBtn.hidden = folded.length === 0;
 if (folded.length) {
  foldBtn.textContent = s.showFolded ? "收起其他事项" : "其他事项（" + folded.length + "）";
 }

 const options = sortedAvail();
 page = 0;
 pageCount = 1;
 $("actions").className = "is-scroll";
 $("actionNav").hidden = true;
 $("actionTitle").textContent = slotFirst === null ? "可安排的事" : TIMES[slotFirst] + " · 选事项";

 const taken = ids().map(k => ACTION[k].group || k);
 $("actions").innerHTML = options.map(id => {
  const a = ACTION[id], meta = cardMeta(id);
  const desc = meta.desc || a.desc;
  const disabled = taken.includes(a.group || id);
  const incompat = !disabled && slotFirst !== null && !valid(id, slotFirst);
  const cls = "action" + (meta.isQuick ? " quick" : "") + (meta.leisure ? " is-leisure" : "") + (incompat ? " is-incompat" : "");
  return '<button class="' + cls + '" data-do="choose" data-id="' + id + '" aria-pressed="' + (s.pick === id) + '" draggable="' + !disabled + '" title="' + esc(desc) + '" ' + (disabled ? "disabled" : "") + '><div class="act-head"><b>' + esc(a.name) + '</b><span>' + esc(meta.quick) + '</span></div><small>' + esc(desc) + '</small></button>';
 }).join("");

 const warns = engine.warnings();
 const availSet = new Set(main.concat(folded));
 const canReuse = !!(s.lastPlan?.some((id, i) => id && availSet.has(id) && valid(id, i)));
 $("reuse").hidden = !canReuse;
 $("unpick").hidden = !s.pick && slotFirst === null;
 const pickDesc = s.pick ? engine.cardDesc(s.pick) : "";
 const tipText = s.err || message || (warns.length ? "⚠ " + warns.join(" ") : (s.pick ? pickDesc : slotFirst !== null ? "为" + TIMES[slotFirst] + "选择一项日程。" : "安排上午、下午各一件事，也可以留白。"));
 $("selection").textContent = tipText;
 $("selection").classList.toggle("conflict", !!(s.err || warns.length));
 $("used").textContent = s.slots.filter(Boolean).length + " / 2 时段";
 $("limitPill").textContent = s.f.trial ? "曾至戌时" : s.f.anomaly ? "酉时大限" : "昨回 · 酉时";

 syncNoteHints();
 $("timeline").innerHTML = TIMES.map((t, i) => {
  const x = s.slots[i];
  const label = x ? ACTION[x.id].name : "留白";
  // docs/27 §1.2: NEVER highlight an already-occupied slot as .open
  const isOpen = !x && s.pick && valid(s.pick, i);
  const style = (x ? "filled" : "") + (slotFirst === i ? " pending" : "") + (isOpen ? " open" : "") + (i === 1 ? " noon" : "");
  return '<button class="slot ' + style.trim() + '" data-do="slot" data-id="' + i + '" aria-label="' + t + (x ? " 撤回" + ACTION[x.id].name : " 安排事项") + '"><b>' + t + '</b><span>' + label + '</span></button>';
 }).join("");
}

function placeAt(t, id) {
 slotFirst = null;
 const ok = engine.place(t, id);
 plan();
 if (ok) saveProgress();
 sound(ok ? "se-place" : "se-error");
 focus("slot", t);
}

function startScene(phase, entries) {
 chapters = entries.filter(c => c.lines && c.lines.length);
 chapter = beat = 0;
 played.clear();
 toastPlayed.clear();
 view(phase);
 paint();
 $("advance").focus({ preventScroll: true });
}

function syncStageAudio(c, line) {
 if (mode !== "read" && mode !== "morning") return;
 const snap = line && line.snap;
 const f = snap && snap.f;
 const today = snap && snap.today;
 let nextMood = "ink";
 if (isFlashbackChapter(c)) {
  nextMood = "silent";
 } else if (c.key === "K17" && f && f.won) {
  nextMood = "morrow";
 } else if (
  c.key === "K05" ||
  c.key === "pardon_return" ||
  ((c.key.startsWith("meal_") || c.key.startsWith("walk_") || c.key.startsWith("chess_")) && !(today && today.father && today.father.includes("未获救")))
 ) {
  nextMood = "dawn";
 }
 if (nextMood === audioMood) return;
 audioMood = nextMood;
 if (nextMood === "silent") window.lmaStopAll?.();
 else if (nextMood === "morrow") window.lmaScene?.("end");
 else if (nextMood === "dawn") window.lmaScene?.("intro");
 else window.lmaScene?.("plan");
}

function isOnFlashbackPlan() {
 const c = chapters[chapter];
 const line = c && c.lines && c.lines[beat];
 return mode === "read" && !!(c && (c.isFlashbackPlan || c.key === "flashback_plan" || (line && line.isFlashbackPlan)));
}

function paint() {
 const c = chapters[chapter];
 if (!c) return;
 const lines = c.lines;
 const line = lines[beat];
 const last = beat === lines.length - 1 && chapter === chapters.length - 1;
 syncStageAudio(c, line);

 updateHeaderLimit();

 const fbPlanEl = $("flashbackPlan");
 const isFbPlan = !!(c.isFlashbackPlan || c.key === "flashback_plan" || line.isFlashbackPlan);
 if (fbPlanEl) fbPlanEl.hidden = !isFbPlan;
 if (isFbPlan) {
  $("stage").className = "flashback-plan-mode";
  $("gainToast").hidden = true;
  $("gainToast").innerHTML = "";
  syncNoteHints();
  $("flashbackRun")?.focus({ preventScroll: true });
  return;
 }

 const place = line.place || "chamber";
 const isFlashbackScene = c.key === "K18" || !!c.isFlashback;
 const focusRole = line.isRoommate
  ? "none"
  : (line.focus || (line.speaker === "赵衡" ? "emperor" : (line.speaker === "青葙" || line.speaker === "宫女") ? "girl" : "none"));
 const portrait = focusRole === "none" ? "" : (line.duet ? "duet " : "") + "focus-" + focusRole;

 $("stage").className = line.cue === "fall" ? "blackout"
  : line.cue === "round" ? "dawn-card"
  : line.cue === "wake" ? "waking"
  : (c.key === "daily" || line.shade === "daily") ? "daily"
  : line.shade || "";

 $("backdrop").className = place;
 $("portrait").className = portrait;
 if (liveExpr) {
  const expr = liveExpr.resolveAt(c, beat);
  const empEl = $("actorEmperor"), girlEl = $("actorGirl");
  if (empEl) empEl.setAttribute("data-expr", expr.emperor);
  if (girlEl) girlEl.setAttribute("data-expr", expr.girl);
 }
 const momentText = line.time || c.t || "";
 const titleText = (line.snap && line.snap.sceneTitle) || c.title || "";
 const showMoment = momentText && momentText !== titleText ? momentText : "";
 $("moment").textContent = showMoment;
 $("moment").hidden = !showMoment;
 $("sceneName").textContent = titleText;

 const rawSpeaker = line.speaker || "";
 const isNarration = rawSpeaker === "旁白" || rawSpeaker === "";
 const isDailyCard = c.key === "daily" || line.shade === "daily";
 const isDialogue = !isNarration && !isDailyCard;
 // docs/30 §3.9: Inside K18 (Qingxiang POV), Zhao Heng must display as "赵衡", not "你"
 const displaySpeaker = isNarration ? "" : (rawSpeaker === "赵衡" && !isFlashbackScene) ? "你" : rawSpeaker;
 $("speaker").textContent = displaySpeaker;
 $("speaker").hidden = !displaySpeaker;
 $("lines").classList.toggle("continued", !!line.continuation && !!displaySpeaker);
 $("lines").classList.toggle("narration", isNarration);
 $("lines").classList.toggle("review", false);

 if (isDailyCard && Array.isArray(line.ledger)) {
  $("story").innerHTML = renderLedgerRows(line.ledger);
 } else {
  $("story").textContent = isDialogue ? line.text.replace(/^[“”]+|[“”]+$/g, "") : line.text;
 }

 // docs/27 §1.2: style by explicit notice.type ("warn" vs "info"), never regex on 缺/失
 const notices = line.notices;
 if (notices && notices.length) {
  $("gainToast").hidden = false;
  const normalized = notices.map(n => typeof n === "string" ? { text: n, type: "info" } : n);
  const isWarn = normalized.some(n => n.type === "warn");
  $("gainToast").className = isWarn ? "warn" : "gain";
  $("gainToast").innerHTML = normalized.map(n => "<span>✦ " + esc(n.text) + "</span>").join("");
  const tKey = chapter + ":" + beat;
  if (!toastPlayed.has(tKey)) {
   toastPlayed.add(tKey);
   sound(isWarn ? "se-error" : "se-place");
  }
 } else {
  $("gainToast").hidden = true;
  $("gainToast").innerHTML = "";
 }

 $("expand").hidden = true;
 $("next").textContent = !last ? "继续  ▸"
  : mode === "prologue" ? "进入日程安排"
  : mode === "morning" ? "进入日程安排"
  : mode === "read" ? (state().done ? "回到封面" : "再次醒来")
  : "回到封面";
 $("advance").setAttribute("aria-label", $("next").textContent);
 syncNoteHints();

 if (line.cue && !played.has(chapter + ":" + line.cue)) {
  played.add(chapter + ":" + line.cue);
  if (!isInFlashbackAudioMute()) {
   if (line.cue === "fall") sound("se-clear");
   if (line.cue === "turn") window.lmaMe?.("me-turn");
   if (line.cue === "wake") sound("se-dawn");
  }
 }
}

function move(action) {
 if (!chapters.length) return;
 if (isOnFlashbackPlan()) return;
 const c = chapters[chapter];
 if (action === "prev") {
  if (beat > 0) beat--;
  else if (chapter > 0) { chapter--; beat = chapters[chapter].lines.length - 1; }
  paint();
  return;
 }
 if (beat + 1 < c.lines.length) {
  beat++;
 } else if (chapter + 1 < chapters.length) {
  chapter++;
  beat = 0;
  sound("se-page");
 } else {
  if (mode === "prologue") {
   engine.act("start");
   openPlan();
   return;
  }
  if (mode === "morning") {
   engine.finishMorning();
   sound("se-page");
   openPlan();
   return;
  }
  if (mode === "read") {
   if (state().done) {
    clearProgress();
    restart(true);
    return;
   }
   engine.act("next");
   sound("se-dawn");
   if (state().phase === "morning") {
    saveProgress();
    startScene("morning", state().morningScenes);
    return;
   }
   openPlan();
   return;
  }
  restart(true);
  return;
 }
 paint();
 if (document.activeElement?.hidden) $("advance").focus({ preventScroll: true });
}

function restart(skipConfirm = false) {
 if (!skipConfirm && mode !== "intro" && !confirm("重新开始，清除已记下的事情？")) return;
 clearProgress();
 engine = EmperorV03Engine.createEngine();
 seenFactMaxRev = new Map();
 unreadSnapshot = new Set();
 bookToday = [];
 view("intro");
 syncNoteHints();
 chapters = [];
 book = [];
 slotFirst = null;
 $("story").textContent = $("bookPage").innerHTML = "";
 $("gainToast").hidden = true;
 $("introTitle").focus({ preventScroll: true });
}

function act(k, v) {
 const s = state();
 switch (k) {
  case "continue": {
   const saved = readSavedState();
   if (!saved || !saved.engine) { syncCoverSaveUI(); return; }
   const nextEngine = EmperorV03Engine.createEngine();
   if (!nextEngine.importSave(saved.engine)) {
    clearProgress();
    syncCoverSaveUI();
    return;
   }
   engine = nextEngine;
   seenFactMaxRev = new Map(Array.isArray(saved.seenFactMaxRev) ? saved.seenFactMaxRev : []);
   unreadSnapshot = new Set();
   bookToday = [];
   chapters = [];
   book = [];
   slotFirst = null;
   sound("se-page");
   if (state().phase === "morning" && state().morningScenes.length) {
    startScene("morning", state().morningScenes);
   } else {
    openPlan();
   }
   return;
  }
  case "prologue": {
   if (readSavedState() && !confirm("重新开启轮回，清除当前进度？")) return;
   clearProgress();
   engine = EmperorV03Engine.createEngine();
   seenFactMaxRev = new Map();
   unreadSnapshot = new Set();
   bookToday = [];
   const k00 = (EmperorV03Script["K00"] || []).map(l => ({ ...l }));
   startScene("prologue", [{ key: "K00", t: "第一回", title: "序幕", lines: k00 }]);
   sound("se-page");
   return;
  }
  case "legacy":
   clearProgress();
   engine = EmperorV03Engine.createEngine();
   seenFactMaxRev = new Map();
   unreadSnapshot = new Set();
   bookToday = [];
   engine.act("start");
   openPlan();
   return;
  case "restart": restart(); return;
  case "sound": {
   const on = !window.lmaIsEnabled?.();
   window.lmaSetEnabled?.(on);
   $("sound").setAttribute("aria-pressed", String(on));
   $("sound").title = on ? "关闭声音" : "开启声音";
   $("sound").innerHTML = '<svg aria-hidden="true"><use href="#i-' + (on ? "music" : "mute") + '"/></svg>';
   return;
  }
  case "screen":
   (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => { $("screen").hidden = true; });
   return;
  case "notes":
   openBook();
   return;
  case "section": chooseSection(v); sound("se-page"); return;
  case "close": $("notebook").close?.(); return;
  case "book": bookIndex = (bookIndex + Number(v) + book.length) % book.length; showBook(); sound("se-page"); return;
  case "forward":
  case "prev":
   move(k);
   return;
  case "flashback-run":
   if (isOnFlashbackPlan() && chapter + 1 < chapters.length) {
    chapter++;
    beat = 0;
    paint();
    $("advance")?.focus({ preventScroll: true });
   }
   return;
 }

 if (mode !== "plan") return;
 switch (k) {
  case "permit":
   engine.act("permit", v || "toggle");
   plan();
   sound("se-pick");
   return;
  case "fold":
   engine.act("fold");
   page = 0;
   plan();
   sound("se-page");
   return;
  case "change":
   page = (page + Number(v) + pageCount) % pageCount;
   plan();
   sound("se-page");
   return;
  case "slot":
   if (s.pick && !s.slots[+v]) return placeAt(+v, s.pick);
   if (s.pick && s.slots[+v]) {
    // docs/27 §1.2: clicking occupied slot while picking shows exact occupied-slot message
    s.err = "此时段已有安排，请先撤回原事项。";
    plan();
    sound("se-error");
    focus(k, v);
    return;
   }
   if (s.slots[+v]) { slotFirst = null; engine.remove(+v); saveProgress(); sound("se-clear"); }
   else { slotFirst = slotFirst === +v ? null : +v; s.err = ""; sound("se-pick"); }
   plan();
   if (slotFirst !== null) $("actionTitle").focus();
   else focus(k, v);
   return;
  case "choose":
   if (slotFirst !== null) return placeAt(slotFirst, v);
   engine.act("choose", v);
   plan();
   sound("se-pick");
   if (s.pick) {
    const target = document.querySelector(".slot.open");
    if (target) { target.focus(); return; }
    $("selection").textContent = "没有可用时段，可撤回原安排或取消选择。";
    $("selection").classList.toggle("conflict", true);
   }
   focus(k, v);
   return;
  case "unpick":
   slotFirst = null;
   if (s.pick) engine.act("choose", s.pick);
   s.err = "";
   plan();
   $("actionTitle").focus();
   return;
  case "reuse": {
   slotFirst = null;
   const n = engine.reuse();
   plan(n ? "已沿用昨日安排的 " + n + " 项日程。" : "没有可直接沿用的事项。");
   if (n) saveProgress();
   sound(n ? "se-place" : "se-clear");
   return;
  }
  case "clear":
   slotFirst = null;
   engine.act("clear");
   plan();
   saveProgress();
   sound("se-clear");
   return;
  case "run":
   if (s.pick) { plan("还有选中的事项未放入时段，请点选时段或取消。"); return; }
   slotFirst = null;
   sound("se-run");
   engine.act("run");
   if (state().done) clearProgress();
   else saveProgress();
   startScene("read", state().scenes);
   return;
 }
}

$("screen").hidden = !document.fullscreenEnabled;
document.addEventListener("fullscreenchange", () => {
 const label = document.fullscreenElement ? "退出全屏" : "全屏";
 $("screen").title = label;
 $("screen").setAttribute("aria-label", label);
});
document.addEventListener("click", e => {
 const a = e.target.closest("[data-do]");
 if (a && !a.disabled) act(a.dataset.do, a.dataset.id);
 else if (!a && e.target.closest("#stage")) move("forward");
});
document.addEventListener("keydown", e => {
 if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return;
 if (isOnFlashbackPlan()) {
  if (e.key === " " || e.code === "Space" || e.key === "ArrowRight" || e.key === "ArrowLeft") {
   e.preventDefault();
  }
  return;
 }
 if (e.key === " " || e.code === "Space") {
  if (!$("notebook").open && mode !== "intro" && mode !== "plan" && !document.activeElement?.closest("#bar")) {
   e.preventDefault();
   move("forward");
  }
  return;
 }
 if (!["ArrowRight", "ArrowLeft"].includes(e.key)) return;
 const dir = e.key === "ArrowRight" ? "1" : "-1";
 if ($("notebook").open) { if (!bookScrollMode) act("book", dir); }
 else if (mode === "plan") { if (pageCount > 1) act("change", dir); else return; }
 else if (mode !== "intro") move(dir === "1" ? "forward" : "prev");
 e.preventDefault();
});
document.addEventListener("dragstart", e => {
 const a = e.target.closest('[data-do="choose"]');
 if (a && !a.disabled) e.dataTransfer.setData("text/plain", a.dataset.id);
});
document.addEventListener("dragover", e => { if (e.target.closest('[data-do="slot"]')) e.preventDefault(); });
document.addEventListener("drop", e => {
 const a = e.target.closest('[data-do="slot"]');
 if (a && mode === "plan") {
  e.preventDefault();
  const id = e.dataTransfer.getData("text/plain");
  if (Object.hasOwn(ACTION, id)) placeAt(+a.dataset.id, id);
 }
});
function preloadWebStageImages() {
 if (typeof Image === "undefined" || !document.querySelector?.('link[rel="stylesheet"]')) return;
 const urls = [
  "assets/stage/chamber.webp",
  "assets/stage/study.webp",
  "assets/stage/room.webp",
  "assets/stage/garden.webp",
  "assets/stage/street.webp",
  "assets/stage/live/zhao_neutral.webp",
  "assets/stage/live/qing_neutral.webp"
 ];
 const run = () => {
  for (const url of urls) {
   const img = new Image();
   img.src = url;
  }
 };
 if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
  window.requestIdleCallback(run, { timeout: 2500 });
 } else if (typeof setTimeout === "function") {
  setTimeout(run, 1200);
 }
}

window.addEventListener("resize", () => { if (mode === "plan") plan(); });
view("intro");
preloadWebStageImages();
})();
