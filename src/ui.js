// Complete v0.5 B playable AVG UI.
// Story prose comes strictly from EmperorV03Script (docs/18) and EmperorV03Slots (docs/23).
// System/UI/notebook/toast copy comes strictly from docs/27.
(() => {
const TIMES = EmperorV03Engine.TIMES;
const $ = id => document.getElementById(id);
let lastDawnBellRound = 0;

function playDawnBellOnce() {
 const r = state()?.round || 0;
 if (r > lastDawnBellRound && !isInFlashbackAudioMute()) {
  lastDawnBellRound = r;
  sound("se-dawn");
 }
}

function isFlashbackChapter(c) {
 return !!(c && (c.key === "K18" || c.key === "flashback_intro" || c.key === "flashback_plan" || c.isFlashbackPlan || c.isFlashback));
}
function isInFlashbackAudioMute() {
 return mode === "read" && isFlashbackChapter(chapters[chapter]);
}
const sound = id => { if (!isInFlashbackAudioMute()) window.lmaSe?.(id); };
let achAudioCtx = null;
function playAchChime(idx = 0) {
 if (isInFlashbackAudioMute()) return;
 if (typeof window !== "undefined" && window.lmaIsEnabled && !window.lmaIsEnabled()) return;
 const Ctx = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
 if (!Ctx) return;
 try {
  if (!achAudioCtx) achAudioCtx = new Ctx();
  if (achAudioCtx.state === "suspended") achAudioCtx.resume?.();
  const now = achAudioCtx.currentTime;
  const notes = [
   [1174.66, 1760.0], // D6 + A6
   [1318.51, 1975.53], // E6 + B6
   [1567.98, 2349.32]  // G6 + D7
  ];
  const pair = notes[Math.min(idx, notes.length - 1)];
  pair.forEach((freq, n) => {
   const osc = achAudioCtx.createOscillator();
   const gain = achAudioCtx.createGain();
   osc.type = n === 0 ? "sine" : "triangle";
   osc.frequency.setValueAtTime(freq, now);
   const peak = n === 0 ? 0.16 : 0.055;
   gain.gain.setValueAtTime(0.0001, now);
   gain.gain.exponentialRampToValueAtTime(peak, now + 0.01);
   gain.gain.exponentialRampToValueAtTime(0.0001, now + (n === 0 ? 0.78 : 0.48));
   osc.connect(gain);
   gain.connect(achAudioCtx.destination);
   osc.start(now);
   osc.stop(now + 0.82);
  });
 } catch {}
}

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
const backlog = typeof EmperorBacklog !== "undefined" ? EmperorBacklog.createBacklog() : null;
const ach = typeof EmperorAchievements !== "undefined" ? EmperorAchievements.createManager() : null;
let currentBatchId = 0, backlogRoundKey = "", lastFocusBeforeDialog = null;
let roundRunMeta = null, dayEndCheckedForBatch = false, dailyAchIdx = 0, achTimers = [];

function clearAchTimers() {
 while (achTimers.length) clearTimeout(achTimers.pop());
}
const liveExpr = typeof EmperorLiveExpr !== "undefined" ? EmperorLiveExpr : null;
const stageMotionApi = typeof EmperorStageMotion !== "undefined" ? EmperorStageMotion : null;
const stageMotion = stageMotionApi ? stageMotionApi.createController(() => ({
 stage: $("stage"),
 back: $("envParticles"),
 front: $("envParticlesFront")
})) : null;
const blinkCtrl = liveExpr ? liveExpr.createBlinkController(
 () => ({ emperor: $("actorEmperor"), girl: $("actorGirl") }),
 () => (mode === "prologue" || mode === "read" || mode === "morning") && !isOnFlashbackPlan()
) : null;
const accessoryCtrl = liveExpr && liveExpr.createAccessoryController ? liveExpr.createAccessoryController(
 () => ({ emperor: $("accEmperor"), girl: $("accGirl") })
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
 syncBacklogBtn();
}

function canShowBacklog() {
 return !!(backlog && mode && mode !== "intro" && mode !== "end" && !isOnFlashbackPlan());
}

function syncGalleryBtn() {
 const count = ach ? ach.unlockedCount() : 0;
 const topBtn = $("galleryBtn");
 const badge = $("galleryBadge");
 const covBtn = $("coverGalleryBtn");
 const showTop = count > 0 && mode && mode !== "intro" && mode !== "prologue" && !isOnFlashbackPlan();
 if (topBtn) topBtn.hidden = !showTop;
 if (badge) {
  const showDot = showTop && ach && ach.hasUnread();
  badge.hidden = !showDot;
  badge.textContent = showDot ? "新" : "";
 }
 if (covBtn) covBtn.hidden = !(count > 0 && mode === "intro");
}

function syncBacklogBtn() {
 const btn = $("backlogBtn");
 if (btn) btn.hidden = !canShowBacklog();
 syncGalleryBtn();
}

function isBacklogOpen() {
 return !!$("backlogDialog")?.open;
}

let pendingConfirm = null;

function isConfirmOpen() {
 return !!$("confirmDialog")?.open;
}

function closeConfirm(runAction = false) {
 const dlg = $("confirmDialog");
 const fn = pendingConfirm;
 pendingConfirm = null;
 if (dlg) {
  if (typeof dlg.close === "function") dlg.close();
  else dlg.open = false;
 }
 if (runAction && typeof fn === "function") fn();
}

function askConfirm(msg, onConfirm) {
 const dlg = $("confirmDialog");
 if (dlg && typeof dlg.showModal === "function") {
  pendingConfirm = onConfirm;
  const msgEl = $("confirmMsg");
  if (msgEl) msgEl.textContent = msg;
  dlg.showModal();
  return;
 }
 if (typeof confirm === "function" && confirm(msg)) onConfirm();
}

function isGalleryOpen() {
 return !!$("galleryDialog")?.open;
}

function isComicZoomOpen() {
 return !!$("comicZoomDialog")?.open;
}

function isAnyDialogOpen() {
 return !!$("notebook")?.open || isBacklogOpen() || isConfirmOpen() || isGalleryOpen() || isComicZoomOpen();
}

function openGallery() {
 if (!ach || ach.unlockedCount() === 0) return;
 if (isBacklogOpen()) closeBacklog(true);
 if ($("notebook")?.open) closeBook(true);
 lastFocusBeforeDialog = document.activeElement;
 ach.markAllRead();
 syncGalleryBtn();
 const galTitle = $("galleryTitle");
 if (galTitle) galTitle.textContent = "成就 · " + ach.unlockedCount() + " / " + ach.CATALOG.length;
 const grid = $("galleryGrid");
 if (grid) {
  const items = ach.getGalleryItems();
  grid.innerHTML = items.map(item => {
   if (!item.unlocked) {
    return '<div class="gallery-card is-locked" aria-hidden="true"><span>未遇</span></div>';
   }
   return '<button type="button" class="gallery-card" data-do="comic-zoom" data-id="' + esc(item.id) + '">' +
    '<div class="ach-paper"><img src="' + esc(item.img) + '" alt="' + esc(item.title) + '" draggable="false"></div>' +
    '<div class="gallery-card-info"><b>' + esc(item.title) + '</b></div>' +
   '</button>';
  }).join("");
 }
 const dlg = $("galleryDialog");
 if (dlg) {
  if (typeof dlg.showModal === "function") dlg.showModal();
  else dlg.open = true;
 }
 sound("se-page");
}

function closeGallery(skipRestore = false) {
 const dlg = $("galleryDialog");
 if (dlg) {
  if (typeof dlg.close === "function") dlg.close();
  else dlg.open = false;
 }
 if (!skipRestore && lastFocusBeforeDialog && typeof lastFocusBeforeDialog.focus === "function") {
  try { lastFocusBeforeDialog.focus({ preventScroll: true }); } catch {}
  lastFocusBeforeDialog = null;
 }
}

function openComicZoom(id) {
 const item = ach && ach.getById(id);
 if (!item) return;
 ach.markAllRead();
 syncGalleryBtn();
 const titleEl = $("comicZoomTitle");
 const imgEl = $("comicZoomImg");
 if (titleEl) titleEl.textContent = item.title;
 if (imgEl) { imgEl.src = item.img; imgEl.alt = item.title; }
 const dlg = $("comicZoomDialog");
 if (dlg) {
  if (typeof dlg.showModal === "function") dlg.showModal();
  else dlg.open = true;
 }
 sound("se-page");
}

function closeComicZoom() {
 const dlg = $("comicZoomDialog");
 if (dlg) {
  if (typeof dlg.close === "function") dlg.close();
  else dlg.open = false;
 }
}

function view(newMode) {
 mode = newMode;
 document.body.dataset.phase = mode;
 if (blinkCtrl) {
  if (mode === "prologue" || mode === "read" || mode === "morning") blinkCtrl.start();
  else blinkCtrl.stop();
 }
 if (accessoryCtrl) {
  if (mode === "prologue" || mode === "read" || mode === "morning") accessoryCtrl.start();
  else accessoryCtrl.stop();
 }
 if (stageMotion && mode !== "prologue" && mode !== "read" && mode !== "morning") {
  stageMotion.stop();
 }
 for (const id of ["intro", "plan", "stage"]) {
  $(id).classList.toggle("hide", id !== (mode === "intro" || mode === "plan" ? mode : "stage"));
 }
 updateHeaderLimit();
 syncNoteHints();
 if (mode === "intro") { syncCoverSaveUI(); audioMood = "intro"; window.lmaScene?.("intro"); }
 if (mode === "plan") { audioMood = "plan"; window.lmaScene?.("plan"); }
 if (mode === "prologue") { audioMood = "intro"; window.lmaScene?.("intro"); }
 if (mode === "end") { audioMood = "end"; window.lmaScene?.("end"); }
}

function focus(k, v) {
 document.querySelector('[data-do="' + k + '"]' + (v == null ? "" : '[data-id="' + v + '"]'))?.focus({ preventScroll: true });
}

let bookScrollMode = true;
let seenFactMaxRev = new Map();
let unreadSnapshot = new Set();

let cachedSave = null;
let saveGeneration = 0;
let cloudSaveLoading = false;
let cloudSaveHintText = "";
let cloudSaveSafetyTimer = null;

function isValidSavePayload(parsed) {
 return !!(parsed && !parsed.cleared && parsed.v === 1 && parsed.engine && parsed.engine.data);
}

function getCloudSave() {
 try {
  return (typeof window !== "undefined" && window.EmperorCloudSave) || null;
 } catch {
  return null;
 }
}

function readSavedState() {
 const cloud = getCloudSave();
 if (cloud && typeof cloud.readSync === "function") {
  try {
   const parsed = cloud.readSync();
   if (parsed && Array.isArray(parsed.achievements)) ach?.importIds(parsed.achievements);
   cachedSave = isValidSavePayload(parsed) ? parsed : null;
  } catch {
   cachedSave = null;
  }
 }
 return isValidSavePayload(cachedSave) ? cachedSave : null;
}

function hydrateCloudSave() {
 const cloud = getCloudSave();
 if (!cloud || typeof cloud.read !== "function") return;
 const gen = saveGeneration;
 const isAsyncCloud = !!cloud.isAsync;
 if (isAsyncCloud) {
  cloudSaveLoading = true;
  cloudSaveHintText = "正在读取云端进度…";
  if (mode === "intro") syncCoverSaveUI();
  if (cloudSaveSafetyTimer) clearTimeout(cloudSaveSafetyTimer);
  cloudSaveSafetyTimer = setTimeout(() => {
   if (cloudSaveLoading) {
    cloudSaveLoading = false;
    cloudSaveHintText = "";
    if (mode === "intro") syncCoverSaveUI();
   }
  }, 6000);
 }
 try {
  const res = cloud.read();
  if (res && typeof res.then === "function") {
   res.then(r => {
    if (cloudSaveSafetyTimer) { clearTimeout(cloudSaveSafetyTimer); cloudSaveSafetyTimer = null; }
    cloudSaveLoading = false;
    if (gen !== saveGeneration) return;
    if (r && r.ok) {
     if (r.data && Array.isArray(r.data.achievements)) ach?.importIds(r.data.achievements);
     cachedSave = isValidSavePayload(r.data) ? r.data : null;
     cloudSaveHintText = "";
    } else if (r && r.reason === "NOT_LOGGED_IN") {
     cloudSaveHintText = "未登录，当前暂不同步云端进度";
    } else if (r && r.reason && r.reason !== "BUSY") {
     cloudSaveHintText = "云端进度读取失败，可刷新重试或直接开始";
    } else {
     cloudSaveHintText = "";
    }
    if (mode === "intro") syncCoverSaveUI();
   }).catch(() => {
    if (cloudSaveSafetyTimer) { clearTimeout(cloudSaveSafetyTimer); cloudSaveSafetyTimer = null; }
    cloudSaveLoading = false;
    cloudSaveHintText = "";
    if (mode === "intro") syncCoverSaveUI();
   });
  } else if (res && res.ok) {
   cloudSaveLoading = false;
   if (res.data && Array.isArray(res.data.achievements)) ach?.importIds(res.data.achievements);
   cachedSave = isValidSavePayload(res.data) ? res.data : null;
   cloudSaveHintText = "";
   if (mode === "intro") syncCoverSaveUI();
  }
 } catch {
  cloudSaveLoading = false;
  cloudSaveHintText = "";
  if (mode === "intro") syncCoverSaveUI();
 }
}

function clearProgress() {
 saveGeneration += 1;
 cachedSave = null;
 const cloud = getCloudSave();
 if (!cloud) return;
 // Preserve unlocked achievement comics across restarts & victories using cleared tombstone
 if (ach && ach.unlockedCount() > 0 && typeof cloud.write === "function") {
  try {
   const res = cloud.write({ v: 1, cleared: true, ts: Date.now(), achievements: ach.exportIds() });
   if (res && typeof res.catch === "function") res.catch(() => {});
  } catch {}
  return;
 }
 if (typeof cloud.clear !== "function") return;
 try { cloud.clear(); } catch {}
}

function saveProgress() {
 if (engine.state.done) return;
 const engSave = engine.exportSave?.();
 if (!engSave) return;
 saveGeneration += 1;
 const payload = {
  v: 1,
  ts: Date.now(),
  engine: engSave,
  seenFactMaxRev: [...seenFactMaxRev.entries()],
  backlog: backlog ? backlog.exportCommitted() : null,
  achievements: ach ? ach.exportIds() : []
 };
 cachedSave = payload;
 const cloud = getCloudSave();
 if (!cloud || typeof cloud.write !== "function") return;
 try {
  const res = cloud.write(payload);
  if (res && typeof res.catch === "function") res.catch(() => {});
 } catch {
  try {
   const slim = { ...payload };
   delete slim.backlog;
   cachedSave = slim;
   cloud.write(slim);
  } catch {}
 }
}

function syncCoverSaveUI() {
 const saved = readSavedState();
 const contBtn = $("continueBtn");
 const contLbl = $("continueLabel");
 const proBtn = $("prologueBtn");
 const proLbl = $("prologueLabel");
 const hintEl = $("coverSaveHint");
 if (!contBtn || !proBtn) return;
 const hasSave = !!(saved && saved.engine && typeof saved.engine.round === "number");
 contBtn.hidden = !hasSave || cloudSaveLoading;
 contBtn.classList.toggle("is-continue", hasSave);
 if (hasSave && contLbl) {
  contLbl.textContent = "继续轮回 · 第" + saved.engine.round + "回";
 }
 proBtn.disabled = cloudSaveLoading;
 proBtn.classList.toggle("as-secondary", hasSave);
 if (proLbl) {
  proLbl.textContent = cloudSaveLoading ? "读取进度中…" : (hasSave ? "重新开启轮回" : "开启轮回");
 }
 if (hintEl) {
  hintEl.hidden = !cloudSaveHintText;
  hintEl.textContent = cloudSaveHintText;
 }
 syncGalleryBtn();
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
 if (isBacklogOpen()) closeBacklog(true);
 lastFocusBeforeDialog = document.activeElement;
 $("bookTabs").hidden = false;
 $("bookTitle").textContent = "御前记事簿";
 chooseSection("facts");
 const dlg = $("notebook");
 if (dlg) {
  if (typeof dlg.showModal === "function") dlg.showModal();
  else dlg.open = true;
 }
 sound("se-page");
}

function closeBook(skipRestore = false) {
 const dlg = $("notebook");
 if (dlg) {
  if (typeof dlg.close === "function") dlg.close();
  else dlg.open = false;
 }
 if (!skipRestore && lastFocusBeforeDialog && typeof lastFocusBeforeDialog.focus === "function") {
  try { lastFocusBeforeDialog.focus({ preventScroll: true }); } catch {}
  lastFocusBeforeDialog = null;
 }
}

function renderBacklog(scrollToBottom = false) {
 const roundsEl = $("backlogRounds");
 const listEl = $("backlogList");
 if (!backlog || !roundsEl || !listEl) return;
 const rounds = backlog.getRounds();
 if (!rounds.length) {
  roundsEl.innerHTML = "";
  listEl.innerHTML = '<p class="backlog-empty">尚未读到对话内容。</p>';
  return;
 }
 if (!backlogRoundKey || !rounds.some(r => r.key === backlogRoundKey)) {
  backlogRoundKey = backlog.getDefaultRoundKey();
 }
 roundsEl.innerHTML = rounds.map(r =>
  '<button type="button" class="backlog-round-btn" role="tab" data-do="backlog-round" data-id="' + esc(r.key) + '" aria-selected="' + String(r.key === backlogRoundKey) + '">' + esc(r.label) + '</button>'
 ).join("");
 const entries = backlog.getEntries(backlogRoundKey);
 let lastGroup = "";
 listEl.innerHTML = entries.map(e => {
  const group = [e.moment, e.title].filter(Boolean).join(" · ");
  let sep = "";
  if (group && group !== lastGroup) {
   lastGroup = group;
   sep = '<div class="backlog-scene-sep"><span>' + esc(group) + '</span></div>';
  }
  if (e.isNarration || !e.speaker) {
   return sep + '<p class="backlog-item is-narration"><span class="backlog-text">' + esc(e.text) + '</span></p>';
  }
  return sep + '<p class="backlog-item is-dialogue"><span class="backlog-speaker">' + esc(e.speaker) + '</span><span class="backlog-text">' + esc(e.text) + '</span></p>';
 }).join("");
 if (scrollToBottom) listEl.scrollTop = listEl.scrollHeight || 0;
 else listEl.scrollTop = 0;
}

function openBacklog() {
 if (!canShowBacklog()) return;
 if ($("notebook")?.open) closeBook(true);
 lastFocusBeforeDialog = document.activeElement;
 backlogRoundKey = backlog.getDefaultRoundKey();
 renderBacklog(true);
 const dlg = $("backlogDialog");
 if (dlg) {
  if (typeof dlg.showModal === "function") dlg.showModal();
  else dlg.open = true;
 }
 sound("se-page");
}

function closeBacklog(skipRestore = false) {
 const dlg = $("backlogDialog");
 if (dlg) {
  if (typeof dlg.close === "function") dlg.close();
  else dlg.open = false;
 }
 if (!skipRestore && lastFocusBeforeDialog && typeof lastFocusBeforeDialog.focus === "function") {
  try { lastFocusBeforeDialog.focus({ preventScroll: true }); } catch {}
  lastFocusBeforeDialog = null;
 }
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
 currentBatchId = backlog ? backlog.beginBatch() : 0;
 view(phase);
 paint();
 $("advance").focus({ preventScroll: true });
}

function syncStageAudio(c, line) {
 if (mode !== "read" && mode !== "morning" && mode !== "prologue") return;
 const snap = line && line.snap;
 const f = snap && snap.f;
 const today = snap && snap.today;
 let nextMood = "plan";
 if (isFlashbackChapter(c)) {
  nextMood = "silent";
 } else if (line && line.audioMood) {
  nextMood = line.audioMood;
 } else if (mode === "prologue" || c.key === "K00") {
  if (line && line.cue === "fall") nextMood = "hush";
  else if (line && line.shade === "dusk") nextMood = "crisis";
  else nextMood = "intro";
 } else if (line && line.cue === "fall") {
  nextMood = "hush";
 } else if (c.key === "K17") {
  nextMood = (f && f.won) ? "end" : "hush";
 } else if (
  c.key === "K12" || c.key === "E16-00A" || c.key === "E16-00C" || c.key === "E16-01F" ||
  c.key === "walk_C_pardon_fail" || c.key === "walk_D_missed" ||
  c.key === "chess_C_pardon_fail" || c.key === "chess_D_missed" ||
  (c.key.startsWith("E15-03") && line && /已过午时|来不及|没能赶上|已经来不及/.test(line.text || ""))
 ) {
  nextMood = "truth";
 } else if (((c.key === "K01" || c.key === "E12-04") && line && line.shade === "dusk") || c.key === "E14-05A") {
  nextMood = "crisis";
 } else if (c.key === "K05" || c.key === "K10" || c.key === "pardon_return") {
  nextMood = "ease";
 } else if (c.key.startsWith("walk_") && !(today && today.father && today.father.includes("未获救"))) {
  nextMood = (line && line.place === "garden") ? "garden" : "ease";
 } else if ((c.key.startsWith("chess_") || c.key.startsWith("meal_")) && !(today && today.father && today.father.includes("未获救"))) {
  nextMood = "ease";
 } else if (c.key === "daily") {
  nextMood = audioMood && audioMood !== "silent" ? audioMood : "plan";
 }
 if (nextMood === audioMood) return;
 audioMood = nextMood;
 if (nextMood === "silent") window.lmaStopAll?.();
 else window.lmaScene?.(nextMood);
}

function isOnFlashbackPlan() {
 const c = chapters[chapter];
 const line = c && c.lines && c.lines[beat];
 return mode === "read" && !!(c && (c.isFlashbackPlan || c.key === "flashback_plan" || (line && line.isFlashbackPlan)));
}

function isOnDailySummary() {
 const c = chapters[chapter];
 const line = c && c.lines && c.lines[beat];
 return mode === "read" && !!(c && line && (c.key === "daily" || line.shade === "daily"));
}

function renderDailyAchBox(animate = false) {
 const dailyAchEl = $("dailyAchBox");
 const stageEl = $("stage");
 if (!dailyAchEl) return;
 const newItems = ach ? ach.getDayNewItems() : [];
 if (!newItems.length) {
  dailyAchEl.hidden = true;
  dailyAchEl.innerHTML = "";
  stageEl?.classList?.toggle("has-ach", false);
  stageEl?.classList?.toggle("has-triple", false);
  return;
 }
 const count = newItems.length;
 const layoutCls = count >= 3 ? " is-triple" : count === 2 ? " is-multi" : "";
 stageEl?.classList?.toggle("has-ach", true);
 stageEl?.classList?.toggle("has-triple", count >= 3);
 dailyAchEl.hidden = false;
 dailyAchEl.innerHTML =
  '<div class="daily-ach-list' + layoutCls + '">' +
  newItems.map((item, idx) =>
   '<button type="button" class="daily-ach-card' + (animate ? " is-fresh" : "") + '" style="--ach-i:' + idx + '" data-do="comic-zoom" data-id="' + esc(item.id) + '">' +
    '<div class="ach-paper">' +
     '<span class="ach-seal" aria-hidden="true">新成就</span>' +
     '<img src="' + esc(item.img) + '" alt="' + esc(item.title) + '" draggable="false">' +
    '</div>' +
    '<div class="daily-ach-meta"><b>' + esc(item.title) + '</b></div>' +
   '</button>'
  ).join("") +
  '</div>' +
  '<div class="daily-ach-progress' + (animate ? " is-fresh" : "") + '">成就进度 <b>' + ach.unlockedCount() + '</b> / ' + ach.CATALOG.length + '</div>';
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
  if (stageMotion) stageMotion.stop();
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

 const isDailyCard = c.key === "daily" || line.shade === "daily";
 const expr = liveExpr ? liveExpr.resolveAt(c, beat) : { emperor: "neutral", girl: "neutral" };
 const prevLine = beat > 0 ? lines[beat - 1] : null;
 const motion = stageMotionApi
  ? stageMotionApi.resolveMotion({ chapter: c, line, prevLine, beat, expr, isFlashback: isFlashbackScene, isDailyCard })
  : { preset: "none", nightBreak: false, morrowOpen: false, cam: "", posFx: "", empFx: "", girlFx: "" };

 const baseStageCls = line.cue === "fall" ? "blackout"
  : line.cue === "round" ? "dawn-card"
  : line.cue === "wake" ? "waking"
  : isDailyCard ? "daily"
  : line.shade || "";

 $("stage").className = [baseStageCls, motion.cam, motion.morrowOpen ? "fx-morrow-open" : ""].filter(Boolean).join(" ");

 $("backdrop").className = place;
 $("portrait").className = [portrait, motion.posFx].filter(Boolean).join(" ");
 const empEl = $("actorEmperor"), girlEl = $("actorGirl");
 if (liveExpr) {
  if (empEl) empEl.setAttribute("data-expr", expr.emperor);
  if (girlEl) girlEl.setAttribute("data-expr", expr.girl);
 }
 if (empEl) empEl.className = "actor emperor" + (motion.empFx ? " " + motion.empFx : "");
 if (girlEl) girlEl.className = "actor girl" + (motion.girlFx ? " " + motion.girlFx : "");
 if (stageMotion) stageMotion.sync(motion.preset, motion.nightBreak);
 const momentText = line.time || c.t || "";
 const titleText = (line.snap && line.snap.sceneTitle) || c.title || "";
 const showMoment = momentText && momentText !== titleText ? momentText : "";
 $("moment").textContent = showMoment;
 $("moment").hidden = !showMoment;
 $("sceneName").textContent = titleText;

 const rawSpeaker = line.speaker || "";
 const isNarration = rawSpeaker === "旁白" || rawSpeaker === "";
 const isDialogue = !isNarration && !isDailyCard;
 // docs/30 §3.9: Inside K18 (Qingxiang POV), Zhao Heng must display as "赵衡", not "你"
 const displaySpeaker = isNarration ? "" : (rawSpeaker === "赵衡" && !isFlashbackScene) ? "你" : rawSpeaker;
 $("speaker").textContent = displaySpeaker;
 $("speaker").hidden = !displaySpeaker;
 $("lines").classList.toggle("continued", !!line.continuation && !!displaySpeaker);
 $("lines").classList.toggle("narration", isNarration);
 $("lines").classList.toggle("review", false);

 const displayedText = isDialogue ? line.text.replace(/^[“”]+|[“”]+$/g, "") : line.text;
 const storyEl = $("story");
 const dailyAchEl = $("dailyAchBox");
 if (isDailyCard && Array.isArray(line.ledger)) {
  storyEl.innerHTML = renderLedgerRows(line.ledger);
  if (ach && !dayEndCheckedForBatch && roundRunMeta) {
   dayEndCheckedForBatch = true;
   dailyAchIdx = 0;
   ach.checkDayEnd({ ...roundRunMeta, won: !!state().done });
   if (!state().done && ach.getDayNewItems().length > 0) saveProgress();
  }
  const newItems = ach ? ach.getDayNewItems() : [];
  const hasNewAch = newItems.length > 0;
  const achSoundKey = "daily-ach:" + chapter + ":" + beat;
  const isFreshReveal = hasNewAch && !toastPlayed.has(achSoundKey);
  renderDailyAchBox(isFreshReveal);
  if (isFreshReveal) {
   toastPlayed.add(achSoundKey);
   clearAchTimers();
   if (typeof setTimeout === "function") {
    newItems.forEach((_, idx) => {
     const stampAt = 1260 + idx * 500;
     achTimers.push(setTimeout(() => {
      if (isOnDailySummary()) {
       if (idx === 0) sound("se-place");
       playAchChime(idx);
      }
     }, stampAt));
    });
   }
  }
 } else {
  clearAchTimers();
  storyEl.textContent = displayedText;
  if (dailyAchEl) { dailyAchEl.hidden = true; dailyAchEl.innerHTML = ""; }
  $("stage")?.classList?.toggle("has-ach", false);
  if (ach && mode === "read" && !isFlashbackScene) {
   ach.checkBeat(c, line);
  }
 }
 if ($("advance")) {
  $("advance").disabled = isDailyCard;
  if (isDailyCard && document.activeElement === $("advance")) $("advance").blur?.();
 }
 syncGalleryBtn();
 if (storyEl && storyEl.classList && storyEl.classList.toggle) {
  storyEl.classList.toggle("line-in", false);
  void storyEl.offsetWidth;
  storyEl.classList.toggle("line-in", true);
 }
 if (backlog && !isDailyCard && c.key !== "flashback_intro" && displayedText && displayedText.trim()) {
  let rKey, rLabel;
  if (mode === "prologue") {
   rKey = "prologue";
   rLabel = "第一回";
  } else if (isFlashbackScene) {
   const hl = (line.snap && line.snap.headerLimit) || "第一回 · 回溯";
   rKey = hl.includes("第二回") ? "FB2" : "FB1";
   rLabel = hl;
  } else {
   const r = state().round || 2;
   rKey = "R" + r;
   const cnD = ["零","一","二","三","四","五","六","七","八","九"];
   const cnR = r <= 9 ? cnD[r] : r === 10 ? "十" : r < 20 ? "十" + cnD[r % 10] : cnD[Math.floor(r / 10)] + "十" + (r % 10 ? cnD[r % 10] : "");
   rLabel = "第" + cnR + "回";
  }
  backlog.record({
   batchId: currentBatchId,
   chapterIdx: chapter,
   lineIdx: beat,
   roundKey: rKey,
   roundLabel: rLabel,
   isFlashback: isFlashbackScene,
   speaker: displaySpeaker,
   text: displayedText,
   isNarration,
   title: titleText,
   moment: showMoment || momentText
  });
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
 $("next").textContent = isDailyCard ? "确认"
  : !last ? "继续  ▸"
  : mode === "prologue" ? "进入日程安排"
  : mode === "morning" ? "进入日程安排"
  : mode === "read" ? (state().done ? "回到封面" : "再次醒来")
  : "回到封面";
 $("advance").setAttribute("aria-label", $("next").textContent);
 syncNoteHints();

 if (line.cue && !played.has(chapter + ":" + line.cue)) {
  played.add(chapter + ":" + line.cue);
  if (!isInFlashbackAudioMute()) {
   if (line.cue === "wake") playDawnBellOnce();
  }
 }
 if (line.audioMe && !played.has(chapter + ":" + beat + ":me:" + line.audioMe)) {
  played.add(chapter + ":" + beat + ":me:" + line.audioMe);
  if (!isInFlashbackAudioMute()) window.lmaMe?.(line.audioMe);
 }
 if (line.audioSe && !played.has(chapter + ":" + beat + ":se:" + line.audioSe)) {
  played.add(chapter + ":" + beat + ":se:" + line.audioSe);
  if (!isInFlashbackAudioMute()) sound(line.audioSe);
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
  const leavingFlashback = isFlashbackChapter(c);
  const enteringDaily = chapters[chapter + 1]?.key === "daily";
  chapter++;
  beat = 0;
  if (!leavingFlashback && !enteringDaily) sound("se-page");
 } else {
  if (mode === "prologue") {
   backlog?.commitCheckpoint();
   engine.act("start");
   openPlan();
   return;
  }
  if (mode === "morning") {
   backlog?.commitCheckpoint();
   engine.finishMorning();
   sound("se-page");
   openPlan();
   return;
  }
  if (mode === "read") {
   if (state().done) {
    ach?.flushPending();
    ach?.clearDayNew();
    clearProgress();
    restart(true);
    return;
   }
   ach?.clearDayNew();
   backlog?.commitCheckpoint();
   engine.act("next");
   playDawnBellOnce();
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

function doRestart() {
 if ($("notebook")?.open) closeBook(true);
 if (isBacklogOpen()) closeBacklog(true);
 if (isConfirmOpen()) closeConfirm(false);
 if (isComicZoomOpen()) closeComicZoom();
 if (isGalleryOpen()) closeGallery(true);
 clearProgress();
 ach?.resetRunCounters();
 clearAchTimers();
 roundRunMeta = null;
 dayEndCheckedForBatch = false;
 dailyAchIdx = 0;
 backlog?.clear();
 backlogRoundKey = "";
 lastDawnBellRound = 0;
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

function restart(skipConfirm = false) {
 if (!skipConfirm && mode !== "intro") {
  askConfirm("重新开始，清除已记下的事情？", doRestart);
  return;
 }
 doRestart();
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
   backlog?.clear();
   backlogRoundKey = "";
   if (saved.backlog) backlog?.importCommitted(saved.backlog);
   seenFactMaxRev = new Map(Array.isArray(saved.seenFactMaxRev) ? saved.seenFactMaxRev : []);
   const isLegacyNoUrgentField = !saved.engine?.data?.f || typeof saved.engine.data.f.urgent_dispatch_known === "undefined";
   if (isLegacyNoUrgentField && (seenFactMaxRev.get("COURT") || 0) >= 2) {
    seenFactMaxRev.set("COURT", 3);
   }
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
   const startFresh = () => {
    clearProgress();
    backlog?.clear();
    backlogRoundKey = "";
    engine = EmperorV03Engine.createEngine();
    seenFactMaxRev = new Map();
    unreadSnapshot = new Set();
    bookToday = [];
    const k00 = (EmperorV03Script["K00"] || []).map(l => ({ ...l }));
    startScene("prologue", [{ key: "K00", t: "第一回", title: "八月初八", lines: k00 }]);
    sound("se-page");
   };
   if (readSavedState()) {
    askConfirm("重新开启轮回，清除当前进度？", startFresh);
    return;
   }
   startFresh();
   return;
  }
  case "confirm-ok": closeConfirm(true); return;
  case "confirm-cancel": closeConfirm(false); return;
  case "legacy":
   clearProgress();
   backlog?.clear();
   backlogRoundKey = "";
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
  case "close": closeBook(); return;
  case "backlog":
   if (isBacklogOpen()) closeBacklog();
   else openBacklog();
   return;
  case "backlog-round":
   if (v && backlog) {
    backlogRoundKey = v;
    renderBacklog(false);
    sound("se-page");
   }
   return;
  case "backlog-close":
   closeBacklog();
   return;
  case "gallery":
   if (isGalleryOpen()) closeGallery();
   else openGallery();
   return;
  case "gallery-close":
   closeGallery();
   return;
  case "comic-zoom":
   if (v) openComicZoom(v);
   return;
  case "comic-zoom-close":
   closeComicZoom();
   return;
  case "daily-ach-nav":
   if (ach && ach.getDayNewItems().length > 1) {
    dailyAchIdx += Number(v) || 0;
    renderDailyAchBox(false);
    sound("se-page");
   }
   return;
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
   roundRunMeta = {
    round: s.round,
    hadCourtOption: sortedAvail().includes("court") && valid("court", 0),
    didCourt: s.slots[0]?.id === "court",
    courtDoneEver: !!s.f.court,
    emptySchedule: !s.slots[0] && !s.slots[1]
   };
   dayEndCheckedForBatch = false;
   dailyAchIdx = 0;
   ach?.clearDayNew();
   sound("se-run");
   engine.act("run");
   if (!state().done) saveProgress();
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
 if (a && !a.disabled) {
  if (a.dataset.do === "choose" && e.detail >= 2 && mode === "plan") {
   const id = a.dataset.id;
   const s = state();
   const targetSlot = (!s.slots[0] && valid(id, 0)) ? 0 : (!s.slots[1] && valid(id, 1)) ? 1 : -1;
   if (targetSlot >= 0) { placeAt(targetSlot, id); return; }
  }
  act(a.dataset.do, a.dataset.id);
 } else if (!a && !isAnyDialogOpen() && !isOnFlashbackPlan() && !isOnDailySummary() && e.target.closest("#stage")) {
  move("forward");
 }
});
document.addEventListener("keydown", e => {
 if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return;
 if (e.key === "Escape") {
  if (isComicZoomOpen()) { e.preventDefault(); closeComicZoom(); return; }
  if (isGalleryOpen()) { e.preventDefault(); closeGallery(); return; }
  if (isConfirmOpen()) { e.preventDefault(); closeConfirm(false); return; }
  if (isBacklogOpen()) { e.preventDefault(); closeBacklog(); return; }
  if ($("notebook")?.open) { e.preventDefault(); closeBook(); return; }
  return;
 }
 if (isOnFlashbackPlan()) {
  if (e.key === " " || e.code === "Space" || e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "l" || e.key === "L") {
   e.preventDefault();
  }
  return;
 }
 if ((e.key === "l" || e.key === "L") && canShowBacklog()) {
  const tag = document.activeElement?.tagName;
  if (tag !== "INPUT" && tag !== "TEXTAREA" && !document.activeElement?.isContentEditable) {
   e.preventDefault();
   if (isBacklogOpen()) closeBacklog();
   else openBacklog();
  }
  return;
 }
 if (isBacklogOpen()) {
  if (e.key === " " || e.code === "Space" || e.key === "ArrowRight" || e.key === "ArrowLeft") {
   e.preventDefault();
  }
  return;
 }
 if (e.key === " " || e.code === "Space") {
  if (isOnDailySummary()) { e.preventDefault(); return; }
  if (!$("notebook").open && mode !== "intro" && mode !== "plan" && !document.activeElement?.closest("#bar")) {
   e.preventDefault();
   move("forward");
  }
  return;
 }
 if (!["ArrowRight", "ArrowLeft"].includes(e.key)) return;
 if (isOnDailySummary() && e.key === "ArrowRight") { e.preventDefault(); return; }
 const dir = e.key === "ArrowRight" ? "1" : "-1";
 if ($("notebook").open) { if (!bookScrollMode) act("book", dir); }
 else if (mode === "plan") { if (pageCount > 1) act("change", dir); else return; }
 else if (mode !== "intro") move(dir === "1" ? "forward" : "prev");
 e.preventDefault();
});
$("notebook")?.addEventListener?.("click", e => {
 if (e.target === $("notebook")) closeBook();
});
$("backlogDialog")?.addEventListener?.("click", e => {
 if (e.target === $("backlogDialog")) closeBacklog();
});
$("confirmDialog")?.addEventListener?.("click", e => {
 if (e.target === $("confirmDialog")) closeConfirm(false);
});
$("galleryDialog")?.addEventListener?.("click", e => {
 if (e.target === $("galleryDialog")) closeGallery();
});
$("comicZoomDialog")?.addEventListener?.("click", e => {
 if (e.target === $("comicZoomDialog")) closeComicZoom();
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
 if (typeof Image === "undefined") return;
 if (typeof location !== "undefined" && location.protocol === "file:") return;
 const urls = [
  "assets/stage/chamber.webp",
  "assets/stage/chamber_dusk.webp",
  "assets/stage/chamber_night.webp",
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
window.__emperorOnCloudSaveReady = hydrateCloudSave;
window.__emperorOnCloudSaveAuthChange = () => {
 if (mode === "intro" && !cachedSave && !cloudSaveLoading) hydrateCloudSave();
};
hydrateCloudSave();
view("intro");
preloadWebStageImages();
})();
