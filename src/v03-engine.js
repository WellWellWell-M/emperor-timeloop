// v0.5 B Two-Slot (上午 / 下午) Light-Deduction Interactive Novel Engine.
// All story prose comes strictly from EmperorV03Script (docs/18), EmperorV03Slots (docs/23),
// and verbatim adaptation copy from docs/28.
// All UI/notebook/card/hint/toast/ledger copy comes strictly from docs/27 and docs/28.
// Mechanics and state transitions match docs/25, docs/26, docs/27, and docs/28.
(() => {
const TIMES = ["上午", "下午"];

const ACTIONS = {
 court:   { id: "court",   name: "照常上朝",     window: "AM",  cat: "initial", desc: "处置朝中待议的赈银之事。" },
 diet:    { id: "diet",    name: "更换今日膳食", window: "AM",  cat: "initial", desc: "撤去原定的鱼菜，看看换一顿饭有何不同。" },
 kitchen: { id: "kitchen", name: "查问御膳房",   window: "ANY", cat: "initial", desc: "查一查今日食单与经手记录。" },
 out:     { id: "out",     name: "出宫暂避",     window: "PM",  cat: "initial", desc: "到别苑暂住，看换一处地方能否避过日暮的病发。" },
 consult: { id: "consult", name: "召太医问诊",   window: "ANY", cat: "initial", desc: "请太医诊脉，问明日暮剧痛的缘由。" },
 ask:     { id: "ask",     name: "询问宫女",     window: "ANY", cat: "core",    desc: "屏退左右，问清她那回病发时为何有异样。" },
 archive: { id: "archive", name: "翻查先帝医案", window: "ANY", cat: "core",    desc: "赴内库查阅先帝医案，记下病发前后的情形。" },
 trial:   { id: "trial",   name: "尝试诊治",     window: "PM",  cat: "core",    desc: "请太医合参先帝医案与她所记病况，试一试能否减缓病势。" },
 leave:   { id: "leave",   name: "准许青葙告假", window: "AM",  cat: "core",    desc: "应她所求，准她上午出宫，午时回来。" },
 roster:  { id: "roster",  name: "查旧案经手医官", window: "ANY", cat: "core",  desc: "核对太医院旧录，追查当年看过先帝病势的医官。" },
 deep:    { id: "deep",    name: "深入观察病势", window: "PM",  cat: "core",    desc: "再次试治，留意这回熬过酉时后病势如何。" },
 pardon:  { id: "pardon",  name: "拟赦令并送达", window: "ANY", cat: "core",    desc: "依她所求拟赦书，须在午时前送达刑部。", repeatDesc: "曾办成此事；若想今日再赦，仍须午前送达。" },
 meal:    { id: "meal",    name: "一道用饭",     window: "ANY", cat: "social",  desc: "叫青葙坐下来，一道吃些东西。" },
 chess:   { id: "chess",   name: "一道下棋",     window: "ANY", cat: "social",  desc: "摆出棋盘，同青葙下一局棋。" },
 rescue:  { id: "rescue",  name: "赦接周太医",   window: "AM",  cat: "endgame", desc: "在午时前赦出周怀仁，并接他入宫。" },
 treat:   { id: "treat",   name: "请周太医诊治", window: "PM",  cat: "endgame", desc: "请已经接入宫的周怀仁依当年所见与现今病况诊治。" }
};

const INITIAL_IDS = ["court", "diet", "kitchen", "out", "consult"];
const SOCIAL_IDS = ["meal", "chess"];

const S = () => globalThis.EmperorV03Script || {};
const SLOTS = () => globalThis.EmperorV03Slots || {};

// docs/28 §2.4: General Chinese numerals for death counts (2 -> 两, 12 -> 十二, 20 -> 二十, 22 -> 二十二; never 十两)
function cnNum(n) {
 const digits = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
 if (n === 2) return "两";
 if (n >= 0 && n <= 9) return digits[n];
 if (n === 10) return "十";
 if (n < 20) return "十" + digits[n % 10];
 if (n < 100) {
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return digits[tens] + "十" + (ones ? digits[ones] : "");
 }
 if (n < 1000) {
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;
  if (rem === 0) return digits[hundreds] + "百";
  if (rem < 10) return digits[hundreds] + "百零" + digits[rem];
  if (rem < 20) return digits[hundreds] + "百一十" + (rem % 10 ? digits[rem % 10] : "");
  return digits[hundreds] + "百" + cnNum(rem);
 }
 return String(n);
}

// docs/28 §1.1: Explicit anchor locator (never silently fall back to 0 or -1)
function findAnchor(lines, pred, label, fromIdx = 0) {
 for (let i = fromIdx; i < lines.length; i++) {
  if (pred(lines[i], i)) return i;
 }
 throw new Error(`[v0.5B anchor missing] ${label}`);
}

function cloneLines(key, overrides = null) {
 const raw = S()[key];
 if (!raw || !raw.length) return [];
 return raw.map(l => {
  const copy = overrides ? { ...l, ...overrides } : { ...l };
  if (copy.notices) delete copy.notices; // docs/27 §1.2: sole toast source is docs/27 + docs/28
  return copy;
 });
}

function cloneSlot(slotId, overrides = null) {
 const raw = SLOTS()[slotId];
 if (!raw || !raw.length) return [];
 return raw.map(l => {
  const copy = overrides ? { ...l, ...overrides } : { ...l };
  if (copy.notices) delete copy.notices;
  return copy;
 });
}

function normalizeSpeakers(lines, named, sceneKey) {
 if (!named || sceneKey === "K00" || sceneKey === "K05" || sceneKey === "K18") return lines;
 return lines.map(l => (l.speaker === "宫女" ? { ...l, speaker: "青葙" } : l));
}

function socialStage(mem) {
 if (mem.has("truth")) return "D";
 if (mem.has("leave")) return "C";
 if (mem.has("trial")) return "B";
 return "A";
}

function hasMedicalClue(mem) {
 return mem.has("roster") || mem.has("deep");
}

function makeDefaultF() {
 return {
  anomaly: false,
  mutual: false,
  observeAgreed: false,
  observation: false,
  named: false,
  court: false,
  diet_test: false,
  kitchen: false,
  out_test: false,
  consult: false,
  archive: false,
  trial: false,
  trial_directions: false,
  leave_requested: false,
  leave_completed: false,
  pardon_requested: false,
  pardon_ever: false,
  pardon_returned_ever: false,
  roster: false,
  deep: false,
  truth: false,
  rescue_ever: false,
  old_case_known: false,
  won: false,
  review_started: false,
  girl_released: false,
  father_departed: false
 };
}

function cloneF(f) {
 return { ...f };
}

function cloneToday(t) {
 return t ? { ...t } : {};
}

// docs/28 §4.2: Header priority distinguishes historical extension from current day's real death/time
function baseHeaderFor(f, today = null) {
 if (f.won) return { headerDate: "八月初九", headerLimit: "初九 · 生机", headerBroken: true };
 if (today && today.midnight) return { headerDate: "八月初八", headerLimit: "子时", headerBroken: true };
 if (today && today.haiNow) return { headerDate: "八月初八", headerLimit: "亥时", headerBroken: true };
 if (today && today.xuNow) return { headerDate: "八月初八", headerLimit: "戌时", headerBroken: true };
 if (today && today.youDeath) return { headerDate: "八月初八", headerLimit: "酉时", headerBroken: false };
 if (f.trial) return { headerDate: "八月初八", headerLimit: "曾至戌时", headerBroken: true };
 if (f.anomaly) return { headerDate: "八月初八", headerLimit: "酉时大限", headerBroken: false };
 return { headerDate: "八月初八", headerLimit: "昨回 · 酉时", headerBroken: false };
}

function createEngine() {
 const s = {
  round: 2,
  phase: "intro", // intro | morning | plan | read | end
  done: false,
  mem: new Set(),
  f: makeDefaultF(),
  r2SawDocDinner: false,    // docs/28 §2.2: strictly from Round 2
  priorDoctorAtDusk: false, // docs/28 §2.3: strictly from PRIOR round dusk with doctor present
  seen: {
   named: false,
   leaveAsked: false,
   pardonAsked: false,
   k12Played: false,
   deepConfirmed: false,
   rescueEver: false,
   k13Played: false,
   pardonEverSucceeded: false,
   mealEver: false,
   chessEver: false,
   fatherCoreLunchRead: false,
   pardonEchoPlayed: false,
   announcedCards: new Set(),
   social: new Set()
  },
  firstSeenRound: {},
  firstSeenSocialVer: {},
  pending: {
   r2DoctorDusk: null,
   askNextMorning: false,
   firstObsHadDoctor: false,
   trialNextMorning: false,
   leaveNextMorning: false,
   deepConfirmNextMorning: false,
   dawnReveal: false,
   k12NextMorning: false,
   prevRescueNoTreat: false
  },
  morningLedger: [], // docs/28 §4.1: carries dawn K11 entry into current round's ledger
  prevPardonLate: false,
  prevPardonFailReason: "", // "" | "am_normal_late" | "pm_late" 
  prevRescueNoTreatHint: false,
  prevMissedFatherHint: false,
  isFirstEndgamePlan: false,
  endgamePlanCount: 0,
  slots: [null, null],
  pick: null,
  showFolded: false,
  err: "",
  prevEnd: "",
  lastPlan: null,
  history: [],
  scenes: [],
  morningScenes: [],
  morningDone: true,
  dayStartMem: new Set(),
  dayStartF: makeDefaultF(),
  dayStartNamed: false,
  dayStartLeaveAsked: false,
  dayStartPardonAsked: false,
  dayStartPrevEnd: "",
  morningStartMem: new Set(),
  morningStartF: makeDefaultF(),
  morningStartNamed: false,
  morningStartLeaveAsked: false,
  morningStartPardonAsked: false,
  preMorningSave: null,
  preRunSave: null
 };

 function has(k) { return s.mem.has(k); }

 function valid(id, slotIdx) {
  const a = ACTIONS[id];
  if (!a || (slotIdx !== 0 && slotIdx !== 1)) return false;
  if (a.window === "AM" && slotIdx !== 0) return false;
  if (a.window === "PM" && slotIdx !== 1) return false;
  const other = s.slots[1 - slotIdx];
  if (other && other.id === id) return false;
  return true;
 }

 function ids() {
  return s.slots.filter(Boolean).map(x => x.id);
 }

 // Determine applicable unseen social version keys for the current slots & stage (docs/30 §3.1, §3.7)
 function applicableSocialVersions(id) {
  const st = socialStage(s.mem);
  const am = s.slots[0]?.id || null;
  const pm = s.slots[1]?.id || null;
  if (st === "D") {
   if (am === "rescue") {
    return [`${id}_D_palace`];
   }
   const vers = [];
   if (!am || am === id) vers.push(`${id}_D_wait`);
   if (!pm || pm === id) vers.push(`${id}_D_missed`);
   if (!vers.length) {
    return [`${id}_D_wait`, `${id}_D_missed`];
   }
   return vers;
  }
  if (st === "B" && am === "leave") {
   return [`${id}_C`];
  }
  if (st === "C") {
   if (id === "meal" && am === "pardon" && has("court")) {
    return ["meal_C_pardon"];
   }
   if (id === "chess" && am === "pardon" && !has("court")) {
    return ["chess_C_pardon_fail"];
   }
   return [`${id}_C`];
  }
  return [`${id}_${st}`];
 }

 function isSocialFresh(id) {
  const vers = applicableSocialVersions(id);
  return vers.some(v => !s.seen.social.has(v));
 }

 function availableSet() {
  const avail = new Set();
  if (s.done || has("won")) return avail;
  if (has("truth")) {
   avail.add("rescue");
   avail.add("treat");
   avail.add("meal");
   avail.add("chess");
   return avail;
  }
  for (const id of INITIAL_IDS) {
   if (!has(id)) avail.add(id);
  }
  if (has("anomaly") && !has("ask")) avail.add("ask");
  if (has("consult") && !has("archive")) avail.add("archive");
  if (has("archive") && has("ask") && !has("trial")) avail.add("trial");
  // docs/30 §3.1: meal/chess unlock only on the morning after first actual trial extension (K08)
  if (has("trial")) {
   avail.add("meal");
   avail.add("chess");
   if (s.seen.leaveAsked && !has("leave")) avail.add("leave");
   if (!has("roster")) avail.add("roster");
   if (!has("deep")) avail.add("deep");
  }
  if (has("leave") && s.seen.pardonAsked) {
   avail.add("pardon");
  }
  return avail;
 }

 function recordFirstSeenForPlan() {
  const avail = availableSet();
  for (const id of avail) {
   if (!INITIAL_IDS.includes(id)) {
    if (s.firstSeenRound[id] == null) {
     s.firstSeenRound[id] = s.round;
    }
   }
  }
  if (has("truth")) {
   s.endgamePlanCount += 1;
   s.isFirstEndgamePlan = s.endgamePlanCount === 1;
  }
 }

 function pool() {
  const avail = availableSet();
  const main = [];
  const folded = [];
  const order = [
   "rescue", "treat",
   "leave", "pardon", "roster", "deep",
   "trial", "ask", "archive",
   "court", "diet", "kitchen", "out", "consult",
   "meal", "chess"
  ];
  for (const id of order) {
   if (!avail.has(id)) continue;
   let isFolded = false;
   if (has("trial") && INITIAL_IDS.includes(id)) {
    // docs/30 §3.2: court stays in main pool after K10 if not yet completed
    if (!(id === "court" && s.seen.pardonAsked && !has("court"))) {
     isFolded = true;
    }
   } else if (id === "pardon" && has("pardon")) {
    isFolded = true;
   } else if (SOCIAL_IDS.includes(id) && !isSocialFresh(id)) {
    isFolded = true;
   }
   if (isFolded) folded.push(id);
   else main.push(id);
  }
  return { main, folded };
 }

 function sortedAvail() {
  const { main, folded } = pool();
  return s.showFolded ? main.concat(folded) : main;
 }

 function cardDesc(id) {
  const a = ACTIONS[id];
  if (!a) return "";
  if (id === "court" && s.seen.pardonAsked && !has("court")) {
   return "照常上朝，并问明急旨如何尽早送达。";
  }
  if (id === "pardon") {
   if (!has("court")) return "常例送件恐误午时，须先上朝问明急旨送法。";
   if (has("pardon") && a.repeatDesc) return a.repeatDesc;
  }
  return a.desc;
 }

 function cardMeta(id) {
  const a = ACTIONS[id];
  const winTag = id === "pardon"
   ? (has("court") ? "上午有效" : "上午·须知急旨")
   : a.window === "AM" ? "上午" : a.window === "PM" ? "下午" : "均可";
  const isSocial = SOCIAL_IDS.includes(id);
  let isNew = false;
  let isNewStory = false;
  if (isSocial) {
   isNew = s.firstSeenRound[id] === s.round;
   isNewStory = !isNew && isSocialFresh(id);
  } else if (!INITIAL_IDS.includes(id)) {
   isNew = s.firstSeenRound[id] === s.round;
  }
  return {
   quick: winTag,
   isQuick: false,
   isNew,
   isNewStory,
   leisure: isSocial,
   desc: cardDesc(id)
  };
 }

 function canPermit() { return false; }

 function warnings() {
  const w = [];
  const am = s.slots[0]?.id || null;
  const pm = s.slots[1]?.id || null;
  if (am === "pardon" && !has("court")) {
   w.push("照常例送达，可能赶不上午时；可先上朝问明急旨送法。");
  }
  if (pm === "pardon") {
   w.push("午时为期限，下午送达将来不及。");
  }
  if (pm === "treat" && am !== "rescue") {
   w.push("若上午没有接到周太医，下午便无法请他诊治。");
  }
  return w;
 }

 function morningHint() {
  if (s.round === 2) {
   return "昨日于酉时病发，醒来却还是八月初八。离日暮还有一日，可以从所见的异样入手。";
  }
  if (has("truth")) {
   if (s.isFirstEndgamePlan) return "周怀仁须在午时前接出入宫，午后才可请他诊治。";
   if (s.prevRescueNoTreatHint) return "上回虽已接到周怀仁，今日仍须重新接他入宫，方能请他诊病。";
   if (s.prevMissedFatherHint) return "若要请周怀仁诊治，先须于上午将他接进宫。";
   return "今日仍是八月初八。午前接人，午后诊治；其余事项随你安排。";
  }
  if (has("trial")) {
   const parts = [];
   if (s.seen.leaveAsked && !has("leave")) {
    parts.push("青葙想请上午半日假，午时回来。");
   } else if (s.seen.pardonAsked && !has("pardon")) {
    if (s.prevPardonFailReason === "am_normal_late") {
     parts.push("上回照常例送达，未能赶上午时。可先上朝问明急旨送法，再于上午办理。");
    } else if (s.prevPardonFailReason === "pm_late" && !has("court")) {
     parts.push("上回的赦书送迟了；若再办，可先上朝问明急旨送法，再于上午办理。");
    } else if (s.prevPardonFailReason === "pm_late") {
     parts.push("上回的赦书没赶上午时；若再办，须一早送出。");
    } else if (!has("court")) {
     parts.push("她求的赦免须在午时前办妥。常例送达恐已来不及，可先上朝问明急旨送法。");
    } else {
     parts.push("青葙所求的赦免须在午时前办妥。");
    }
   } else if (has("pardon")) {
    parts.push("先前已经办成过她所求的赦免。若要今日仍放人，仍须午前办理。");
   }
   if (!has("roster") && !has("deep")) {
    parts.push("太医眼下只能缓住病势。可以查太医院旧录，也可再仔细观察延命后的情形。");
   } else if (has("roster") && has("deep")) {
    parts.push("旧录与延命后的病况都已查过，仍须找到当年亲历的医官。");
   } else {
    parts.push("已知道还须向当年亲历先帝发病的医官问一问。");
   }
   return parts.join(" ");
  }
  if (has("archive") && has("ask")) {
   const girlName = s.seen.named ? "青葙" : "她";
   return `医案的内容和${girlName}记下的病况都已具备，午后可以请太医尝试诊治。`;
  }
  const parts = [];
  if (has("anomaly") && !has("ask")) {
   if (has("archive")) {
    parts.push("先帝医案已经看过，仍不清楚昏迷之后的情形；不妨问一问那位宫女。");
   } else {
    parts.push("那一回病发时，御前宫女的反应颇为蹊跷。不妨问一问她。");
   }
  }
  if (!has("consult") && has("ask")) {
   parts.push("她已记住你病发后的情形。若还未问过太医，可将病况一并说给他听。");
  } else if (has("consult") && !has("archive")) {
   parts.push("太医说先帝有过相似病症，内库的医案或有记载。");
  }
  if (parts.length) return parts.join(" ");
  return "今日仍在八月初八，可按已知的线索安排。";
 }

 function place(slotIdx, id) {
  s.err = "";
  if (slotIdx !== 0 && slotIdx !== 1) return false;
  if (!availableSet().has(id)) {
   s.err = "当前无法安排这项日程。";
   return false;
  }
  const a = ACTIONS[id];
  if (a.window === "AM" && slotIdx !== 0) {
   s.err = "这件事只能安排在上午。";
   return false;
  }
  if (a.window === "PM" && slotIdx !== 1) {
   s.err = "这件事只能安排在下午。";
   return false;
  }
  if (s.slots[1 - slotIdx]?.id === id) {
   s.err = "今日已安排此事。";
   return false;
  }
  if (s.slots[slotIdx]) {
   s.err = "此时段已有安排，请先撤回原事项。";
   return false;
  }
  s.slots[slotIdx] = { id, root: slotIdx };
  s.pick = null;
  return true;
 }

 function remove(slotIdx) {
  s.err = "";
  if (slotIdx === 0 || slotIdx === 1) s.slots[slotIdx] = null;
 }

 function reuse() {
  if (!s.lastPlan) return 0;
  s.slots = [null, null];
  s.pick = null;
  s.err = "";
  let count = 0;
  const avail = availableSet();
  for (let i = 0; i < 2; i++) {
   const id = s.lastPlan[i];
   if (id && avail.has(id) && valid(id, i)) {
    s.slots[i] = { id, root: i };
    count++;
   }
  }
  return count;
 }

 // Beat-level visible snapshot stamper (`line.snap`)
 // Supports per-line `historyCount`, `hideRecord`, `header`, `sceneTitle`, `notice`, `time`, `shade`
 function stampScene(lines, curF, curToday, baseHistoryCount, anchors = [], overrides = {}) {
  const out = [];
  let runningHistCount = baseHistoryCount;
  let runningSceneTitle = overrides.sceneTitle || null;
  for (let i = 0; i < lines.length; i++) {
   const l = { ...lines[i] };
   let hideRecord = !!overrides.hideRecord;
   let customHeader = overrides.header || null;

   for (const anc of anchors) {
    const hit = typeof anc.match === "number"
     ? (anc.match === -1 ? i === lines.length - 1 : i === anc.match)
     : anc.match(l, i, lines.length);
    if (hit) {
     const res = anc.apply(curF, curToday, l, i);
     if (res && typeof res.historyCount === "number") runningHistCount = res.historyCount;
     if (res && typeof res.hideRecord === "boolean") hideRecord = res.hideRecord;
     if (res && res.header) customHeader = res.header;
     if (res && res.sceneTitle) runningSceneTitle = res.sceneTitle;
     if (res && res.notice) {
      l.notices = (l.notices || []).concat({ text: res.notice, type: res.noticeType || "info" });
     }
    }
   }
   const hdr = customHeader || baseHeaderFor(curF, curToday);
   l.snap = {
    f: cloneF(curF),
    today: cloneToday(curToday),
    headerDate: hdr.headerDate,
    headerLimit: hdr.headerLimit,
    headerBroken: hdr.headerBroken,
    hideRecord,
    sceneTitle: runningSceneTitle,
    historyCount: runningHistCount
   };
   out.push(l);
  }
  return out;
 }

 function pushScene(list, key, t, title, lines, meta = {}) {
  if (!lines || !lines.length) return;
  const lastSnap = lines[lines.length - 1].snap;
  list.push({
   key,
   t,
   title,
   lines,
   afterMem: new Set(s.mem),
   afterF: lastSnap ? cloneF(lastSnap.f) : cloneF(s.f),
   afterNamed: s.seen.named,
   afterLeaveAsked: s.seen.leaveAsked,
   afterPardonAsked: s.seen.pardonAsked,
   afterDone: s.done,
   afterPrevEnd: s.prevEnd,
   ...meta
  });
 }

 // === Dynamic Story Adaptation Helpers (docs/28 §1.2, §2.1–§2.4, §3.2, §4.3) ===

 // docs/28 §2.1: Delayed court (s.round >= 3) adapts ONLY Zhao Heng's recall, leaving 户部尚书 untouched
 function adaptDelayedCourt(lines) {
  if (s.round < 3) return lines;
  return lines.map(l => {
   if (l.speaker === "户部尚书") return l;
   let text = l.text
    .replace("你昨日在这张椅子上坐了整整一个上午", "你头一回在这张椅子上坐了整整一个上午")
    .replace("今日两位大人还穿着昨日那身朝服", "今日两位大人还穿着头一回那身朝服")
    .replace("你叫户部将昨日争执许久的两笔账都报了上来。", "你叫户部将头一回争执许久的两笔账都报了上来。")
    .replace("昨日你光听他们争谁该出这笔钱", "那一回你光听他们争谁该出这笔钱");
   return text === l.text ? l : { ...l, text };
  });
 }

 // docs/28 §2.2: K02 delayed wording when s.round >= 4
 function adaptDelayedK02(lines, isEntranceA, sawDoctorToday) {
  if (s.round < 4) return lines;
  if (isEntranceA) {
   return lines.map(l => {
    let text = l.text
     .replace("昨日太医走了以后，你还问了朕一件事。", "先前有一回，太医走了以后，你还问了朕一件事。")
     .replace("“昨日？”", "“哪一回？”")
     .replace("八月初八的昨日。你问朕，晚膳要不要给那位太医也备一份。", "也是八月初八。你问朕，晚膳要不要给那位太医也备一份。")
     .replace("那陛下先同奴婢说说，昨日太医临走时，您吩咐他几时回来？", "那陛下先同奴婢说说，那回太医临走时，您吩咐他几时回来？");
    if (sawDoctorToday) {
     text = text.replace(
      "今日还没传他来，你也没问过朕这话。朕想听听，你记不记得朕后来怎么答的。",
      "朕想听听，你记不记得朕那回后来怎么答的。"
     );
    }
    return text === l.text ? l : { ...l, text };
   });
  }
  return lines.map(l => {
   let text = l.text
    .replace("不必了。朕想同你问一问昨日酉时以前的事。", "不必了。朕想同你问一问先前那一回酉时以前的事。")
    .replace("八月初八。昨日朕说过，自己等了小半辈子。你还记得朕那会儿在等什么吗？", "八月初八。那一回朕说过，自己等了小半辈子。你还记得朕那会儿在等什么吗？")
    .replace("陛下记得的不止昨日吧？", "陛下记得的不止那一回吧？");
   return text === l.text ? l : { ...l, text };
  });
 }

 // docs/28 §2.3 & §2.4: K03 exact 4-way matrix + cnNum death count
 function adaptK03(lines, sawDoctor, sawCourt) {
  const deathStr = `${cnNum(s.round - 1)}回`;
  const origSentence = "这几日你也不是没同旁人提过昨日的事，可无论是太医还是朝中那些大臣，一个个都拿看病人的眼神看你。";
  let replacement;
  if (sawDoctor && sawCourt) {
   replacement = "这几日你也不是没同旁人提过那些怪事，可无论是太医还是朝中那些大臣，一个个都拿看病人的眼神看你。";
  } else if (sawDoctor && !sawCourt) {
   replacement = "太医听你问起那些怪话，也只拿看病人的眼神看你。";
  } else if (!sawDoctor && sawCourt) {
   replacement = "朝中那些大臣不知道你这几个八月初八是怎么过的，只当你今日办事格外利落。";
  } else {
   replacement = "这几日你自己都快弄不清楚了，只当是病得糊涂。";
  }
  return lines.map(l => {
   let text = l.text.replaceAll("三回", deathStr).replace(origSentence, replacement);
   return text === l.text ? l : { ...l, text };
  });
 }

 // docs/28 §2.3: K04 delayed recall + priorDoctorAtDusk strictly from prior rounds
 function adaptK04(lines, priorDoctorAtDusk) {
  return lines.map(l => {
   let text = l.text;
   if (s.round >= 4) {
    text = text.replace("再找到一个记得昨日的人", "再找到一个记得这些事的人");
   }
   text = text.replace(
    "尤其是你每回病发之后，太医都说过些什么，你是一句也不晓得。",
    priorDoctorAtDusk
     ? "尤其是有太医在场的时候，病发之后他说过些什么，你是一句也不晓得。"
     : "尤其是你每回昏过去以后究竟发生了什么，你竟是一点儿也不知道。"
   );
   return text === l.text ? l : { ...l, text };
  });
 }

 function adaptDelayedConsult(lines) {
  if (s.round < 3 && !s.dayStartF.mutual) return lines;
  let out = lines.slice();
  const cutIdx = out.findIndex(l => l.text.includes("待太医诊完脉，你劈头便问了一句"));
  if (cutIdx > 0) out = out.slice(cutIdx);
  const deathStr = cnNum(s.round - 1);
  return out.map(l => {
   let text = l.text
    .replace("朕昨夜已经死过一回了吧？", `朕已经死过${deathStr}回了吧？`)
    .replace("没什么异样……哦，对了，午膳的鱼不太新鲜。", "“他有一日午膳吃的鱼不大新鲜，旁的倒想不出有什么异样。”");
   return text === l.text ? l : { ...l, text };
  });
 }

 function adaptDelayedDiet(lines) {
  if (s.round < 3) return lines;
  return lines.map(l => {
   let text = l.text
    .replaceAll("昨日一模一样的鱼", "头一回一模一样的鱼")
    .replaceAll("昨日那道鱼", "头一回那道鱼")
    .replace("你昨日的最后一顿饭没吃好，今日自然不能再亏待自己", "昨日怎么样暂且不论，今日总不能再亏待自己");
   return text === l.text ? l : { ...l, text };
  });
 }

 function adaptDelayedKitchen(lines) {
  if (s.round < 3) return lines;
  return lines.map(l => {
   let text = l.text
    .replace("朕昨晚上死了", "朕死了好几回")
    .replace("朕昨日吃的那道鱼", "朕头一回吃的那道鱼");
   return text === l.text ? l : { ...l, text };
  });
 }

 // docs/28 §1.2: Combined diet + meal verbatim adaptations returning { lines, eatenMatcher }
 function adaptCombinedDietMeal(lines, variant) {
  const base = { time: "午间", place: "chamber", duet: true };
  if (variant === "A") {
   const out = [];
   for (let i = 0; i < lines.length; i++) {
    const l = { ...lines[i], ...base };
    if (l.text === "到了吃饭的时候，你叫青葙也坐下。") {
     out.push({ ...l, text: "你叫青葙也坐下。" });
    } else if (l.text === "你也不叫人添菜了。") {
     // Merge with next line per docs/28 §1.2 A
     out.push({
      ...l,
      text: "你也不叫人添菜了。两个人就着那两样小菜吃了一阵，你也将碗里的面吃完了，总算有几句话说的不是你什么时候死。"
     });
     if (lines[i + 1] && lines[i + 1].text.includes("两个人各自吃了一阵")) i++;
    } else {
     out.push(l);
    }
   }
   return { lines: out, eatenPred: l => l.text.includes("你也将碗里的面吃完了") };
  }
  if (variant === "B") {
   const out = [];
   for (let i = 0; i < lines.length; i++) {
    const l = { ...lines[i], ...base };
    if (l.text.includes("你叫青葙过来看今日的饭菜")) {
     out.push({
      ...l,
      text: "你叫青葙也坐下吃。想起头一回熬到戌时，那一桌好菜竟只能闻闻味道，你便伸手取了筷子，将两样小菜都往自己跟前挪了挪。"
     });
     // Skip lines 1 & 2 (through "将两个盘子都挪到自己跟前。")
     while (i + 1 < lines.length && !lines[i].text.includes("将两个盘子都挪到自己跟前")) i++;
    } else if (l.text.includes("青葙看着桌上那几道菜，忽然问你")) {
     out.push({ ...l, text: "青葙低头瞧了瞧你碗里的面，忽然问你。" });
    } else if (l.text.includes("奴婢小时候不爱吃饭，我爹便拿汤给我泡着吃")) {
     out.push({ ...l, text: "“奴婢小时候不爱吃饭，我爹便拿汤给我泡着吃。陛下若嫌面吃得腻，不如将这两样小菜拌些进去试试？”" });
    } else if (l.text.includes("你本来连饭都不大想吃了")) {
     out.push({
      ...l,
      text: "你本来连面都不大想吃了，听她说得颇有意思，便拣了些小菜拌进去。这一顿倒也吃了个干净。"
     });
     if (lines[i + 1] && lines[i + 1].text.includes("一口一口将饭也吃完了")) i++;
    } else if (l.text.includes("这一道倒是可以叫他们明日也做")) {
     out.push({ ...l, text: "“这个倒是可以叫他们明日也做。”" });
    } else if (l.text.includes("明日奴婢再给您盛一碗便是，又用不着御厨")) {
     out.push({ ...l, text: "“明日奴婢再替您拌就是了，又用不着御厨。”" });
    } else if (l.text.includes("你笑着点了点头，自己又舀了半勺汤")) {
     out.push({ ...l, text: "你笑着点了点头。" });
    } else {
     out.push(l);
    }
   }
   return { lines: out, eatenPred: l => l.text.includes("这一顿倒也吃了个干净") };
  }
  if (variant === "C") {
   const out = lines.map(l => {
    const c = { ...l, ...base };
    if (c.text.includes("你将桌上还剩的那碟点心挪过去")) {
     c.text = "你就着小菜将碗里的面吃完，把余下的那碟小菜朝她挪了挪。她这回倒没说够了，又动了一筷子。";
    }
    return c;
   });
   return { lines: out, eatenPred: l => l.text.includes("你就着小菜将碗里的面吃完") };
  }
  // Repeat generic meal (E17-03)
  const out = [
   { speaker: "", text: "你叫人另添了一副碗筷，等青葙坐下来，才将两样小菜往外挪了挪。", ...base },
   { speaker: "", text: "你就着菜把面吃完，她也吃了些东西。", ...base },
   { speaker: "", text: "等撤了碗筷，又接着去办今日的事。", ...base }
  ];
  return { lines: out, eatenPred: l => l.text.includes("你就着菜把面吃完") };
 }

 function trimRosterAfterTruth(lines) {
  const keepEndIdx = findAnchor(lines, l => l.text.includes("果然再没有相应的姓名"), "E15-02 trim keepEnd");
  const medNoteIdx = findAnchor(lines, l => l.text.includes("那份医案里有好些地方也没能留下完整的记载"), "E15-02 trim medNote");
  const eraseIdx = findAnchor(lines, l => l.text.includes("那些被涂去的记载"), "E15-02 trim erase");
  const out = lines.slice(0, keepEndIdx + 1);
  out.push(lines[medNoteIdx]);
  out.push(lines[eraseIdx]);
  return out;
 }

 function buildMorningScenes() {
  const list = [];
  s.morningLedger = [];
  s.morningStartMem = new Set(s.mem);
  s.morningStartF = cloneF(s.f);
  s.morningStartNamed = s.seen.named;
  s.morningStartLeaveAsked = s.seen.leaveAsked;
  s.morningStartPardonAsked = s.seen.pardonAsked;

  const curF = cloneF(s.f);
  const curToday = {}; // docs/27 §1.3: TODAY is cleared each morning
  const histCount = s.history.length;

  // Priority 1: R3 dawn after R2 first anomaly
  if (s.pending.r2DoctorDusk !== null && s.round === 3) {
   const key = s.pending.r2DoctorDusk ? "K01::第三回清晨" : "E12-04::第三回清晨接总稿02";
   const lines = stampScene(
    normalizeSpeakers(cloneLines(key, { time: "清晨", shade: "" }), curF.named, "dawn_r3"),
    curF, curToday, histCount
   );
   pushScene(list, "dawn_r3", "清晨", "再次醒来", lines);
   s.pending.r2DoctorDusk = null;
  }

  // Priority 2: Post-observation morning report (still 宫女) -> K05 naming Qingxiang (docs/30 §3.4)
  if (s.pending.askNextMorning) {
   s.pending.askNextMorning = false;
   const hadObsDoc = !!s.pending.firstObsHadDoctor;
   s.pending.firstObsHadDoctor = false;
   let reportRaw = cloneSlot("OBS_MORNING_REPORT", { time: "清晨", place: "chamber", shade: "", duet: true });
   if (hadObsDoc) {
    reportRaw = reportRaw.concat(cloneSlot("OBS_MORNING_REPORT_DOC", { time: "清晨", place: "chamber", shade: "", duet: true }));
   }
   const reportLines = stampScene(reportRaw, curF, curToday, histCount);
   pushScene(list, "obs_report", "清晨", "昨夜情形", reportLines, { afterNamed: false });

   s.seen.named = true;
   s.f.named = true;
   const raw = cloneLines("K05", { time: "清晨", shade: "" });
   const nameIdx = findAnchor(raw, l => l.text.includes("奴婢叫青葙"), "K05 NAME_K05");
   const lines = stampScene(raw, curF, curToday, histCount, [
    { match: nameIdx, apply: (f) => { f.named = true; } }
   ]);
   pushScene(list, "K05", "清晨", "问名", lines);
  }

  // Priority 3: K09 half-day leave request after first trial extension
  if (s.pending.trialNextMorning) {
   s.pending.trialNextMorning = false;
   s.seen.leaveAsked = true;
   s.f.leave_requested = true;
   const raw = normalizeSpeakers(cloneLines("K09", { time: "清晨", shade: "" }), curF.named, "K09");
   const lines = stampScene(raw, curF, curToday, histCount, [
    {
     match: -1,
     apply: (f) => {
      f.leave_requested = true;
      return { notice: "可安排：准许青葙告假。", noticeType: "info" };
     }
    }
   ]);
   pushScene(list, "K09", "清晨", "半日假", lines);
  }

  // Priority 4: K10 pardon request after leave succeeded (docs/30 §3.2 court branch)
  if (s.pending.leaveNextMorning) {
   s.pending.leaveNextMorning = false;
   s.seen.pardonAsked = true;
   s.f.pardon_requested = true;
   let raw = normalizeSpeakers(cloneLines("K10", { time: "清晨", shade: "" }), curF.named, "K10");
   const goodIdx = findAnchor(raw, l => l.speaker === "赵衡" && l.text.includes("好。"), "K10 GOOD_REPLY");
   if (!has("court")) {
    const noCourtLines = cloneSlot("K10_NO_COURT", { time: "清晨", place: "chamber", shade: "", duet: true });
    raw = raw.slice(0, goodIdx).concat(noCourtLines, raw.slice(goodIdx + 1));
   } else {
    const hasCourtLines = cloneSlot("K10_HAS_COURT", { time: "清晨", place: "chamber", shade: "", duet: true });
    raw = raw.slice(0, goodIdx + 1).concat(hasCourtLines, raw.slice(goodIdx + 1));
   }
   const lines = stampScene(raw, curF, curToday, histCount, [
    {
     match: -1,
     apply: (f) => {
      f.pardon_requested = true;
      return { notice: "可安排：拟赦令并送达（午时前）。", noticeType: "info" };
     }
    }
   ]);
   pushScene(list, "K10", "清晨", "今日也算一日", lines);
  }

  // Priority 5: Deep observation confirm (E15-05::C) + optional Dawn Reveal (E15-04::C -> K11 -> K12)
  if (s.pending.deepConfirmNextMorning) {
   s.pending.deepConfirmNextMorning = false;
   s.seen.deepConfirmed = true;
   const raw = normalizeSpeakers(cloneLines("E15-05::C", { time: "清晨", shade: "" }), curF.named, "E15-05C");
   const lines = stampScene(raw, curF, curToday, histCount);
   pushScene(list, "E15-05C", "清晨", "昨夜病势", lines);
  }

  if (s.pending.dawnReveal) {
   s.pending.dawnReveal = false;
   const raw = normalizeSpeakers(
    cloneLines("E15-04::C", { time: "清晨", shade: "" }).concat(cloneLines("K11", { time: "清晨", shade: "" })),
    curF.named, "K11"
   );
   s.mem.add("truth");
   s.f.truth = true;
   // docs/28 §4.1: carry dawn reveal ledger entry into current round's ledger
   s.morningLedger.push(["清晨", "青葙说出父亲周怀仁曾亲历先帝病发。"]);
   const lines = stampScene(raw, curF, curToday, histCount, [
    {
     match: -1,
     apply: (f) => {
      f.truth = true;
      return { notice: "青葙的父亲是周怀仁。今日可以赦接周太医，并请他诊治。", noticeType: "info" };
     }
    }
   ]);
   pushScene(list, "K11", "清晨", "她的话", lines);

   s.seen.k12Played = true;
   const k12Lines = stampScene(
    normalizeSpeakers(cloneLines("K12", { time: "清晨", shade: "" }), curF.named, "K12"),
    curF, curToday, histCount
   );
   pushScene(list, "K12", "清晨", "相认后的清晨", k12Lines);
   s.pending.k12NextMorning = false;
   s.pending.prevRescueNoTreat = false;
   return list;
  }

  // Priority 6: K12 first morning after daytime reveal
  if (s.pending.k12NextMorning) {
   s.pending.k12NextMorning = false;
   s.seen.k12Played = true;
   const k12Lines = stampScene(
    normalizeSpeakers(cloneLines("K12", { time: "清晨", shade: "" }), curF.named, "K12"),
    curF, curToday, histCount
   );
   pushScene(list, "K12", "清晨", "相认后的清晨", k12Lines);
   s.pending.prevRescueNoTreat = false;
   return list;
  }

  // Priority 7: Post-reveal subsequent mornings (E16-00::A or E16-00::C)
  if (has("truth") && s.seen.k12Played) {
   if (s.pending.prevRescueNoTreat) {
    s.pending.prevRescueNoTreat = false;
    const lines = stampScene(
     normalizeSpeakers(cloneLines("E16-00::A", { time: "清晨", shade: "" }), curF.named, "E16-00A"),
     curF, curToday, histCount
    );
    pushScene(list, "E16-00A", "清晨", "相认后的晨起", lines);
   } else if (!s.seen.rescueEver) {
    const lines = stampScene(
     normalizeSpeakers(cloneLines("E16-00::C", { time: "清晨", shade: "" }), curF.named, "E16-00C"),
     curF, curToday, histCount
    );
    pushScene(list, "E16-00C", "清晨", "相认后的晨起", lines);
   }
   return list;
  }

  // Priority 8: Ongoing unfulfilled leave or pardon reminders
  if (s.seen.leaveAsked && !has("leave") && list.length === 0) {
   const lines = stampScene(
    normalizeSpeakers(cloneLines("E15-01::E", { time: "清晨", shade: "" }), curF.named, "E15-01E"),
    curF, curToday, histCount
   );
   pushScene(list, "E15-01E", "清晨", "半日假未行", lines);
  } else if (s.seen.pardonAsked && !has("pardon") && list.length === 0) {
   const lines = stampScene(
    normalizeSpeakers(cloneLines("E15-03::A", { time: "清晨", shade: "" }), curF.named, "E15-03A"),
    curF, curToday, histCount
   );
   pushScene(list, "E15-03A", "清晨", "午时之前", lines);
  }

  return list;
 }

 function runDay() {
  const am = s.slots[0]?.id || null;
  const pm = s.slots[1]?.id || null;
  s.lastPlan = [am, pm];
  s.dayStartMem = new Set(s.mem);
  s.dayStartF = cloneF(s.f);
  s.dayStartNamed = s.seen.named;
  s.dayStartLeaveAsked = s.seen.leaveAsked;
  s.dayStartPardonAsked = s.seen.pardonAsked;
  s.dayStartPrevEnd = s.prevEnd;

  const hadAnomalyBefore = has("anomaly");
  const priorDocDinner = s.dayStartMem.has("sawDocDinner"); // For K13 ear-familiar check
  const scenes = [];
  // docs/28 §4.1: carry over dawn ledger entries (e.g., morning K11 reveal)
  const ledger = s.morningLedger.slice();
  s.morningLedger = [];

  const curF = cloneF(s.f);
  const curToday = {};
  const baseHistCount = s.history.length;

  const d = {
   am,
   pm,
   wentCourt: false,
   dietChanged: false,
   dietEaten: false,
   wentOut: false,
   sawDoctor: false,
   askedToday: false,
   trialToday: false,
   deepToday: false,
   leaveToday: false,
   pardon: false,
   pardonAmNormalPending: false,
   pardonFailedToday: false,
   fatherInPalace: false,
   pmConsumedAtNoon: false,
   treatedToday: false,
   truthRevealedToday: false,
   talkedAfterTruth: false
  };

  s.prevPardonLate = false;
  s.prevPardonFailReason = "";
  s.prevRescueNoTreatHint = false;
  s.prevMissedFatherHint = false;

  // Round 2 morning reply (E13-00)
  if (s.round === 2) {
   const r2Key = am === "court" ? "E13-00::court" : am === "consult" ? "E13-00::consult" : "E13-00::other";
   const lines = stampScene(cloneLines(r2Key), curF, curToday, baseHistCount);
   pushScene(scenes, "E13-00", "清晨", "八月初八", lines);
  }

  function runSocialScene(id, slotIdx, opts = {}) {
   const isCombinedMeal = id === "meal" && d.dietChanged && !d.dietEaten;
   const timeLabel = (isCombinedMeal || opts.noonOverride) ? "午间" : TIMES[slotIdx];
   const title = ACTIONS[id].name;
   const st = socialStage(s.mem);
   const place = id === "chess" ? "chess" : "chamber";
   const wasFirstMeal = !s.seen.mealEver;
   const wasFirstChess = !s.seen.chessEver;
   let lines = [];
   let mealVariant = "repeat";
   let needsFirstInvite = false;
   let ledgerText = id === "meal" ? "与青葙一道用饭。" : "与青葙下了一局棋。";

   if (d.truthRevealedToday) {
    if (d.pardon) {
     lines = cloneSlot(id === "meal" ? "REVEAL_MEAL" : "REVEAL_CHESS", { time: timeLabel, place, duet: true });
     s.seen.social.add(`${id}_reveal_today`);
    } else {
     const key = id === "meal" ? "E17-01::D·午时已过，父亲当日未获救" : "E17-02::D·午时以后，父亲未获救";
     lines = cloneLines(key, { time: timeLabel, place, duet: true });
     s.seen.social.add(`${id}_D_missed`);
    }
    d.talkedAfterTruth = true;
   } else if (st === "D") {
    if (d.fatherInPalace) {
     const seenKey = `${id}_D_palace`;
     if (!s.seen.social.has(seenKey)) {
      lines = cloneLines(id === "meal" ? "E17-01::D" : "E17-02::D", { time: timeLabel, place, duet: true });
      if (id === "meal") {
       // docs/30 §3.7: if short father core lunch was already read, skip the duplicated core Q&A
       if (s.seen.fatherCoreLunchRead) {
        const qaStart = findAnchor(lines, l => l.speaker === "周怀仁" && l.text.includes("陛下平日待你可好"), "E17-01D core start");
        const qaEnd = findAnchor(lines, l => l.text.includes("倒是你原本夹的那块肉还在筷子上"), "E17-01D core end", qaStart);
        lines = lines.slice(0, qaStart).concat(lines.slice(qaEnd + 1));
       }
       s.seen.fatherCoreLunchRead = true;
      } else if (wasFirstChess) {
       needsFirstInvite = true;
      }
      s.seen.social.add(seenKey);
      ledgerText = id === "meal" ? "与青葙、周怀仁一道用饭。" : "与青葙下棋，谈及她父亲和从前的家事。";
     } else {
      lines = cloneLines(id === "meal" ? "E17-03::用饭·通用" : "E17-03::下棋·通用", { time: timeLabel, place, duet: true });
     }
    } else if (slotIdx === 0) {
     // docs/30 §3.7: D AM wait always stays in-situation, never falls back to generic happy E17-03
     lines = cloneLines(id === "meal" ? "E17-01::D·周怀仁尚未抵宫" : "E17-02::D·午前，人尚未到宫", { time: timeLabel, place, duet: true });
     s.seen.social.add(`${id}_D_wait`);
    } else {
     // docs/30 §3.7: D PM missed father always stays silent/in-situation, never falls back to generic happy E17-03
     lines = cloneLines(id === "meal" ? "E17-01::D·午时已过，父亲当日未获救" : "E17-02::D·午时以后，父亲未获救", { time: timeLabel, place, duet: true });
     s.seen.social.add(`${id}_D_missed`);
    }
   } else if (st === "C") {
    if (id === "chess" && d.pardonFailedToday) {
     // docs/30 §3.7: C chess after actual pardon failure preserves normal chess_C full version
     lines = cloneLines("E17-02::C·本回赦人实际失败以后", { time: timeLabel, place, duet: true });
     s.seen.social.add("chess_C_pardon_fail");
    } else if (id === "meal" && d.pardon) {
     const seenKey = "meal_C_pardon";
     if (!s.seen.social.has(seenKey)) {
      lines = cloneLines("E17-01::C·当天赦免确已办成且她回宫之后", { time: timeLabel, place, duet: true });
      s.seen.social.add(seenKey);
      ledgerText = "与青葙一道吃了些东西。";
     } else {
      lines = cloneLines("E17-03::用饭·通用", { time: timeLabel, place, duet: true });
     }
    } else {
     const seenKey = `${id}_C`;
     if (!s.seen.social.has(seenKey)) {
      lines = cloneLines(id === "meal" ? "E17-01::C" : "E17-02::C", { time: timeLabel, place, duet: true });
      s.seen.social.add(seenKey);
      mealVariant = "C";
      if ((id === "meal" && wasFirstMeal) || (id === "chess" && wasFirstChess)) {
       needsFirstInvite = true;
      }
     } else {
      lines = cloneLines(id === "meal" ? "E17-03::用饭·通用" : "E17-03::下棋·通用", { time: timeLabel, place, duet: true });
      mealVariant = "repeat";
     }
    }
   } else {
    // Stage B (A is no longer schedulable; docs/30 §3.1 integrates A into B)
    const seenKey = `${id}_B`;
    if (!s.seen.social.has(seenKey)) {
     if (id === "meal") {
      const origB = cloneLines("E17-01::B", { time: timeLabel, place, duet: true });
      if (isCombinedMeal) {
       // docs/30 §3.1: combined diet+meal B uses original E17-01::B base + doc28 replacements
       lines = origB;
      } else {
       const intro = cloneSlot("MEAL_B_INTRO", { time: timeLabel, place, duet: true });
       const joinIdx = findAnchor(origB, l => l.text.includes("你愣了一下，忽然觉得这话颇有道理"), "E17-01::B join");
       lines = intro.concat(origB.slice(joinIdx));
      }
      mealVariant = "B";
     } else {
      // docs/30 §3.1: B first chess uses original E17-02::A verbatim
      lines = cloneLines("E17-02::A", { time: timeLabel, place, duet: true });
     }
     s.seen.social.add(seenKey);
    } else {
     lines = cloneLines(id === "meal" ? "E17-03::用饭·通用" : "E17-03::下棋·通用", { time: timeLabel, place, duet: true });
     mealVariant = "repeat";
    }
   }

   if (id === "meal") s.seen.mealEver = true;
   if (id === "chess") s.seen.chessEver = true;
   if (needsFirstInvite && !isCombinedMeal) {
    const invSlot = id === "meal" ? "FIRST_MEAL_INVITE" : "FIRST_CHESS_INVITE";
    lines = cloneSlot(invSlot, { time: timeLabel, place, duet: true }).concat(lines);
   }

   lines = normalizeSpeakers(lines, curF.named, `${id}_${slotIdx}`);

   // docs/28 §1.2: Combined diet + meal lunch with exact menu adaptations & DIET_EATEN anchor
   const anchors = [];
   if (isCombinedMeal) {
    let dietVerify = cloneLines("E13-02::B", { time: "午间", place: "chamber", duet: true }).slice(0, 2);
    dietVerify = adaptDelayedDiet(dietVerify).map(l => ({
     ...l,
     text: l.text.replace("临用膳前，她依例试了菜。", "临用膳前，青葙依例试了菜。")
    }));
    const adapted = adaptCombinedDietMeal(lines, mealVariant);
    const invPrefix = (needsFirstInvite && mealVariant === "C")
     ? cloneSlot("FIRST_MEAL_COMBINED_INVITE", { time: "午间", place: "chamber", duet: true })
     : [];
    lines = dietVerify.concat(invPrefix, adapted.lines);
    d.dietEaten = true;
    const eatenIdx = findAnchor(lines, adapted.eatenPred, `diet+meal DIET_EATEN (${mealVariant})`, dietVerify.length);
    anchors.push({
     match: eatenIdx,
     apply: (_f, td) => {
      td.diet = "午间已核对并实际食用改后的膳食。";
      return { notice: "已核对并食用改后的膳食。", noticeType: "info" };
     }
    });
    ledger.push(["午间", "核对改后的膳食，与青葙一道用饭。"]);
   } else {
    ledger.push([timeLabel, ledgerText]);
   }

   const stamped = stampScene(lines, curF, curToday, baseHistCount, anchors);
   pushScene(scenes, `${id}_${slotIdx}`, timeLabel, title, stamped);
  }

  function execAction(id, slotIdx) {
   const timeLabel = TIMES[slotIdx];
   if (id === "court") {
    d.wentCourt = true;
    const base = adaptDelayedCourt(cloneLines("E12-01", { time: "上午", place: "study", duet: false }));
    const splitIdx = findAnchor(base, l => l.text.startsWith("散朝后，"), "E12-01 split");
    const xingbu = cloneSlot("COURT_XINGBU", { time: "上午", place: "study", duet: false });
    let insert = xingbu;
    if (s.seen.pardonAsked) {
     insert = xingbu.slice(0, 1).concat(cloneSlot("COURT_REACTION", { time: "上午", place: "study", duet: false }));
    }
    const merged = base.slice(0, splitIdx).concat(insert, base.slice(splitIdx));
    s.mem.add("court");
    s.f.court = true;
    const stamped = stampScene(merged, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (f) => {
       f.court = true;
       return { notice: "已议定赈银，并掌握急旨直递的办法。", noticeType: "info" };
      }
     }
    ]);
    pushScene(scenes, "E12-01", "上午", "照常上朝", stamped);
    if (s.round === 2) {
     const tail = stampScene(
      normalizeSpeakers(cloneLines("E12-01::回到御前", { time: "上午", place: "chamber", duet: true }), curF.named, "E12-01_tail"),
      curF, curToday, baseHistCount
     );
     pushScene(scenes, "E12-01_tail", "上午", "回到御前", tail);
    }
    ledger.push(["上午", "议定河道赈银两千两，问明急旨直递流程。"]);
    return;
   }

   if (id === "diet") {
    d.dietChanged = true;
    let lines = adaptDelayedDiet(cloneLines("E13-02::A", { time: "上午", place: "chamber", duet: true }));
    lines = normalizeSpeakers(lines, curF.named, "E13-02A");
    const ordIdx = findAnchor(lines, l => l.text.includes("才许御膳房照单预备"), "E13-02A DIET_ORDERED");
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: ordIdx,
      apply: (_f, td) => { td.diet = "已命撤去原定鱼菜。"; }
     }
    ]);
    pushScene(scenes, "E13-02A", "上午", "更换今日膳食", stamped);
    ledger.push(["上午", "命人撤去原定鱼菜，改拟食单。"]);
    return;
   }

   if (id === "kitchen") {
    const bKey = d.dietChanged ? "E13-03::B1" : (slotIdx === 0 ? "E13-03::B2" : "E13-03::B3");
    let lines = cloneLines("E13-03::A", { time: timeLabel, place: "study", duet: false })
     .concat(cloneLines(bKey, { time: timeLabel, place: "study", duet: false }))
     .concat(cloneLines("E13-03::C", { time: timeLabel, place: "study", duet: false }));
    lines = adaptDelayedKitchen(lines);
    s.mem.add("kitchen");
    s.f.kitchen = true;
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (f) => {
       f.kitchen = true;
       return { notice: "已核查本回食单和经手记录，第一回的食物已无法查验。", noticeType: "info" };
      }
     }
    ]);
    pushScene(scenes, "E13-03", timeLabel, "查问御膳房", stamped);
    ledger.push([timeLabel, "查问御膳房，核对食单与试菜经手分工，本回记录未见异常；第一回膳食无从复查。"]);
    return;
   }

   if (id === "out") {
    d.wentOut = true;
    let lines = cloneLines("E12-03", { time: "下午", place: "street", duet: true });
    if (s.round >= 3) {
     lines = lines.map(l => {
      const t = l.text
       .replace("今日还会不会有昨日的事", "今日还会不会有头一回的事")
       .replace("昨日疼起来的时候你正在寝殿里", "头一回疼起来的时候你正在寝殿里");
      return t === l.text ? l : { ...l, text: t };
     });
    }
    lines = normalizeSpeakers(lines, curF.named, "E12-03");
    // docs/28 §1.1: OUT_ARRIVED strictly on arriving at 別苑, NOT on carriage/departure
    const arrivedIdx = findAnchor(lines, l => l.text.includes("别苑里人不多，临窗便能望见池子和对岸的柳树"), "E12-03 OUT_ARRIVED");
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: arrivedIdx,
      apply: (_f, td) => { td.out = "已到别苑。"; }
     }
    ]);
    pushScene(scenes, "E12-03", "下午", "出宫暂避", stamped);
    ledger.push(["下午", "往别苑暂避。"]);
    return;
   }

   if (id === "consult") {
    d.sawDoctor = true;
    const aKey = (s.round === 2 && slotIdx === 0) ? "E13-01::A1" : d.wentCourt ? "E13-01::A2" : "E13-01::A3";
    const cKey = pm === "out" ? "E13-01::C2" : "E13-01::C1";
    let lines = cloneLines(aKey, { time: timeLabel, place: "chamber", duet: true })
     .concat(cloneLines("E13-01::B", { time: timeLabel, place: "chamber", duet: true }))
     .concat(cloneLines(cKey, { time: timeLabel, place: "chamber", duet: true }));
    if (pm !== "out") {
     lines = lines.concat(cloneLines("E13-01::D", { time: timeLabel, place: "chamber", duet: true }));
     s.mem.add("sawDocDinner");
     if (s.round === 2) s.r2SawDocDinner = true; // docs/28 §2.2: only R2 sets K02 Entrance A
    }
    lines = normalizeSpeakers(adaptDelayedConsult(lines), curF.named, "E13-01");
    s.mem.add("consult");
    s.f.consult = true;
    // docs/28 §1.1: CONSULT_KNOWN strictly on "先帝的医案如今都封存在内库" (NOT earlier "臣倒是听说")
    const medAnchorIdx = findAnchor(lines, l => l.text.includes("先帝的医案如今都封存在内库"), "E13-01 CONSULT_KNOWN");
    const announceArchive = !s.seen.announcedCards.has("archive");
    if (announceArchive) s.seen.announcedCards.add("archive");
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: medAnchorIdx,
      apply: (f) => { f.consult = true; }
     },
     {
      match: -1,
      apply: (f) => {
       f.consult = true;
       return {
        notice: announceArchive ? "太医提到先帝有相似病症；次晨可翻查先帝医案。" : "太医提到先帝有相似病症，可查先帝医案。",
        noticeType: "info"
       };
      }
     }
    ]);
    pushScene(scenes, "E13-01", timeLabel, "召太医问诊", stamped);
    ledger.push([timeLabel, pm === "out" ? "召太医问诊，得知先帝有相似病症，医案藏于内库。太医随驾至别苑。" : "召太医问诊，得知先帝有相似病症，医案藏于内库。"]);
    return;
   }

   if (id === "ask") {
    d.askedToday = true;
    // docs/28 §2.2: Entrance A strictly from Round 2 doc-dinner; otherwise Entrance B
    const isEntranceA = s.r2SawDocDinner;
    const entryKey = isEntranceA
     ? "K02::入口 A：此前实际共同经历过问诊后的私下谈话"
     : "K02::入口 B：此前实际经历过“等一刻钟”的日暮闲话";
    const sawDoctor = s.dayStartMem.has("consult") || d.sawDoctor;
    const sawCourt = s.dayStartMem.has("court") || d.wentCourt;
    const k02Head = adaptDelayedK02(
     cloneLines(entryKey, { time: timeLabel, place: "chamber", duet: true }),
     isEntranceA,
     d.sawDoctor
    );
    const k02Merge = cloneLines("K02::两入口的合流短句", { time: timeLabel, place: "chamber", duet: true });
    const k02 = k02Head.concat(k02Merge);
    const k03 = adaptK03(cloneLines("K03", { time: timeLabel, place: "chamber", duet: true }), sawDoctor, sawCourt);
    const k04 = adaptK04(cloneLines("K04", { time: timeLabel, place: "chamber", duet: true }), s.priorDoctorAtDusk);
    const lines = k02.concat(k03, k04);

    // docs/28 §1.1: CONFIRM_MUTUAL_A on "记得。" / CONFIRM_MUTUAL_B on "陛下记得的不止..."
    const mutualIdx = isEntranceA
     ? findAnchor(lines, l => l.speaker === "宫女" && l.text.includes("记得。"), "K02 CONFIRM_MUTUAL_A")
     : findAnchor(lines, l => l.speaker === "宫女" && (l.text.includes("陛下记得的不止昨日吧") || l.text.includes("陛下记得的不止那一回吧")), "K02 CONFIRM_MUTUAL_B");
    const observeIdx = findAnchor(lines, l => l.text.includes("她望着你，好一会儿才点了点头"), "K04 ASK_OBSERVE");

    s.f.mutual = true;
    s.f.observeAgreed = true;
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: mutualIdx,
      apply: (f) => { f.mutual = true; }
     },
     {
      match: observeIdx,
      apply: (f) => {
       f.mutual = true;
       f.observeAgreed = true;
       return { notice: "她也记得此前的八月初八，并答应留意你病发后的事。", noticeType: "info" };
      }
     }
    ]);
    pushScene(scenes, "K02", timeLabel, "询问宫女", stamped);
    ledger.push([timeLabel, "与宫女互证此前经历，托她留意病发后的情形。"]);
    return;
   }

   if (id === "archive") {
    const lines = normalizeSpeakers(cloneLines("E14-01", { time: timeLabel, place: "study", duet: true }), curF.named, "E14-01");
    s.mem.add("archive");
    s.f.archive = true;
    const trialReadyNow = curF.observation && !s.seen.announcedCards.has("trial");
    if (trialReadyNow) s.seen.announcedCards.add("trial");
    const noticeMsg = trialReadyNow
     ? "已记下先帝的病况，医案中有改动和缺漏。次晨可尝试诊治。"
     : "已记下先帝的病况，医案中有改动和缺漏。";
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (f) => {
       f.archive = true;
       return { notice: noticeMsg, noticeType: "info" };
      }
     }
    ]);
    pushScene(scenes, "E14-01", timeLabel, "翻查先帝医案", stamped);
    ledger.push([timeLabel, "翻查《景平十九年冬卷》，记住所见病势与医案缺漏。"]);
    return;
   }

   if (id === "trial") {
    d.trialToday = true;
    const lines = normalizeSpeakers(cloneLines("E14-04::A", { time: "下午", place: "chamber", duet: true }), curF.named, "E14-04A");
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (_f, td) => {
       td.med = "太医已经试治，日暮候验。";
       return { notice: "太医已尝试诊治，且待日暮见分晓。", noticeType: "info" };
      }
     }
    ]);
    pushScene(scenes, "E14-04A", "下午", "尝试诊治", stamped);
    ledger.push(["下午", "合参先帝医案与病发观察，请太医尝试诊治。"]);
    return;
   }

   if (id === "leave") {
    d.leaveToday = true;
    const lines = normalizeSpeakers(
     cloneLines("E15-01::A", { time: "上午", place: "chamber", duet: true })
      .concat(cloneLines("E15-01::B", { time: "上午", place: "chamber", duet: true })),
     curF.named, "E15-01"
    );
    const outIdx = findAnchor(lines, l => l.text.includes("便出去了。"), "E15-01B LEAVE_OUT");
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: outIdx,
      apply: (_f, td) => { td.leave = "她上午已出宫。"; }
     }
    ]);
    pushScene(scenes, "E15-01", "上午", "准许青葙告假", stamped);
    ledger.push(["上午", "准青葙告假出宫。"]);
    return;
   }

   if (id === "roster") {
    const alreadyTruth = has("truth");
    let lines = cloneLines("E15-02", { time: timeLabel, place: "study", duet: false });
    if (alreadyTruth) {
     lines = trimRosterAfterTruth(lines);
    }
    s.mem.add("roster");
    s.f.roster = true;
    const noticeMsg = alreadyTruth
     ? "旧录确有一处医官姓名缺漏，已记下。"
     : "旧录缺了一位奉召医官的姓名，仍须向当年亲历者问明。";
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (f) => {
       f.roster = true;
       return { notice: noticeMsg, noticeType: "info" };
      }
     }
    ]);
    pushScene(scenes, "E15-02", timeLabel, "查旧案经手医官", stamped);
    ledger.push([timeLabel, "核对太医院值宿与出入旧录，发现一位另奉召医官未留姓名。"]);

    // Case B convergence: already pardoned + today roster + not yet revealed
    if (has("pardon") && !has("truth")) {
     const revealLines = normalizeSpeakers(
      cloneLines("E15-04::B", { time: timeLabel, place: "chamber", duet: true })
       .concat(cloneLines("K11", { time: timeLabel, place: "chamber", duet: true })),
      curF.named, "K11"
     );
     s.mem.add("truth");
     s.f.truth = true;
     d.truthRevealedToday = true;
     s.pending.k12NextMorning = true;
     const stampedReveal = stampScene(revealLines, curF, curToday, baseHistCount, [
      {
       match: -1,
       apply: (f, td) => {
        f.truth = true;
        if (slotIdx === 1 && !d.pardon) td.father = "周怀仁今日未获救。";
        return { notice: "青葙的父亲是周怀仁。次晨可以赦接周太医，并请他诊治。", noticeType: "info" };
       }
      }
     ]);
     pushScene(scenes, "K11", timeLabel, "她的话", stampedReveal);
     ledger.push([timeLabel, "青葙说出父亲周怀仁曾亲历先帝病发。"]);
    }
    return;
   }

   if (id === "deep") {
    d.deepToday = true;
    const lines = normalizeSpeakers(cloneLines("E15-05::A", { time: "下午", place: "chamber", duet: true }), curF.named, "E15-05A");
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (_f, td) => {
       td.med = "太医已再次试治，留意其后病势。";
       return { notice: "再次试治，留待日暮观察病势。", noticeType: "info" };
      }
     }
    ]);
    pushScene(scenes, "E15-05A", "下午", "深入观察病势", stamped);
    ledger.push(["下午", "请太医再次试治，留待观察。"]);
    return;
   }

   if (id === "pardon") {
    if (slotIdx === 0 && has("court")) {
     d.pardon = true;
     const lines = normalizeSpeakers(
      cloneLines("E15-03::B", { time: "上午", place: "study", duet: true })
       .concat(cloneLines("E15-03::COURT", { time: "上午", place: "study", duet: true }))
       .concat(cloneLines("E15-03::D", { time: "上午", place: "study", duet: true })),
      curF.named, "E15-03"
     );
     const isRepeat = has("pardon");
     s.mem.add("pardon");
     s.f.pardon_ever = true;
     const sentIdx = findAnchor(lines, l => l.text.includes("直接领了旨"), "E15-03 PARDON_SENT");
     const succIdx = findAnchor(lines, l => l.text.includes("刑部已领了旨，人已经放出来了"), "E15-03 PARDON_SUCCESS");
     const stamped = stampScene(lines, curF, curToday, baseHistCount, [
      {
       match: sentIdx,
       apply: (_f, td) => { td.pardon = "赦书已送交刑部。"; }
      },
      {
       match: succIdx,
       apply: (f, td) => {
        f.pardon_ever = true;
        td.pardon = "今日午前实际放人。";
        return {
         notice: isRepeat ? "今日再次实际赦出。" : "赦令已生效，人已放出。",
         noticeType: "info"
        };
       }
      }
     ]);
     pushScene(scenes, "E15-03", "上午", "拟赦令并送达", stamped);
     ledger.push(["上午", "午前将赦令送达刑部，实际放人。"]);
    } else if (slotIdx === 0 && !has("court")) {
     // docs/30 §3.2 Plan A: AM pardon without court delivers via normal route, fails after noon
     d.pardonAmNormalPending = true;
     const lines = normalizeSpeakers(
      cloneLines("E15-03::B", { time: "上午", place: "study", duet: true })
       .concat(cloneLines("E15-03::B_NORMAL", { time: "上午", place: "study", duet: true })),
      curF.named, "E15-03_am_normal"
     );
     const sentIdx = findAnchor(lines, l => l.text.includes("才将旨意照常办了出去"), "E15-03 AM_NORMAL PARDON_SENT");
     const stamped = stampScene(lines, curF, curToday, baseHistCount, [
      {
       match: sentIdx,
       apply: (_f, td) => { td.pardon = "赦书已送交刑部。"; }
      }
     ]);
     pushScene(scenes, "E15-03_am_normal", "上午", "拟赦令并送达", stamped);
    } else {
     d.pardonFailedToday = true;
     s.prevPardonLate = true;
     s.prevPardonFailReason = "pm_late";
     const lines = normalizeSpeakers(
      cloneLines("E15-03::B", { time: "下午", place: "study", duet: true })
       .concat(cloneLines("E15-03::B_NORMAL", { time: "下午", place: "study", duet: true }))
       .concat(cloneLines("E15-03::E", { time: "下午", place: "study", duet: true })),
      curF.named, "E15-03E"
     );
     const knownTruth = has("truth");
     const noticeMsg = knownTruth
      ? "赦书送迟，今日未能救出周怀仁；下回须在上午办妥。"
      : (!has("court")
       ? "赦书送迟，今日未能救人；下回可先上朝问明急旨送法，再于上午办理。"
       : "赦书送迟，今日未能救人；下回须在上午办妥。");
     const sentIdx = findAnchor(lines, l => l.text.includes("才将旨意照常办了出去"), "E15-03E PARDON_SENT");
     const lateIdx = findAnchor(lines, l => l.text.includes("赦书去得迟了，人没能救下来"), "E15-03E PARDON_LATE");
     // docs/28 §4.4: Neutral title "拟赦令并送达" initially, switching to "赦书送迟" ONLY at PARDON_LATE
     const stamped = stampScene(lines, curF, curToday, baseHistCount, [
      {
       match: sentIdx,
       apply: (_f, td) => { td.pardon = "赦书已送交刑部。"; }
      },
      {
       match: lateIdx,
       apply: (f, td) => {
        if (f.truth) {
         delete td.pardon;
         td.father = "赦书送迟，周怀仁今日未获救。";
        } else {
         td.pardon = "赦书送迟，今日未能救出人。";
        }
        return { notice: noticeMsg, noticeType: "warn", sceneTitle: "赦书送迟" };
       }
      }
     ]);
     pushScene(scenes, "E15-03E", "下午", "拟赦令并送达", stamped);
     ledger.push(["下午", "下午赦书送达，已过午时刑期，未能救人。"]);
    }
    return;
   }

   if (id === "rescue") {
    d.fatherInPalace = true;
    const isRepeat = s.seen.k13Played;
    const headKey = has("court") ? "E16-01::COURT" : "E16-01::A";
    let lines = cloneLines(headKey, { time: "上午", place: "study", duet: true })
     .concat(cloneLines("E16-01::WAIT", { time: "上午", place: "chamber", duet: true }));
    const arrivedStart = lines.length;
    if (!isRepeat) {
     let k13 = cloneLines("K13", { time: "上午", place: "chamber", duet: true });
     if (!priorDocDinner) {
      k13 = k13.filter(l => !l.text.includes("这句倒是有些耳熟"));
     }
     lines = lines.concat(cloneLines("E16-01::C", { time: "上午", place: "chamber", duet: true }), k13);
     s.seen.k13Played = true;
    } else {
     lines = lines.concat(cloneLines("E16-01::D", { time: "上午", place: "chamber", duet: true }));
    }
    lines = normalizeSpeakers(lines, curF.named, "E16-01");
    s.seen.rescueEver = true;
    s.f.rescue_ever = true;
    // docs/28 §1.1: RESCUE_ARRIVED & RESCUE_AGREED semantic anchors
    const arrivedIdx = isRepeat
     ? findAnchor(lines, l => l.text.includes("周怀仁进来时，你依旧叫人赐了座"), "E16-01D RESCUE_ARRIVED", arrivedStart)
     : findAnchor(lines, l => l.text.includes("已经进宫了"), "E16-01C RESCUE_ARRIVED", arrivedStart);
    const agreedIdx = isRepeat
     ? findAnchor(lines, l => l.text.includes("草民尽力便是"), "E16-01D RESCUE_AGREED", arrivedIdx)
     : findAnchor(lines, l => l.text.includes("草民愿尽力一试"), "K13 RESCUE_AGREED", arrivedIdx);
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: arrivedIdx,
      apply: (_f, td) => { td.father = "周怀仁今日已获救并抵宫。"; }
     },
     {
      match: agreedIdx,
      apply: (f, td) => {
       f.rescue_ever = true;
       td.father = "周怀仁今日已获救并抵宫。已答应诊病。";
       return { notice: "周怀仁今日已获救抵宫，答应尽力诊治。", noticeType: "info" };
      }
     }
    ]);
    pushScene(scenes, "E16-01", "上午", "赦接周太医", stamped);
    ledger.push(["上午", "午前赦出周怀仁并接入宫中，他答应诊病。"]);
    return;
   }

   if (id === "treat") {
    if (!d.fatherInPalace) {
     s.prevMissedFatherHint = true;
     const lines = normalizeSpeakers(cloneLines("E16-05::A", { time: "下午", place: "chamber", duet: true }), curF.named, "E16-05A");
     const stamped = stampScene(lines, curF, curToday, baseHistCount, [
      {
       match: -1,
       apply: (_f, td) => {
        td.father = "周怀仁今日未获救。";
        td.med = "今日未接周怀仁入宫，午后未能诊治。";
        return { notice: "今日未接周怀仁入宫，无法请他诊治。", noticeType: "warn" };
       }
      }
     ]);
     pushScene(scenes, "E16-05A", "下午", "未接周太医", stamped);
     ledger.push(["下午", "未接周怀仁入宫，午后未能诊治。"]);
     return;
    }

    d.treatedToday = true;
    const k14 = normalizeSpeakers(cloneLines("K14", { time: "下午", place: "chamber", duet: true }), curF.named, "K14");
    let k15Head = cloneLines("K15::A", { time: "下午", place: "chamber", duet: true });
    if (has("deep")) {
     k15Head = k15Head.concat(cloneLines("K15::B", { time: "下午", place: "chamber", duet: true }));
    }
    const k15Merge = cloneLines("K15::两条有效路线合流", { time: "下午", place: "chamber", duet: true });
    const k15 = normalizeSpeakers(k15Head.concat(k15Merge), curF.named, "K15");

    const k14EndIdx = k14.length - 1;
    const treatLines = k14.concat(k15);

    // docs/28 §3.1: K15 exact time/shade/TODAY progression
    const k15MergeStartIdx = findAnchor(treatLines, l => l.text.includes("你叫人在殿外候着，今日但凡周怀仁需要些什么"), "K15 merge start");
    const duskStartIdx = findAnchor(treatLines, l => l.text.includes("眼看天色暗下来"), "K15 dusk start", k15MergeStartIdx);
    const painStartIdx = findAnchor(treatLines, l => l.text.includes("胸腹间那股熟悉的疼痛还是来了"), "K15 pain start", duskStartIdx);
    const respondIdx = findAnchor(treatLines, l => l.speaker === "赵衡" && l.text.includes("听得见"), "K15 respond", painStartIdx);
    const easeIdx = findAnchor(treatLines, l => l.text.includes("腹中那阵尖锐的疼痛终于渐渐缓了下去"), "K15 ease", respondIdx);

    for (let i = duskStartIdx; i < painStartIdx; i++) {
     treatLines[i].time = "日暮";
     treatLines[i].shade = "dusk";
    }
    for (let i = painStartIdx; i < easeIdx; i++) {
     treatLines[i].time = "酉时";
     treatLines[i].shade = "night";
    }
    for (let i = easeIdx; i < treatLines.length; i++) {
     treatLines[i].time = "入夜";
     treatLines[i].shade = "lamplight";
    }

    s.f.old_case_known = true;
    const stampedTreat = stampScene(treatLines, curF, curToday, baseHistCount, [
     {
      match: k14EndIdx,
      apply: (f) => { f.old_case_known = true; }
     },
     {
      match: k15MergeStartIdx,
      apply: (_f, td) => {
       td.med = "周怀仁已着手诊治，尚待夜间结果。";
       return { notice: "周怀仁已诊查病况，尚待日暮验证。", noticeType: "info" };
      }
     },
     {
      match: respondIdx,
      apply: (_f, td) => { td.med = "本次病发后仍能回应周怀仁。"; }
     },
     {
      match: easeIdx,
      apply: (_f, td) => { td.med = "病势有所缓解，尚未确认能否熬过这一夜。"; }
     }
    ]);
    pushScene(scenes, "K15", "下午", "诊治", stampedTreat);

    // docs/28 §3.2: K16 split 戌时 / 亥时 and progressive header/TODAY
    const k16Orig = normalizeSpeakers(cloneLines("K16", { place: "chamber", duet: true }), curF.named, "K16");
    const k16Raw = [];
    for (const l of k16Orig) {
     if (l.text.includes("你从酉时等到戌时，又从戌时等到亥时")) {
      k16Raw.push({ ...l, text: "你从酉时等到戌时。", time: "戌时", shade: "lamplight" });
      k16Raw.push({ ...l, text: "又从戌时等到亥时，身上虽仍有些不大舒服，倒再也没有疼得昏过去。", time: "亥时", shade: "lamplight" });
     } else {
      k16Raw.push({ ...l });
     }
    }
    const xuIdx = findAnchor(k16Raw, l => l.text === "你从酉时等到戌时。", "K16 xu");
    const haiIdx = findAnchor(k16Raw, l => l.text.startsWith("又从戌时等到亥时"), "K16 hai");
    const ziIdx = findAnchor(k16Raw, l => l.text.includes("子时报更"), "K16 zi");
    for (let i = 0; i < xuIdx; i++) { k16Raw[i].time = "入夜"; k16Raw[i].shade = "lamplight"; }
    for (let i = haiIdx; i < ziIdx; i++) { k16Raw[i].time = "亥时"; k16Raw[i].shade = "lamplight"; }
    for (let i = ziIdx; i < k16Raw.length; i++) { k16Raw[i].time = "子时"; k16Raw[i].shade = "lamplight"; }

    const stampedK16 = stampScene(k16Raw, curF, curToday, baseHistCount, [
     {
      match: xuIdx,
      apply: (_f, td) => { td.xuNow = true; }
     },
     {
      match: haiIdx,
      apply: (_f, td) => { td.haiNow = true; }
     },
     {
      match: ziIdx,
      apply: (_f, td) => {
       td.midnight = true;
       td.night = "已听到子时报时。";
       td.med = "病势已缓解。";
      }
     }
    ]);
    pushScene(scenes, "K16", "入夜", "这一次睡吧", stampedK16);

    // docs/28 §3.3: K17 preserves compiled place/time; flips date, won, TODAY.med & TODAY.night at "八月初九。"
    s.done = true;
    s.mem.add("won");
    s.f.won = true;
    s.f.girl_released = true;
    s.f.review_started = true;
    s.f.father_departed = true;
    s.prevEnd = "初九";

    const k17Raw = normalizeSpeakers(cloneLines("K17"), curF.named, "K17");
    const wonIdx = findAnchor(k17Raw, l => l.speaker === "青葙" && l.text.includes("八月初九"), "K17 WON");
    const releaseIdx = findAnchor(k17Raw, l => l.text.includes("除去她在宫中的奴籍"), "K17 RELEASE_GIRL");
    const reviewIdx = findAnchor(k17Raw, l => l.text.includes("命刑部重新查一查当年周怀仁那桩案子"), "K17 REVIEW_START");
    const departIdx = findAnchor(k17Raw, l => l.text.includes("车帘落下"), "K17 DEPART");

    const stampedK17 = stampScene(k17Raw, curF, curToday, baseHistCount, [
     {
      match: wonIdx,
      apply: (f, td) => {
       f.won = true;
       td.med = "周怀仁诊治后，已熬过死期。";
       td.night = "已进入八月初九。";
      }
     },
     {
      match: releaseIdx,
      apply: (f) => { f.girl_released = true; }
     },
     {
      match: reviewIdx,
      apply: (f) => { f.review_started = true; }
     },
     {
      match: departIdx,
      apply: (f) => {
       f.father_departed = true;
       return { historyCount: baseHistCount + 1 };
      }
     }
    ]);
    pushScene(scenes, "K17", "清晨", "清晨", stampedK17, { afterDone: true });

    // Blackout title-card transition between K17 (八月初九) and silent locked Round 1 flashback schedule
    const fbIntroLine = {
     speaker: "",
     text: "八月初八 · 第一回",
     place: "chamber",
     time: "",
     shade: "blackout",
     cue: "fall",
     focus: "none",
     duet: false
    };
    const stampedFbIntro = stampScene([fbIntroLine], curF, curToday, baseHistCount + 1, [], {
     hideRecord: true,
     header: { headerDate: "八月初八", headerLimit: "第一回 · 回溯", headerBroken: false }
    });
    pushScene(scenes, "flashback_intro", "", "", stampedFbIntro, { afterDone: true, isFlashback: true });

    // docs/30 §3.9: Fixed read-only flashback schedule page between K17 and K18
    const fbPlanLine = {
     speaker: "",
     text: "",
     isFlashbackPlan: true,
     place: "chamber",
     time: "第一回",
     shade: "blackout",
     focus: "none",
     duet: false
    };
    const stampedFbPlan = stampScene([fbPlanLine], curF, curToday, baseHistCount + 1, [], {
     hideRecord: true,
     header: { headerDate: "八月初八", headerLimit: "第一回 · 回溯", headerBroken: false }
    });
    pushScene(scenes, "flashback_plan", "第一回", "第一回 · 回溯", stampedFbPlan, { afterDone: true, isFlashbackPlan: true });

    // K18: Qingxiang POV flashback; hide notebook; header switches 第一回 · 回溯 -> 第二回 · 回溯
    const k18Raw = cloneLines("K18");
    const stampedK18 = stampScene(k18Raw, curF, curToday, baseHistCount + 1, [
     {
      match: (l) => l.flashbackRound === 2,
      apply: () => ({
       header: { headerDate: "八月初八", headerLimit: "第二回 · 回溯", headerBroken: false },
       sceneTitle: "清晨"
      })
     }
    ], {
     hideRecord: true,
     header: { headerDate: "八月初八", headerLimit: "第一回 · 回溯", headerBroken: false }
    });
    pushScene(scenes, "K18", "第一回", "第一回", stampedK18, { afterDone: true, isFlashback: true });

    ledger.push(["下午", has("deep") ? "周怀仁合参旧案、亲历所见及现今病况施治。青葙补述延命后的详细病程。" : "周怀仁合参旧案、亲历所见及现今病况施治。"]);
    ledger.push(["入夜", "病势逐渐缓解，熬过子时。"]);
    ledger.push(["清晨", "醒在八月初九。除去青葙奴籍，命刑部重查旧案，父女二人一道离宫。"]);
    return;
   }

   if (id === "meal" || id === "chess") {
    runSocialScene(id, slotIdx);
    return;
   }
  }

  // === MORNING (Slot 0) ===
  if (am) {
   execAction(am, 0);
  } else if (s.round === 2 && !pm) {
   const lines = stampScene(
    cloneLines("E13-04::第二回全留白", { time: "上午", place: "chamber", duet: true }),
    curF, curToday, baseHistCount
   );
   pushScene(scenes, "E13-04", "上午", "静候", lines);
   ledger.push(["白日", "今日未另作安排。"]);
  }

  // === NOON TRANSITIONS ===
  if (d.dietChanged && pm !== "meal") {
   d.dietEaten = true;
   let lines = adaptDelayedDiet(cloneLines("E13-02::B", { time: "午间", place: "chamber", duet: true }));
   if (s.round === 2) {
    // docs/30 §3.5: R2 diet lunch appends noon time foreshadowing without extra notebook/toast/FOOD changes
    lines = lines.concat(cloneSlot("R2_NOON_FORESHADOW", { time: "午间", place: "chamber", duet: true }));
   }
   lines = normalizeSpeakers(lines, curF.named, "E13-02B");
   const eatenIdx = findAnchor(lines, l => l.text.includes("索性将一整碗面都吃完了"), "E13-02B DIET_EATEN");
   const stamped = stampScene(lines, curF, curToday, baseHistCount, [
    {
     match: eatenIdx,
     apply: (_f, td) => {
      td.diet = "午间已核对并实际食用改后的膳食。";
      return { notice: "已核对并食用改后的膳食。", noticeType: "info" };
     }
    }
   ]);
   pushScene(scenes, "E13-02B", "午间", "实际用膳", stamped);
   ledger.push(["午间", "核对并食用改后的膳食。"]);
  } else if (s.round === 2 && !d.dietChanged) {
   // docs/30 §3.5: R2 non-diet plans always see normal tasting + noon time foreshadowing once
   const r2LunchRaw = cloneSlot("R2_LUNCH_TASTE", { time: "午间", place: "chamber", duet: true })
    .concat(cloneSlot("R2_NOON_FORESHADOW", { time: "午间", place: "chamber", duet: true }));
   const stampedR2Lunch = stampScene(r2LunchRaw, curF, curToday, baseHistCount);
   pushScene(scenes, "R2_lunch", "午间", "午膳", stampedR2Lunch);
  }

  // docs/30 §3.2: AM normal pardon late report plays after noon, before PM action
  if (d.pardonAmNormalPending) {
   d.pardonFailedToday = true;
   s.prevPardonLate = true;
   s.prevPardonFailReason = "am_normal_late";
   const lines = normalizeSpeakers(
    cloneLines("E15-03::AM_NORMAL_LATE", { time: "午后", place: "chamber", duet: true }),
    curF.named, "E15-03_am_late"
   );
   const lateIdx = findAnchor(lines, l => l.text.includes("刑部接了旨，可是已经晚了"), "E15-03 AM_NORMAL_LATE");
   const stamped = stampScene(lines, curF, curToday, baseHistCount, [
    {
     match: lateIdx,
     apply: (_f, td) => {
      td.pardon = "赦书未能赶上午时，今日未能救出人。";
      return {
       notice: "常例送达未赶上午时；可先问明急旨送法，再于上午办理。",
       noticeType: "warn",
       sceneTitle: "赦书送迟"
      };
     }
    }
   ]);
   pushScene(scenes, "E15-03_am_late", "午后", "拟赦令并送达", stamped);
   ledger.push(["上午", "上午拟赦书照常例送交刑部；午后回报未能赶上午时，未能救人。"]);
  }

  // docs/30 §3.7: Endgame mandatory father-daughter core lunch (or direct noon meal if PM is meal)
  if (d.fatherInPalace) {
   if (pm === "meal") {
    runSocialScene("meal", 1, { noonOverride: true });
    d.pmConsumedAtNoon = true;
   } else if (!s.seen.fatherCoreLunchRead) {
    s.seen.fatherCoreLunchRead = true;
    const coreRaw = normalizeSpeakers(
     cloneSlot("FATHER_CORE_LUNCH", { time: "午间", place: "chamber", duet: true }),
     curF.named, "father_core_lunch"
    );
    const stampedCore = stampScene(coreRaw, curF, curToday, baseHistCount);
    pushScene(scenes, "father_core_lunch", "午间", "午膳", stampedCore);
    ledger.push(["午间", "与青葙、周怀仁一同用午膳。"]);
   }
  }

  if (d.leaveToday) {
   s.mem.add("leave");
   s.f.leave_completed = true;
   s.pending.leaveNextMorning = true;
   const lines = normalizeSpeakers(cloneLines("K09::实际准假成行后的归来", { time: "午时", place: "chamber", duet: true }), curF.named, "K09_return");
   const stamped = stampScene(lines, curF, curToday, baseHistCount, [
    {
     match: -1,
     apply: (f, td) => {
      f.leave_completed = true;
      td.leave = "她已于午时归来。";
      return { notice: "她已如约归来。", noticeType: "info" };
     }
    }
   ]);
   pushScene(scenes, "K09_return", "午时", "如约归来", stamped);
   ledger.push(["午时", "青葙如约归来，说还有一件事想求。"]);
  }

  if (d.pardon) {
   const isFirstPardon = !s.seen.pardonEverSucceeded;
   s.seen.pardonEverSucceeded = true;
   s.f.pardon_returned_ever = true;
   const retKey = isFirstPardon ? "K10::实际赦免生效之后" : "E15-03::D_REPEAT";
   const lines = normalizeSpeakers(cloneLines(retKey, { time: "午后", place: "chamber", duet: true }), curF.named, "pardon_return");
   const stamped = stampScene(lines, curF, curToday, baseHistCount, [
    {
     match: -1,
     apply: (f, td) => {
      f.pardon_returned_ever = true;
      td.pardon = "今日午前实际放人。她已于午后归来。";
     }
    }
   ]);
   pushScene(scenes, "pardon_return", "午后", "午后归来", stamped);
   ledger.push(["午后", isFirstPardon ? "青葙午后归来，带回两包糖炒栗子。" : "青葙午后归来。"]);

   if (hasMedicalClue(s.mem) && !has("truth")) {
    const entryKey = has("roster") ? "E15-04::A" : "E15-04::A_DEEP";
    const revealLines = normalizeSpeakers(
     cloneLines(entryKey, { time: "午后", place: "chamber", duet: true })
      .concat(cloneLines("K11", { time: "午后", place: "chamber", duet: true })),
     curF.named, "K11"
    );
    s.mem.add("truth");
    s.f.truth = true;
    d.truthRevealedToday = true;
    s.pending.k12NextMorning = true;
    const stampedReveal = stampScene(revealLines, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (f, td) => {
       f.truth = true;
       delete td.pardon;
       // docs/28 §1.5: preserve actual afternoon return in TODAY
       td.father = "周怀仁今日已获赦，尚在宫外。她已于午后归来。";
       return { notice: "青葙的父亲是周怀仁。次晨可以赦接周太医，并请他诊治。", noticeType: "info" };
      }
     }
    ]);
    pushScene(scenes, "K11", "午后", "她的话", stampedReveal);
    ledger.push(["午后", "青葙说出父亲周怀仁曾亲历先帝病发。"]);
   }
  }

  // Noon passed after AM reveal (without pardon) or pre-existing truth (without rescue)
  if (has("truth") && !d.fatherInPalace && !d.pardon && am !== "rescue") {
   if (!d.truthRevealedToday && pm !== "treat") {
    s.prevMissedFatherHint = true;
    const lines = normalizeSpeakers(cloneLines("E16-01::F", { time: "午时", place: "chamber", duet: true }), curF.named, "E16-01F");
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (_f, td) => {
       td.father = "周怀仁今日未获救。";
       return { notice: "午时已过，今日未接周怀仁。", noticeType: "warn" };
      }
     }
    ]);
    pushScene(scenes, "E16-01F", "午时", "午时已过", stamped);
   } else if (d.truthRevealedToday && !d.pardon) {
    curToday.father = "周怀仁今日未获救。";
   }
  }

  // === AFTERNOON (Slot 1) ===
  if (pm && !d.pmConsumedAtNoon) {
   execAction(pm, 1);
  }

  if (!am && !pm && s.round > 2) {
   ledger.push(["白日", "今日未另作安排。"]);
  }

  // === DUSK & END OF DAY ===
  let endTimeLabel = "酉时驾崩";
  if (!d.treatedToday) {
   const duskPlace = d.wentOut ? "street" : "chamber";
   const firstDiet = d.dietEaten && !has("diet");
   const firstOut = d.wentOut && !has("out");
   if (d.dietEaten) { s.mem.add("diet"); s.f.diet_test = true; }
   if (d.wentOut) { s.mem.add("out"); s.f.out_test = true; }

   // docs/30 §3.6 & docs/31 PRG-02: one-time dusk echo after historical pardon success when identity unknown & no pardon scheduled
   if (has("pardon") && !has("truth") && !d.truthRevealedToday && am !== "pardon" && pm !== "pardon" && !s.seen.pardonEchoPlayed) {
    s.seen.pardonEchoPlayed = true;
    const echoLines = stampScene(
     normalizeSpeakers(cloneSlot("PARDON_ECHO", { time: "日暮", place: duskPlace, shade: "dusk", duet: true }), curF.named, "pardon_echo"),
     curF, curToday, baseHistCount
    );
    pushScene(scenes, "pardon_echo", "日暮", "日暮", echoLines);
   }

   // docs/28 §1.3: Unified dusk verification suffix for diet / out across ALL death branches
   const duskExtraNotice = () => {
    if (firstDiet && firstOut) return "虽已换膳，仍于别苑发病。";
    if (firstDiet) return "换过膳食，仍然病发。";
    if (firstOut) return "换了地方，仍在酉时病发。";
    return "";
   };
   const joinNotice = (base, extra) => (extra ? (base ? `${base} ${extra}` : extra) : base);

   if (d.trialToday) {
    endTimeLabel = "戌时驾崩";
    const e1405 = stampScene(
     normalizeSpeakers(cloneLines("E14-05::A", { time: "日暮", place: "chamber", shade: "dusk", duet: true }), curF.named, "E14-05A"),
     curF, curToday, baseHistCount
    );
    pushScene(scenes, "E14-05A", "日暮", "日暮候验", e1405);

    s.mem.add("trial");
    s.mem.add("extended");
    s.f.trial = true;
    s.f.trial_directions = true;
    s.prevEnd = "戌";
    s.pending.trialNextMorning = true;

    const k07Raw = normalizeSpeakers(cloneLines("K07", { time: "日暮", place: "chamber", duet: true }), curF.named, "K07");
    const xuIdx = findAnchor(k07Raw, l => l.text.includes("戌时——"), "K07 TRIAL_XU");
    for (let i = xuIdx; i < k07Raw.length; i++) {
     k07Raw[i].time = "戌时";
     k07Raw[i].shade = "lamplight";
    }
    const stampedK07 = stampScene(k07Raw, curF, curToday, baseHistCount, [
     {
      match: xuIdx,
      apply: (f, td) => {
       f.trial = true;
       td.xuNow = true;
      }
     }
    ]);
    pushScene(scenes, "K07", "戌时", "第一次延命", stampedK07);

    // docs/28 §1.1: TRIAL_DIRECTIONS at "你叫青葙将这几句话也记下来。" (no toast); death line emits merged toast
    const k08Raw = normalizeSpeakers(cloneLines("K08", { time: "戌时", place: "chamber", shade: "lamplight", duet: true }), curF.named, "K08");
    const dirIdx = findAnchor(k08Raw, l => l.text.includes("你叫青葙将这几句话也记下来"), "K08 TRIAL_DIRECTIONS");
    const announceNext = !s.seen.announcedCards.has("roster_deep");
    if (announceNext) s.seen.announcedCards.add("roster_deep");
    const announceSocial = !s.seen.announcedCards.has("social");
    if (announceSocial) s.seen.announcedCards.add("social");
    s.priorDoctorAtDusk = true;
    let baseK08Notice = announceNext
     ? "曾熬过酉时；次晨可查旧案经手医官，或深入观察病势。"
     : "曾熬过酉时，活至戌时。可再查旧录，或观察延命后的病势。";
    if (announceSocial) baseK08Notice += "次晨可与青葙一道用饭、下棋。";
    const k08Notice = joinNotice(baseK08Notice, duskExtraNotice());
    const stampedK08 = stampScene(k08Raw, curF, curToday, baseHistCount, [
     {
      match: dirIdx,
      apply: (f) => { f.trial_directions = true; }
     },
     {
      match: -1,
      apply: (f, td) => {
       f.trial_directions = true;
       if (d.dietEaten) f.diet_test = true;
       td.night = "熬过酉时，最终于戌时驾崩。";
       return { notice: k08Notice, noticeType: "info" };
      }
     }
    ]);
    pushScene(scenes, "K08", "戌时", "今日的事到了明日", stampedK08);
    ledger.push(["戌时", "首次熬过酉时；太医提出查旧录及进一步记录病势的方向；戌时驾崩。"]);
   } else if (d.deepToday) {
    endTimeLabel = "戌时驾崩";
    const firstDeep = !has("deep");
    const alreadyTruth = has("truth");
    s.mem.add("deep");
    s.f.deep = true;
    s.prevEnd = "戌";
    if (firstDeep) s.pending.deepConfirmNextMorning = true;
    if (has("pardon") && !has("truth")) {
     s.pending.dawnReveal = true;
    }
    let deepRaw = normalizeSpeakers(cloneLines("E15-05::B", { time: "戌时", place: "chamber", shade: "lamplight", duet: true }), curF.named, "E15-05B");
    // docs/28 §4.3: Light callback when truth already revealed before PM deep
    if (alreadyTruth) {
     const docEndIdx = findAnchor(deepRaw, l => l.text.includes("须得请个当时亲眼见过先帝病发的医官来"), "E15-05B callback anchor");
     deepRaw = deepRaw.slice(0, docEndIdx + 1).concat(
      [{ speaker: "", text: "你想起了青葙说过的话，叫她将太医方才不明白的几处也记下来。", time: "戌时", place: "chamber", shade: "lamplight", duet: true }],
      deepRaw.slice(docEndIdx + 1)
     );
    }
    curToday.xuNow = true;
    const baseDeepNotice = alreadyTruth
     ? "已记下完整病程，往后可说给周怀仁听。"
     : "已记下好转后再次发作的病程，须向当年亲历医官问明。";
    const deepNotice = joinNotice(baseDeepNotice, duskExtraNotice());
    const stampedDeep = stampScene(deepRaw, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (f, td) => {
       f.deep = true;
       if (d.dietEaten) f.diet_test = true;
       td.night = "熬过酉时，最终于戌时驾崩。";
       return { notice: deepNotice, noticeType: "info" };
      }
     }
    ]);
    pushScene(scenes, "E15-05B", "戌时", "深入记录病势", stampedDeep);
    ledger.push(["戌时", "酉后曾有好转，又再度发作；取得详细病程，戌时驾崩。"]);
   } else if (d.askedToday) {
    s.mem.add("ask");
    s.f.observation = true;
    s.pending.askNextMorning = true;
    s.pending.firstObsHadDoctor = !!d.sawDoctor;
    if (d.sawDoctor) s.priorDoctorAtDusk = true;
    s.prevEnd = "酉";
    const obsKey = d.sawDoctor ? "E14-00::有太医" : "E14-00::无太医";
    let lines = cloneLines("E14-00::共同记忆确认后的当夜", { time: "日暮", place: duskPlace, shade: "dusk", duet: true })
     .concat(cloneLines(obsKey, { time: "酉时", place: duskPlace, shade: "night", duet: true }));
    if (d.wentOut) {
     lines = lines.map(l => ({ ...l, text: l.text.replaceAll("寝殿", "别苑").replaceAll("御案", "案桌") }));
    }
    if (!lines.some(l => l.text.includes("驾崩"))) {
     lines = lines.concat(cloneLines("G::通用日暮", { place: duskPlace }).slice(-1));
    }
    const trialReadyNow = curF.archive && !s.seen.announcedCards.has("trial");
    if (trialReadyNow) s.seen.announcedCards.add("trial");
    let obsNotice = "她已记住你病发后的情形。";
    if (trialReadyNow) obsNotice += "次晨可尝试诊治。";
    obsNotice = joinNotice(obsNotice, duskExtraNotice());
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (f, td) => {
       f.observation = true;
       if (d.dietEaten) f.diet_test = true;
       if (d.wentOut) f.out_test = true;
       td.youDeath = true;
       td.night = "于酉时病发。";
       return { notice: obsNotice, noticeType: "info" };
      }
     }
    ]);
    pushScene(scenes, "E14-00", "日暮", "兑现观察约定", stamped);
    ledger.push(["酉时", "她如约观察病发经过。酉时驾崩。"]);
   } else if (!hadAnomalyBefore) {
    s.mem.add("anomaly");
    s.f.anomaly = true;
    s.prevEnd = "酉";
    s.pending.r2DoctorDusk = d.sawDoctor;
    let lines;
    let sceneKey;
    let sceneTitle;
    if (!d.wentOut && d.sawDoctor) {
     s.priorDoctorAtDusk = true;
     lines = cloneLines("K01::申末至酉时", { place: "chamber", duet: true });
     if (!d.dietEaten) {
      lines = lines.filter(l => !/(吃坏了肚子|今日膳食换了|朕今日又没吃那条鱼)/.test(l.text));
     }
     sceneKey = "K01";
     sceneTitle = "日暮候诊"; // docs/28 §4.4: neutral title
    } else {
     s.mem.add("sawDuskWait");
     if (d.sawDoctor) s.priorDoctorAtDusk = true;
     const sickKey = d.sawDoctor
      ? "E12-04::病发｜有太医在宫外"
      : (d.wentOut ? "E12-04::病发｜无医在别苑" : "E12-04::病发｜无太医在场");
     lines = cloneLines("E12-04::共见短对话B", { time: "日暮", place: duskPlace, shade: "dusk", duet: true })
      .concat(cloneLines(sickKey, { place: duskPlace, duet: true }));
     if (d.sawDoctor) {
      lines = lines.concat(cloneLines("G::通用日暮", { place: duskPlace }).slice(-1));
     }
     sceneKey = "E12-04";
     sceneTitle = "日暮"; // docs/28 §4.4: neutral title
    }
    const extra = duskExtraNotice();
    const anomMsg = (extra ? extra + " " : "") + "宫女在这次病发时的反应，与头一回不同。次晨可询问宫女。";
    s.seen.announcedCards.add("ask");
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (f, td) => {
       f.anomaly = true;
       if (d.dietEaten) f.diet_test = true;
       if (d.wentOut) f.out_test = true;
       td.youDeath = true;
       td.night = "于酉时病发。";
       return { notice: anomMsg, noticeType: "info" };
      }
     }
    ]);
    pushScene(scenes, sceneKey, "酉时", sceneTitle, stamped);
    ledger.push(["酉时", d.wentOut ? "在别苑于酉时病发驾崩；察觉御前宫女反应异于头一回。" : "仍于酉时病发驾崩；察觉御前宫女反应异于头一回。"]);
   } else if (d.fatherInPalace) {
    s.prevEnd = "酉";
    s.pending.prevRescueNoTreat = true;
    s.prevRescueNoTreatHint = true;
    const lines = normalizeSpeakers(
     cloneLines("E16-05::F", { time: "日暮", place: "chamber", shade: "dusk", duet: true })
      .concat(cloneLines("G::父亲当日在宫，未诊治的日暮", { time: "酉时", place: "chamber", shade: "night", duet: true })),
     curF.named, "E16-05F"
    );
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (_f, td) => {
       td.youDeath = true;
       td.night = "于酉时病发。";
      }
     }
    ]);
    pushScene(scenes, "E16-05F", "日暮", "未及诊治", stamped);
    ledger.push(["酉时", "周怀仁已抵宫，今日未安排诊治；酉时驾崩。"]);
   } else if (d.truthRevealedToday) {
    s.prevEnd = "酉";
    let lines = cloneLines("G::揭晓后的日暮", { time: "日暮", place: duskPlace, shade: "dusk", duet: true });
    if (d.talkedAfterTruth && lines.length) {
     const rep = cloneSlot("REVEAL_DUSK_TALKED", { time: "日暮", place: duskPlace, shade: "dusk", duet: true });
     if (rep.length) lines = rep.concat(lines.slice(1));
    } else if (d.wentOut && lines.length) {
     const rep = cloneSlot("OUT_REVEAL_DUSK", { time: "日暮", place: "street", shade: "dusk", duet: true });
     if (rep.length) lines = rep.concat(lines.slice(2));
    }
    lines = normalizeSpeakers(lines, curF.named, "G_reveal");
    const extra = duskExtraNotice();
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (f, td) => {
       if (d.dietEaten) f.diet_test = true;
       if (d.wentOut) f.out_test = true;
       td.youDeath = true;
       td.night = "于酉时病发。";
       return extra ? { notice: extra, noticeType: "info" } : null;
      }
     }
    ]);
    pushScene(scenes, "G_reveal", "日暮", "揭晓后的日暮", stamped);
    ledger.push(["酉时", "酉时病发驾崩。"]);
   } else {
    s.prevEnd = "酉";
    let rawDusk;
    if (d.sawDoctor) {
     // docs/30 §3.3: delayed consult actually renders doctor waiting at dusk & sets priorDoctorAtDusk
     s.priorDoctorAtDusk = true;
     rawDusk = cloneSlot("CONSULT_DUSK_WAIT", { time: "日暮", place: duskPlace, shade: "dusk", duet: true })
      .concat(cloneLines("G::通用日暮", { place: duskPlace }).slice(-1));
    } else if (d.wentOut) {
     rawDusk = cloneSlot("OUT_DUSK_SHORT", { time: "日暮", place: "street", shade: "dusk", duet: true })
      .concat(cloneLines("G::通用日暮", { place: "street" }).slice(-1));
    } else {
     rawDusk = cloneLines("G::通用日暮", { time: "日暮", place: duskPlace, shade: "dusk", duet: true });
    }
    const lines = normalizeSpeakers(rawDusk, curF.named, "G_dusk");
    const extra = duskExtraNotice();
    const stamped = stampScene(lines, curF, curToday, baseHistCount, [
     {
      match: -1,
      apply: (f, td) => {
       if (d.dietEaten) f.diet_test = true;
       if (d.wentOut) f.out_test = true;
       td.youDeath = true;
       td.night = "于酉时病发。";
       return extra ? { notice: extra, noticeType: "info" } : null;
      }
     }
    ]);
    pushScene(scenes, "G_dusk", "日暮", "日暮", stamped);
    ledger.push(["酉时", d.wentOut ? "在别苑于酉时病发驾崩。" : "酉时病发驾崩。"]);
   }

   if (!hadAnomalyBefore) { s.mem.add("anomaly"); s.f.anomaly = true; }
  }

  // Commit daily ledger
  if (!d.treatedToday) {
   const dayTitle = `第${s.round}回 · ${endTimeLabel}`;
   s.history.unshift([dayTitle, ledger]);
   const dailyLine = {
    speaker: "",
    text: "",
    ledger,
    place: d.wentOut ? "street" : "chamber",
    time: "日终",
    shade: "daily",
    focus: "none",
    duet: false
   };
   const stampedDaily = stampScene([dailyLine], curF, curToday, baseHistCount + 1);
   pushScene(scenes, "daily", "日终", dayTitle, stampedDaily);
  } else {
   s.history.unshift([`第${s.round}回 · 进入八月初九`, ledger]);
  }

  s.scenes = scenes;
  s.phase = "read";
  s.slots = [null, null];
  s.pick = null;
  s.err = "";
 }

 // Build notebook strictly from visible snapshot (docs/27 §2 + docs/28 §1.4)
 function getNotebook(opts = {}) {
  const f = opts.f ? opts.f : s.f;
  const today = opts.today !== undefined ? opts.today : null;
  const historyCount = typeof opts.historyCount === "number"
   ? opts.historyCount
   : (opts.includeCurrentDay === false ? Math.max(0, s.history.length - 1) : s.history.length);

  const facts = [];

  // 1. DEATH 死期
  {
   let text;
   let rev;
   if (f.won) {
    text = "已在周怀仁诊治之后熬过死期，醒在八月初九。";
    rev = 4;
   } else {
    const parts = [f.anomaly
     ? "不止一次在八月初八酉时病发，醒来仍在同日清晨。"
     : "头一回于八月初八酉时胸腹剧痛，醒来仍是八月初八清晨。"];
    if (f.trial) parts.push("曾经合参旧案与病发观察，熬过酉时，活至戌时。");
    text = parts.join("");
    rev = f.trial ? 3 : f.anomaly ? 2 : 1;
   }
   facts.push(["死期", text, "DEATH", rev]);
  }

  // 2. FOOD 午膳与查膳
  {
   const parts = ["头一回午膳的鱼不大新鲜，入暮后胸腹剧痛。两件事是否相关，尚无从确定。"];
   if (f.kitchen) parts.push("第一回的食物已无法查验。御膳房备膳，御前轮值宫人试菜；本回食单与经手记录未见异常。");
   if (f.diet_test) parts.push("曾撤去那道鱼及相关菜肴，改食面点，当日仍然病发。");
   if (f.kitchen || f.diet_test) parts.push("这些所得不能判定第一回膳食有无问题。");
   const rev = 1 + (f.kitchen ? 1 : 0) + (f.diet_test ? 1 : 0);
   facts.push(["午膳与查膳", parts.join(""), "FOOD", rev]);
  }

  // 3. OUT 行踪
  if (f.out_test) {
   facts.push(["行踪", "曾于午后离宫往别苑，至日暮仍于酉时病发。仅换一处地方并未改变那一回的结果。", "OUT", 1]);
  }

  // 4. COURT 朝务
  {
   const text = f.court
    ? "河道赈银两千两，可先由去岁河工余款拨付。早间有急旨，可交相应衙门值事官直接领回办理。"
    : "头一回户部与工部为河道赈银争执，散朝前尚未议定。";
   facts.push(["朝务", text, "COURT", f.court ? 2 : 1]);
  }

  // 5. MED 病症与诊治 (docs/28 §1.4: archive switches 需参看 -> 曾建议查阅 & bumps rev)
  if (f.consult || f.trial) {
   const parts = [];
   let rev = 0;
   if (f.consult) {
    if (f.archive) {
     parts.push("太医听说先帝病发之前也无明显异样。他未亲历当年诊治，曾建议查阅先帝医案。");
     rev += 2;
    } else {
     parts.push("太医听说先帝病发之前也无明显异样。他未亲历当年诊治，需参看先帝医案。");
     rev += 1;
    }
   }
   if (f.archive && f.observation && !f.trial) {
    parts.push("先帝医案的内容与她所记得的病状，已可一并告诉太医，尝试诊治。");
    rev += 1;
   }
   if (f.trial) {
    parts.push("太医结合旧案和病发观察，曾使病势延缓至戌时。");
    rev += 2;
   }
   if (f.truth) {
    parts.push("周怀仁亲历过先帝发病，或可据当年所见与已知病况诊治。");
    rev += 4;
    if (f.rescue_ever) {
     parts.push("曾亲口答应尽力诊治。");
     rev += 1;
    }
   } else if (f.roster || f.deep) {
    parts.push("现有试治只能暂缓病势，尚须向当年亲历先帝发病的医官问明。");
    rev += 2;
   } else if (f.trial_directions) {
    parts.push("现有办法只能暂缓病势；旧案记载不全，可查太医院旧录，或再观察延命之后的病程。");
    rev += 1;
   }
   facts.push(["病症与诊治", parts.join(""), "MED", rev]);
  }

  // 6. ARCHIVE 先帝医案
  if (f.archive) {
   const parts = ["已翻查《景平十九年冬卷》。卷中记录先帝病发前后的情形，部分文字被改动或缺漏；已记住所见内容，可向医官复述。"];
   if (f.old_case_known) {
    parts.push("周怀仁所呈原案并非改动后的写法；他不肯在改过的医案上署名，赵衡为稳住朝局压下议论、下旨结案。");
   }
   facts.push(["先帝医案", parts.join(""), "ARCHIVE", f.old_case_known ? 2 : 1]);
  }

  // 7. GIRL 御前宫女 -> 青葙
  if (f.anomaly || f.mutual || f.observation || f.named) {
   const title = f.named ? "青葙" : "御前宫女";
   const parts = [f.mutual ? "她也记得此前的八月初八。" : "第二回病发时，她的反应明显异于第一回。"];
   if (f.observation) {
    parts.push("她已记得你病发及失去意识后的情形，重置后仍可向太医复述。");
   } else if (f.observeAgreed) {
    parts.push("已托她留意自己失去意识后的情形，她答应了。");
   }
   if (f.truth) parts.push("她是周怀仁之女，因父亲获罪入宫为奴。");
   if (f.girl_released) parts.push("已奉旨除去奴籍，可随父亲出宫。");
   const rev = 1
    + (f.mutual ? 1 : 0)
    + (f.observeAgreed ? 1 : 0)
    + (f.observation ? 1 : 0)
    + (f.named ? 1 : 0)
    + (f.truth ? 1 : 0)
    + (f.girl_released ? 1 : 0);
   facts.push([title, parts.join(""), "GIRL", rev]);
  }

  // 8. REQUEST 她的请求
  if (f.leave_requested || f.leave_completed || f.pardon_requested || f.pardon_ever || f.truth) {
   let text;
   let rev;
   if (f.truth) {
    text = "她所求赦的人是周怀仁；曾实际帮她赦出父亲。";
    rev = 6;
   } else {
    const parts = [];
    if (f.pardon_requested) {
     parts.push("她求你赦免一人；你答应不必将姓名呈报御前，须在午时以前办妥。");
    } else if (f.leave_completed) {
     parts.push("曾依约准她上午告假，她午时归来，说还有一件事想求。");
    } else if (f.leave_requested) {
     parts.push("她想上午告半日假，午时回来。");
    }
    if (f.pardon_ever) parts.push("曾于午前办成赦免。");
    if (f.pardon_returned_ever) parts.push("她如期回来。");
    text = parts.join("");
    rev = (f.leave_requested ? 1 : 0)
     + (f.leave_completed ? 1 : 0)
     + (f.pardon_requested ? 1 : 0)
     + (f.pardon_ever ? 1 : 0)
     + (f.pardon_returned_ever ? 1 : 0);
   }
   facts.push(["她的请求", text, "REQUEST", rev]);
  }

  // 9. WITNESS 当年亲历者
  if (f.roster || f.deep) {
   const parts = [];
   if (f.roster) parts.push("太医院旧录载先帝临终前有一位另奉召的医官，却未留姓名。仅靠旧录无法查明其人。");
   if (f.deep) parts.push("再一次熬过酉时，病势曾好转，随后又发作；现有医案缺漏，太医无从比照。");
   parts.push(f.truth ? "青葙告知父亲曾亲历先帝病发；已有可以求助的人。" : "仍须向当年亲历先帝病发的医官问明。");
   const rev = (f.roster ? 1 : 0) + (f.deep ? 1 : 0) + (f.truth ? 2 : 0);
   facts.push(["当年亲历者", parts.join(""), "WITNESS", rev]);
  }

  // 10. FATHER 周怀仁
  if (f.truth) {
   const parts = ["前太医周怀仁，青葙的父亲。先帝旧案由赵衡下旨结案，周怀仁被判死罪；刑期在八月初八午时。他曾亲历先帝病发，可请他诊治。"];
   let rev = 1;
   if (f.won) {
    parts.push("本次赦免并未随着重置消失，他已获救。");
    rev = 3;
    if (f.father_departed) {
     parts.push("已与青葙一道离宫。");
     rev = 4;
    }
   } else if (f.rescue_ever) {
    parts.push("曾将他赦出接入宫中，他答应尽力诊治。若仍回到初八，须重新接人。");
    rev = 2;
   } else {
    parts.push("需午前赦出并接他入宫，再于午后请他诊治。");
   }
   facts.push(["周怀仁", parts.join(""), "FATHER", rev]);
  }

  // 11. CASE 重查旧案
  if (f.review_started) {
   facts.push(["重查旧案", "已命刑部重查周怀仁旧案，尚待查明并回禀。", "CASE", 1]);
  }

  // 12. TODAY 今日进展
  let todayItems = [];
  if (today) {
   for (const k of ["diet", "out", "leave", "pardon", "father", "med", "night"]) {
    if (today[k]) todayItems.push(today[k]);
   }
  }

  const visibleHist = historyCount <= 0
   ? []
   : s.history.slice(Math.max(0, s.history.length - historyCount));

  return { facts, today: todayItems, history: visibleHist };
 }

 function act(type, val) {
  switch (type) {
   case "start":
    s.phase = "plan";
    s.morningDone = true;
    recordFirstSeenForPlan();
    return;
   case "choose":
    s.err = "";
    s.pick = s.pick === val ? null : val;
    return;
   case "fold":
    s.showFolded = !s.showFolded;
    return;
   case "clear":
    s.slots = [null, null];
    s.pick = null;
    s.err = "";
    return;
   case "run":
    s.preRunSave = serializeCore();
    runDay();
    return;
   case "next":
    s.preRunSave = null;
    s.round += 1;
    s.slots = [null, null];
    s.pick = null;
    s.err = "";
    s.preMorningSave = serializeCore();
    s.morningScenes = buildMorningScenes();
    if (s.morningScenes.length) {
     s.morningDone = false;
     s.phase = "morning";
    } else {
     s.preMorningSave = null;
     s.morningDone = true;
     s.phase = "plan";
     recordFirstSeenForPlan();
    }
    return;
  }
 }

 function finishMorning() {
  s.preMorningSave = null;
  s.morningDone = true;
  s.phase = "plan";
  recordFirstSeenForPlan();
 }

 function serializeCore() {
  return {
   round: s.round,
   done: s.done,
   mem: [...s.mem],
   f: cloneF(s.f),
   r2SawDocDinner: s.r2SawDocDinner,
   priorDoctorAtDusk: s.priorDoctorAtDusk,
   seen: {
    named: s.seen.named,
    leaveAsked: s.seen.leaveAsked,
    pardonAsked: s.seen.pardonAsked,
    k12Played: s.seen.k12Played,
    deepConfirmed: s.seen.deepConfirmed,
    rescueEver: s.seen.rescueEver,
    k13Played: s.seen.k13Played,
    pardonEverSucceeded: s.seen.pardonEverSucceeded,
    mealEver: s.seen.mealEver,
    chessEver: s.seen.chessEver,
    fatherCoreLunchRead: s.seen.fatherCoreLunchRead,
    pardonEchoPlayed: s.seen.pardonEchoPlayed,
    announcedCards: [...s.seen.announcedCards],
    social: [...s.seen.social]
   },
   firstSeenRound: { ...s.firstSeenRound },
   firstSeenSocialVer: { ...s.firstSeenSocialVer },
   pending: { ...s.pending },
   morningLedger: s.morningLedger.map(row => [...row]),
   prevPardonLate: s.prevPardonLate,
   prevPardonFailReason: s.prevPardonFailReason,
   prevRescueNoTreatHint: s.prevRescueNoTreatHint,
   prevMissedFatherHint: s.prevMissedFatherHint,
   isFirstEndgamePlan: s.isFirstEndgamePlan,
   endgamePlanCount: s.endgamePlanCount,
   slots: s.slots.map(x => (x ? { id: x.id, root: x.root } : null)),
   showFolded: s.showFolded,
   prevEnd: s.prevEnd,
   lastPlan: s.lastPlan ? [...s.lastPlan] : null,
   history: s.history.map(([title, rows]) => [title, Array.isArray(rows) ? rows.map(r => [...r]) : rows])
  };
 }

 function restoreCore(d) {
  if (!d || typeof d !== "object" || typeof d.round !== "number" || d.round < 2) return false;
  s.round = d.round;
  s.done = !!d.done;
  s.mem = new Set(Array.isArray(d.mem) ? d.mem : []);
  s.f = { ...makeDefaultF(), ...(d.f || {}) };
  s.r2SawDocDinner = !!d.r2SawDocDinner;
  s.priorDoctorAtDusk = !!d.priorDoctorAtDusk;
  const ds = d.seen || {};
  s.seen = {
   named: !!ds.named,
   leaveAsked: !!ds.leaveAsked,
   pardonAsked: !!ds.pardonAsked,
   k12Played: !!ds.k12Played,
   deepConfirmed: !!ds.deepConfirmed,
   rescueEver: !!ds.rescueEver,
   k13Played: !!ds.k13Played,
   pardonEverSucceeded: !!ds.pardonEverSucceeded,
   mealEver: !!ds.mealEver,
   chessEver: !!ds.chessEver,
   fatherCoreLunchRead: !!ds.fatherCoreLunchRead,
   pardonEchoPlayed: !!ds.pardonEchoPlayed,
   announcedCards: new Set(Array.isArray(ds.announcedCards) ? ds.announcedCards : []),
   social: new Set(Array.isArray(ds.social) ? ds.social : [])
  };
  s.firstSeenRound = { ...(d.firstSeenRound || {}) };
  s.firstSeenSocialVer = { ...(d.firstSeenSocialVer || {}) };
  s.pending = {
   r2DoctorDusk: null,
   askNextMorning: false,
   firstObsHadDoctor: false,
   trialNextMorning: false,
   leaveNextMorning: false,
   deepConfirmNextMorning: false,
   dawnReveal: false,
   k12NextMorning: false,
   prevRescueNoTreat: false,
   ...(d.pending || {})
  };
  s.morningLedger = Array.isArray(d.morningLedger) ? d.morningLedger.map(r => [...r]) : [];
  s.prevPardonLate = !!d.prevPardonLate;
  s.prevPardonFailReason = typeof d.prevPardonFailReason === "string" ? d.prevPardonFailReason : "";
  s.prevRescueNoTreatHint = !!d.prevRescueNoTreatHint;
  s.prevMissedFatherHint = !!d.prevMissedFatherHint;
  s.isFirstEndgamePlan = !!d.isFirstEndgamePlan;
  s.endgamePlanCount = typeof d.endgamePlanCount === "number" ? d.endgamePlanCount : 0;
  const avail = availableSet();
  s.slots = [0, 1].map(i => {
   const sl = Array.isArray(d.slots) ? d.slots[i] : null;
   return sl && sl.id && avail.has(sl.id) && ACTIONS[sl.id] ? { id: sl.id, root: i } : null;
  });
  s.showFolded = !!d.showFolded;
  s.prevEnd = typeof d.prevEnd === "string" ? d.prevEnd : "";
  s.lastPlan = Array.isArray(d.lastPlan) ? [d.lastPlan[0] || null, d.lastPlan[1] || null] : null;
  s.history = Array.isArray(d.history) ? d.history.map(([t, rows]) => [t, Array.isArray(rows) ? rows.map(r => [...r]) : rows]) : [];
  s.pick = null;
  s.err = "";
  s.scenes = [];
  s.morningScenes = [];
  s.preMorningSave = null;
  s.preRunSave = null;
  return true;
 }

 function exportSave() {
  if (s.done || s.phase === "intro") return null;
  if (s.phase === "morning" && s.preMorningSave) {
   return { v: 1, savedPhase: "morning", round: s.round, data: s.preMorningSave };
  }
  if (s.phase === "read" && s.preRunSave) {
   return { v: 1, savedPhase: "plan", round: s.round, data: s.preRunSave };
  }
  if (s.phase === "plan") {
   return { v: 1, savedPhase: "plan", round: s.round, data: serializeCore() };
  }
  return null;
 }

 function importSave(payload) {
  if (!payload || payload.v !== 1 || !payload.data) return false;
  if (payload.savedPhase !== "plan" && payload.savedPhase !== "morning") return false;
  if (!restoreCore(payload.data)) return false;
  if (payload.savedPhase === "morning") {
   s.preMorningSave = serializeCore();
   s.morningScenes = buildMorningScenes();
   if (s.morningScenes.length) {
    s.morningDone = false;
    s.phase = "morning";
   } else {
    s.preMorningSave = null;
    s.morningDone = true;
    s.phase = "plan";
    recordFirstSeenForPlan();
   }
  } else {
   s.morningDone = true;
   s.phase = "plan";
  }
  return true;
 }

 return {
  state: s,
  has,
  valid,
  ids,
  pool,
  sortedAvail,
  cardDesc,
  cardMeta,
  canPermit,
  warnings,
  morningHint,
  place,
  remove,
  reuse,
  getNotebook,
  act,
  finishMorning,
  exportSave,
  importSave
 };
}

globalThis.EmperorV03Engine = {
 TIMES,
 ACTIONS,
 createEngine
};
})();
