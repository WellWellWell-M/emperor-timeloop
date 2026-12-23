// Independent key-node expression direction & live-sprite blinking controller.
// Purely reads compiled chapter/line data without modifying docs/18 prose.
globalThis.EmperorLiveExpr = (() => {
 const CONFIG = {
  breathing: {
   amplitudePct: 0.6,
   scaleY: 1.006,
   scaleX: 1.0026,
   translateYPx: -1.23,
   rotationDeg: 0,
   periodSec: 4.8,
   transformOrigin: "50% 96%"
  },
  blinking: {
   intervalMinMs: 2600,
   intervalMaxMs: 5400,
   closedMs: 115,
   doubleBlinkProb: 0.22,
   doubleBlinkGapMs: 240
  },
  expressionFadeSec: 0.34
 };

 // Chapter-entry default expressions (unspecified characters default to "neutral").
 const CHAPTER_DEFAULTS = {
  "E12-01_tail": { emperor: "smile", girl: "neutral" },
  "pardon_return": { emperor: "neutral", girl: "smile" },
  "K18": { emperor: "neutral", girl: "cold" },
  "E16-01F": { emperor: "neutral", girl: "cold" },
  "E16-05F": { emperor: "neutral", girl: "cold" }
 };

 // Key-node expression transitions: evaluated sequentially from beat 0..beat,
 // persisting until another key node changes that character's state.
 // Strictly present-tense active illness onset (never past-tense/hypothetical talk about "病发")
 const PAIN_START_RE = /胸腹间忽然|胸腹间狠狠一疼|胸腹间便又疼|胸腹间那股熟悉的疼痛还是来了|胸腹间那阵疼痛还是来了|那阵疼痛便又上来|那阵疼痛便又回来|那股疼痛依旧及时地来了|那股疼痛又来|腹中忽然一阵剧痛|脸色煞白，扶着榻沿|眼前一黑|喘不过气|喉间发紧/;
 const PAIN_EASE_RE = /身上也不疼了|疼痛终于渐渐缓了下去|缓了过来|熬过去了|终于睡过去|再睁开眼睛时，天已蒙蒙亮了|气息平稳|不再疼了/;

 const ZHAO_SMILE_RE = /你笑着|你也跟着笑了一声|你笑了一声|你笑了笑|你还颇有些得意|心中顿时大喜|陛下今日倒是高兴|那明日朕也去御膳房吃|今日你可别跟朕抢|连赢都不敢赢得痛快|你只管下，不必让着朕|八月初九|这回总算/;
 const ZHAO_NEUTRAL_RE = /你收了笑|敛了神色|沉默了一会儿|叹了口气|皱了皱眉|神色一沉|脸色沉了下来|你说完才发现|你愣了愣|且容朕想个法子|命刑部重新查一查/;

 const GIRL_SMILE_RE = /她笑了起来|她笑了笑|她嘴角微微弯了弯|眉眼舒展|神色松了些|轻快了些|栗子|甜汤|如今挺好的，爹|奴婢不急。每日都有的东西|陛下真去，御厨怕是连锅都不敢掀了|奴婢叫青葙/;
 const GIRL_COLD_RE = /听说已过午时，她便不再说话了|听到这里，她便没再往外头瞧|赦书去得迟了，人没能救下来|今日两人倒都比平时安静|两个人竟都没怎么说话|将她跟前那个空碗盛满了饭|神色冷了下来|垂下眼去，不再说话|没有应声|立在门边/;
 const GIRL_NEUTRAL_RE = /她点了点头|她收了笑|敛衽行礼|神色平静|站在一旁候着|奴婢记得/;

 function resolveAt(chapter, beatIndex) {
  const state = { emperor: "neutral", girl: "neutral" };
  if (!chapter || !Array.isArray(chapter.lines) || !chapter.lines.length) return state;

  const key = chapter.key || "";
  const def = CHAPTER_DEFAULTS[key];
  if (def) {
   if (def.emperor) state.emperor = def.emperor;
   if (def.girl) state.girl = def.girl;
  }

  // Daily summary / flashback plan cards stay neutral
  if (key === "daily" || key === "flashback_plan" || chapter.isFlashbackPlan) {
   return { emperor: "neutral", girl: "neutral" };
  }

  const end = Math.max(0, Math.min(beatIndex, chapter.lines.length - 1));
  for (let i = 0; i <= end; i++) {
   const line = chapter.lines[i] || {};
   const text = line.text || "";
   const speaker = line.speaker || "";

   // K18 round 2 morning: Qingxiang returns from cold Round-1 resolve to calm neutral disguise
   if (key === "K18" && line.flashbackRound === 2) {
    state.girl = "neutral";
    state.emperor = "neutral";
   }

   // K17 morning awakening on 八月初九: relief & warmth
   if (key === "K17") {
    if (text.includes("八月初九")) {
     state.emperor = "smile";
     state.girl = "smile";
    } else if (text.includes("命刑部重新查一查")) {
     state.emperor = "neutral";
    } else if (text.includes("宫门")) {
     state.emperor = "neutral";
     state.girl = "smile";
    }
   }

   // K11 identity reveal: solemn tension before warming
   if (key === "K11") {
    if (text.includes("我父亲") || text.includes("周怀仁")) {
     state.girl = "cold";
     state.emperor = "neutral";
    } else if (text.includes("我可以去问问他") || text.includes("朕会")) {
     state.girl = "neutral";
    }
   }

   // Zhao Heng pain easing / waking reset (checked before onset so wake & easing always clear pain)
   if (line.cue === "wake" || PAIN_EASE_RE.test(text)) {
    if (state.emperor === "pain") state.emperor = "neutral";
   } else if ((line.cue === "fall" && text !== "剧终") || PAIN_START_RE.test(text)) {
    state.emperor = "pain";
    // During acute onset, Qingxiang drops any smile (keep cold in K18 R1, otherwise attentive neutral)
    if (state.girl === "smile") state.girl = "neutral";
   }

   // Zhao Heng smile / neutral key beats (never override active pain)
   if (state.emperor !== "pain") {
    if (ZHAO_SMILE_RE.test(text)) {
     state.emperor = "smile";
    } else if (ZHAO_NEUTRAL_RE.test(text)) {
     state.emperor = "neutral";
    }
   }

   // Qingxiang smile / cold / neutral key beats (ignore roommate lines)
   if (!line.isRoommate) {
    if (GIRL_COLD_RE.test(text)) {
     state.girl = "cold";
    } else if (GIRL_SMILE_RE.test(text)) {
     state.girl = "smile";
    } else if (GIRL_NEUTRAL_RE.test(text)) {
     if (!(key === "K18" && line.flashbackRound === 1)) {
      state.girl = "neutral";
     }
    } else if (speaker === "青葙" && key === "pardon_return" && text.includes("吃")) {
     state.girl = "smile";
    }
   }
  }

  return state;
 }

 function createBlinkController(getActors, isActive) {
  const timers = new Map();
  let running = false;

  const schedule = (fn, ms) => {
   if (typeof setTimeout !== "function") return null;
   const t = setTimeout(fn, ms);
   if (t && typeof t.unref === "function") t.unref();
   return t;
  };

  function clearRole(role) {
   const list = timers.get(role);
   if (list) {
    for (const t of list) clearTimeout(t);
    timers.delete(role);
   }
  }

  function clearAll() {
   for (const role of Array.from(timers.keys())) clearRole(role);
  }

  function reducedMotion() {
   try {
    return !!(typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
   } catch (_) {
    return false;
   }
  }

  function triggerBlink(role) {
   if (!running || reducedMotion() || !isActive()) return;
   const el = getActors()[role];
   if (!el) return;
   const b = CONFIG.blinking;
   const list = [];
   const setBlink = on => el.classList && el.classList.toggle("blinking", on);

   setBlink(true);
   list.push(schedule(() => {
    setBlink(false);
    if (Math.random() < b.doubleBlinkProb && running && isActive()) {
     list.push(schedule(() => {
      if (!running || !isActive()) return;
      setBlink(true);
      list.push(schedule(() => {
       setBlink(false);
       queueNext(role);
      }, b.closedMs));
     }, b.doubleBlinkGapMs));
    } else {
     queueNext(role);
    }
   }, b.closedMs));
   timers.set(role, list);
  }

  function queueNext(role) {
   if (!running || reducedMotion()) return;
   clearRole(role);
   const b = CONFIG.blinking;
   const delay = b.intervalMinMs + Math.floor(Math.random() * (b.intervalMaxMs - b.intervalMinMs));
   const t = schedule(() => triggerBlink(role), delay);
   if (t) timers.set(role, [t]);
  }

  return {
   start() {
    if (running || reducedMotion()) return;
    running = true;
    queueNext("emperor");
    queueNext("girl");
   },
   stop() {
    running = false;
    clearAll();
    const actors = getActors();
    for (const role of ["emperor", "girl"]) {
     if (actors[role] && actors[role].classList && actors[role].classList.toggle) actors[role].classList.toggle("blinking", false);
    }
   }
  };
 }

 return { CONFIG, resolveAt, createBlinkController };
})();
