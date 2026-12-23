// Deterministic first-half level flow engine (up to surviving past 酉时 into 戌时).
// No DOM dependencies. Tracks action evolution, instant unlock notices, and failure diagnostics.
globalThis.EmperorEngine = (() => {
 const { TIMES, ACTION, MEM } = globalThis.EmperorCatalog;
 const COPY = globalThis.EmperorStory;

 function createEngine({ onChange = () => {} } = {}) {
  function render() { onChange(s); }
  function fresh() {
   return {
    phase: "intro",
    round: 2,
    slots: Array(6).fill(null),
    pick: null,
    mem: {},
    seen: {},
    tried: {},
    unlockedAt: {},
    logs: [],
    hist: [],
    last: null,
    leisure: {},
    routeTag: "",
    err: "",
    expanded: false,
    result: null
   };
  }
  let s = fresh();

  function has(k) { return !!s.mem[k]; }
  function add(k, d) {
   if (!has(k)) {
    s.mem[k] = true;
    d.newKeys.push(k);
    return true;
   }
   return false;
  }

  function avail(id) {
   const a = Object.hasOwn(ACTION, id) ? ACTION[id] : null;
   if (!a) return false;
   if (id === "doctor") return !has("together");
   if (id === "doctorQuick") return has("together");
   if (id === "ask") return !has("suspect") && !has("together");
   if (id === "confront") return has("suspect") && !has("together");
   if (id === "archive") return has("old") && !has("shelf");
   if (id === "archiveQuick") return has("shelf");
   if (id === "review") return has("old") || has("shelf");
   if (a.req && !has(a.req)) return false;
   return true;
  }

  function syncUnlocked() {
   for (const id of Object.keys(ACTION)) {
    if (avail(id) && !s.unlockedAt[id]) s.unlockedAt[id] = s.round;
   }
  }

  function cardMeta(id) {
   const a = ACTION[id];
   const done = !!(a.onceDone && has(a.onceDone));
   const isNew = !s.tried[id] && !done && (s.unlockedAt[id] > 2 || ["confront", "doctorQuick", "archive", "archiveQuick", "review"].includes(id));
   const quick = a.fromLen ? `${a.len}段 · 原${a.fromLen}段` : `${a.len}段`;
   const leisure = !!(a.leisure || (id === "out" && has("out") && has("together")));
   return { done, isNew, quick, isQuick: !!a.fromLen, leisure };
  }

  // Sort active/new investigative actions ahead of already-verified one-off or leisure actions.
  function sortedAvail() {
   syncUnlocked();
   return Object.keys(ACTION).filter(avail).sort((a, b) => {
    const ma = cardMeta(a), mb = cardMeta(b);
    const rank = m => (m.done ? 3 : m.leisure ? 2 : m.isNew ? 0 : 1);
    return rank(ma) - rank(mb);
   });
  }

  function ids() {
   return s.slots.filter(i => i && i.root === i.t).map(i => i.id);
  }

  function valid(id, t) {
   if (!Number.isInteger(t) || t < 0 || t >= TIMES.length) return "无效的时段。";
   const a = ACTION[id];
   if (!avail(id)) return "眼下还不知道如何办这件事。";
   if (a.before && t + a.len > a.before) {
    return a.group === "doctor"
     ? "初诊须在午时前（卯、辰、巳）办完，才能留下今日早间脉案。"
     : "早朝须在午时前办完。";
   }
   if (a.after !== undefined && t < a.after) {
    return "午前病气未动，须在午后（午、未、申）复诊方可比对脉象变化。";
   }
   if (t + a.len > 6) return "日暮病发之前已没有这么多连续时段。";
   if (ids().some(k => (ACTION[k].group || k) === (a.group || id))) return "同一桩事今日已经排过了。";
   for (let j = t; j < t + a.len; j++) if (s.slots[j]) return "这个时段已有安排，可先点击撤回原事项。";
   return "";
  }

  function choose(id) {
   if (!avail(id)) return;
   s.pick = s.pick === id ? null : id;
   s.err = "";
   render();
  }

  function fill(id, t) {
   for (let j = t; j < t + ACTION[id].len; j++) s.slots[j] = { id, root: t, t: j };
  }

  function place(t, id = s.pick) {
   const error = valid(id, t);
   if (error) { s.err = error; render(); return false; }
   fill(id, t);
   s.pick = null;
   s.err = "";
   render();
   return true;
  }

  function reuse() {
   if (s.phase !== "plan" || !s.last) return 0;
   let count = 0;
   for (const { id, t } of s.last.plan) {
    if (ACTION[id]?.onceDone && has(ACTION[id].onceDone)) continue;
    const group = ACTION[id]?.group;
    const upgraded = group && Object.keys(ACTION).find(k => ACTION[k].group === group && avail(k) && (ACTION[k].use || k === "confront"));
    const choice = [upgraded, id].find(k => k && !valid(k, t));
    if (choice) { fill(choice, t); count++; }
   }
   s.pick = null;
   s.err = "";
   render();
   return count;
  }

  function learnName() {
   if (s.phase !== "plan" || !has("together") || has("name")) return;
   s.mem.name = true;
   s.namedOn = s.round;
   render();
  }

  function remove(t) {
   const x = s.slots[t];
   if (x) s.slots = s.slots.map(v => v && v.root === x.root ? null : v);
   s.err = "";
   render();
  }

  function log(d, key, t, title, txt, short, notices = []) {
   const repeat = !!s.seen[key] && !notices.length;
   s.seen[key] = true;
   d.logs.push({ key, t, title, txt, short: short || "与此前的经历一样。", repeat, notices });
  }

  function triggerSuspect(d, key, time, copyObj) {
   if (has("together") || has("suspect")) return;
   add("suspect", d);
   log(d, key, time, copyObj.title, copyObj.body, copyObj.summary, [
    "发现破绽 · 解锁新日程「追问她话里的破绽」"
   ]);
  }

  function scene(id, t, d) {
   const time = TIMES[t];
   s.tried[id] = true;

   switch (id) {
    case "court": {
     if (!s.routeTag) s.routeTag = "先上朝路线";
     const firstCourt = add("court", d);
     const firstShelf = add("shelf", d);
     const notices = [];
     if (firstShelf) notices.push("获知年号 · 解锁「调取景平十九年冬卷」（取卷仅需 1 段）");
     else if (firstCourt) notices.push("早朝已明 · 知晓两千两赈银与先帝冬卷旧事");
     log(d, "court", time, COPY.court.title, COPY.court.body, COPY.court.summary, notices);
     triggerSuspect(d, "courtSlip", "下朝后", COPY.courtSlip);
     break;
    }

    case "checkKitchen": {
     const firstK = add("kitchen", d);
     log(d, "kitchen", time, COPY.kitchen.title, COPY.kitchen.body, COPY.kitchen.summary,
      firstK ? ["已查明 · 排除当日饮食投毒"] : []);
     triggerSuspect(d, "kitchenSlip", time, COPY.kitchenSlip);
     break;
    }

    case "doctor":
    case "doctorQuick": {
     if (!s.routeTag) s.routeTag = "先请太医路线";
     d.early = true;
     add("early", d);
     const firstOld = add("old", d);
     const notices = [];
     if (firstOld) {
      notices.push(has("shelf")
       ? "新日程解锁 ·「留太医午后复诊」（须同日早脉与冬卷合参）"
       : "新日程解锁 ·「翻查内库旧医案」「留太医午后复诊」");
     }
     const c = id === "doctorQuick" ? COPY.doctorQuick : COPY.doctor;
     log(d, id, time, c.title, c.body, c.summary, notices);
     triggerSuspect(d, "doctorSlip", time, COPY.doctorSlip);
     break;
    }

    case "ask":
    case "confront": {
     if (has("suspect") || id === "confront") {
      const firstTogether = add("together", d);
      s.tried.confront = true;
      log(d, "together", time, COPY.together.title, COPY.together.body, COPY.together.summary,
       firstTogether ? [
        "确认共同记忆 · 解锁省时日程「按旧日见闻直接诊查」（2段 → 1段）",
        "补齐拼图 · 她可向太医补述你昏迷后的症候"
       ] : []);
     } else {
      add("suspect", d);
      log(d, "askFirst", time, COPY.askFirst.title, COPY.askFirst.body, COPY.askFirst.summary, [
       "发现破绽 · 日程升级为「追问她话里的破绽」"
      ]);
     }
     break;
    }

    case "archive": {
     d.file = true;
     const firstShelf = add("shelf", d);
     add("tampered", d);
     const firstOld = add("old", d);
     const notices = [];
     if (firstShelf) notices.push("日程省时 · 解锁「调取景平十九年冬卷」（3段 → 1段）");
     if (firstOld) notices.push("新日程解锁 ·「留太医午后复诊」");
     log(d, "archive", time, COPY.archive.title, COPY.archive.body, COPY.archive.summary, notices);
     break;
    }

    case "archiveQuick": {
     d.file = true;
     const firstTampered = add("tampered", d);
     const firstOld = add("old", d);
     const notices = [];
     if (firstOld) notices.push("新日程解锁 ·「留太医午后复诊」（须同日早脉与原卷相校）");
     else if (firstTampered) notices.push("查明原卷 · 病发昏迷后数行被涂改，须有人补述昏迷症候");
     const body = (firstTampered ? COPY.archiveQuick.body1 : COPY.archiveQuick.body2)
      + (d.reviewFailedNoFile ? COPY.archiveQuick.lateNote : "");
     log(d, d.reviewFailedNoFile ? "archiveLate" : "archiveQuick", time, COPY.archiveQuick.title, body, COPY.archiveQuick.summary, notices);
     break;
    }

    case "review": {
     d.review = true;
     const archiveScheduledLater = !d.file && s.slots.some((x, idx) => x && x.root === idx && idx > t && ACTION[x.id].group === "archive");
     d.checks = [
      {
       label: "今日早间脉案",
       ok: d.early,
       detail: d.early ? "今日午前已请太医留脉" : "太医不记得昨日诊过你，今日午前未留早脉"
      },
      {
       label: "先帝医案原卷",
       ok: d.file,
       detail: d.file
        ? "《景平十九年冬卷》今日已在御案"
        : archiveScheduledLater
         ? "调取原卷排在了复诊之后，此时原卷尚未送到"
         : has("shelf")
          ? "卷宗实物每日重置回内库，今日复诊前未派人调取"
          : "尚未去内库查出先帝医案原卷"
      },
      {
       label: "昏迷后症候补述",
       ok: has("together"),
       detail: has("together")
        ? "她亲眼见过你病发后的情形，可当场补述"
        : "原卷关键数行被涂黑，尚缺记得你昏死后情形的人补述"
      }
     ];

     if (!d.early) {
      add("timing", d);
      log(d, "noEarly", time, COPY.noEarly.title, COPY.noEarly.body1 + (has("together") ? COPY.noEarly.body2 : ""), COPY.noEarly.summary, [
       "复诊未成 · 缺「今日早间脉案」（须同日午前先诊）"
      ]);
     } else if (!d.file && archiveScheduledLater) {
      d.reviewFailedNoFile = true;
      add("timing", d);
      log(d, "laterFile", time, COPY.laterFile.title, COPY.laterFile.body1 + (has("together") ? COPY.laterFile.body2 : ""), COPY.laterFile.summary, [
       "先后倒置 ·「调取冬卷」须排在「午后复诊」之前"
      ]);
     } else if (!d.file && !has("shelf")) {
      add("timing", d);
      log(d, "unreadFile", time, COPY.unreadFile.title, COPY.unreadFile.body + (has("together") ? COPY.unreadFile.together : ""), COPY.unreadFile.summary, [
       "复诊未成 · 尚未去内库找出先帝医案原卷"
      ]);
     } else if (!d.file) {
      add("timing", d);
      log(d, "noFile", time, COPY.noFile.title, COPY.noFile.body1 + (has("together") ? COPY.noFile.body2 : ""), COPY.noFile.summary, [
       "复诊未成 · 原卷实物每日重置，须当日调取至御前"
      ]);
     } else if (!has("together")) {
      add("missing", d);
      log(d, "noWitness", time, COPY.noWitness.title, COPY.noWitness.body, COPY.noWitness.summary, [
       "复诊未成 · 缺「昏迷后症候」（须找记得昨夜情形的人）"
      ]);
     } else {
      d.extend = true;
      d.success = true;
      log(d, "reviewGood", time, COPY.reviewGood.title, COPY.reviewGood.body, COPY.reviewGood.summary, [
       "三项齐备 · 太医依案施针用药，准备迎战酉时大限"
      ]);
     }
     break;
    }

    case "out": {
     d.out = true;
     d.outDusk = (t + ACTION.out.len === 6);
     const firstOut = add("out", d);
     const known = has("together"), morning = t < 3;
     if (known) s.leisure.out = true;
     const desc = !known ? COPY.outDescription.body1 : morning ? COPY.outDescription.body2 : COPY.outDescription.body3;
     log(d, known ? (morning ? "outMorning" : "outAfternoon") : "out", time, COPY.out.title, desc, COPY.out.summary,
      firstOut && known ? ["已验证 · 宫外亦无法避开病发"] : []);
     break;
    }

    case "chess": {
     const was = s.leisure.chess;
     s.leisure.chess = true;
     log(d, was ? "chessAgain" : "chess", time, COPY.chess.title, was ? COPY.chess.body2 : COPY.chess.body1, COPY.chess.summary);
     break;
    }

    case "meal": {
     const was = s.leisure.meal;
     s.leisure.meal = true;
     log(d, was ? "mealAgain" : "meal", time, COPY.meal.title, t < 3 && !was ? COPY.meal.body1 : COPY.meal.body2, COPY.meal.summary);
     break;
    }
   }
  }

  function simulate() {
   const d = {
    logs: [],
    newKeys: [],
    early: false,
    file: false,
    review: false,
    reviewFailedNoFile: false,
    checks: null,
    extend: false,
    success: false,
    out: false,
    outDusk: false
   };
   const scheduled = s.slots.filter(x => x && x.root === x.t);
   const before = scheduled.map(x => x.id);

   for (let t = 0; t < 6; t++) {
    const x = s.slots[t];
    if (!x || x.root !== t) continue;
    scene(x.id, t, d);
   }

   if (d.out && !has("together") && !has("suspect")) {
    add("suspect", d);
    log(d, "outSlip", "酉时",
     d.outDusk ? COPY.outSlip.title1 : COPY.outSlip.title2,
     (d.outDusk ? COPY.outSlip.body1 : COPY.outSlip.body2) + COPY.outSlip.body3,
     null,
     ["发现破绽 · 解锁新日程「追问她话里的破绽」"]);
   }

   let outName = "酉时驾崩";
   if (d.success) {
    add("extended", d);
    outName = "突破戌时";
    log(d, "longer", "戌时", COPY.longer.title, COPY.longer.body, null, [
     "突破大限 · 首次撑过酉时，活到了戌时！"
    ]);
    log(d, "afterLonger", "戌时", COPY.afterLonger.title, COPY.afterLonger.body, null);
   } else {
    const dKey = before.includes("checkKitchen") && !s.seen.deathKitchen ? "kitchen"
     : d.out ? "out"
     : has("together") ? "known" : "plain";
    if (dKey === "kitchen") s.seen.deathKitchen = true;
    log(d, "death_" + dKey, "酉时", COPY.deathTail.title, COPY.deathDescription[dKey] + COPY.deathTail.body, COPY.deathTail.summary);
   }

   const timelineSummary = scheduled.length
    ? scheduled.map(({ id, t }) => {
       const len = ACTION[id].len;
       const range = len > 1 ? `${TIMES[t]}—${TIMES[t + len - 1]}` : TIMES[t];
       return `${range}：${ACTION[id].name}`;
      }).join("　·　")
    : "今日未作特别安排，照旧度过";

   s.logs = d.logs;
   s.result = {
    success: d.success,
    extend: d.extend,
    newKeys: d.newKeys,
    early: d.early,
    file: d.file,
    review: d.review,
    checks: d.checks,
    timelineSummary,
    actions: before,
    death: outName
   };
   s.last = {
    early: d.early,
    actions: before,
    plan: scheduled.map(({ id, t }) => ({ id, t }))
   };
   s.hist.unshift({ r: s.round, actions: before.map(id => ACTION[id].name), out: outName });
   s.phase = "read";
   s.expanded = false;
   syncUnlocked();
   render();
  }

  function next() {
   if (s.result.success) {
    s.phase = "end";
    render();
    return;
   }
   s.round++;
   s.slots = Array(6).fill(null);
   s.pick = null;
   s.err = "";
   s.phase = "plan";
   syncUnlocked();
   render();
  }

  function act(k, v) {
   if (k === "start") {
    s = fresh();
    s.phase = "plan";
    syncUnlocked();
    render();
   } else if (k === "choose") choose(v);
   else if (k === "slot") { if (s.pick) place(+v); else remove(+v); }
   else if (k === "clear") { s.slots = Array(6).fill(null); s.pick = null; s.err = ""; render(); }
   else if (k === "run" && s.phase === "plan") simulate();
   else if (k === "next" && s.phase === "read") next();
   else if (k === "expand") { s.expanded = !s.expanded; render(); }
   else if (k === "restart") { s = fresh(); render(); }
  }

  return {
   get state() { return s; },
   has, avail, sortedAvail, cardMeta, ids, valid, reuse, learnName, choose, place, remove, act
  };
 }

 return { createEngine };
})();
