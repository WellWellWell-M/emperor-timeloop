// Independent key-node expression direction & live-sprite blinking controller.
// Purely reads compiled chapter/line data without modifying docs/18 prose.
// Strict policy: default to neutral; smile NEVER persists across beats and only
// fires when the current line explicitly depicts that character smiling/rejoicing.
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
 // Never default a chapter to "smile".
 const CHAPTER_DEFAULTS = {
  "K18": { emperor: "neutral", girl: "cold" }
 };

 // Strictly present-tense active illness onset (never past-tense/hypothetical talk about "病发")
 const PAIN_START_RE = /胸腹间忽然|胸腹间狠狠一疼|胸腹间便又疼|胸腹间那股熟悉的疼痛还是来了|胸腹间那阵疼痛还是来了|那阵疼痛便又上来|那阵疼痛便又回来|那股疼痛依旧及时地来了|那股疼痛又来|腹中忽然一阵剧痛|脸色煞白，扶着榻沿|眼前一黑|喘不过气|喉间发紧/;
 const PAIN_EASE_RE = /身上也不疼了|疼痛终于渐渐缓了下去|缓了过来|熬过去了|终于睡过去|再睁开眼睛时，天已蒙蒙亮了|气息平稳|不再疼了/;

 // Explicit, current-beat-only smile triggers (never loose nouns like 栗子/甜汤, never sticky)
 const ZHAO_SMILE_BEAT_RE = /你笑着|你也跟着笑了一声|你也笑了|你笑了一声|你笑了笑|你忍不住笑了起来|竟没忍住笑了一声|心中顿时大喜|你还颇有些得意/;
 const GIRL_SMILE_BEAT_RE = /她笑了起来|她笑了笑|她笑着|她嘴角微微弯了弯|脸上的笑还没来得及收住|笑着转身/;

 // Explicit, current-beat-only triggers for Zhao Heng's additional expressions (non-sticky, never override pain/smile)
 const ZHAO_SHOCK_BEAT_RE = /心里忽然一沉|你一怔|你怔了怔|你猛地|竟真记得|当真记得|你也记得|才想起自己当真|竟然就是|已过午时|人没能救下来|已经行刑|荒唐的念头/;
 const ZHAO_ANGRY_BEAT_RE = /陛下息怒|沉了脸|冷声|岂有此理|吵得你头疼|怎会如此迟缓|怎么还没送到|为何拖到此时/;
 const ZHAO_PENSIVE_BEAT_RE = /你皱了皱眉|你微微蹙眉|你略一沉吟|你低头想着|你心下疑窦|却觉得不大对劲|总觉得哪里不对|莫不是|莫非|看来这病|这几日你也曾疑心|你没说话，只是|静静想着|思索片刻|若有所思|怪味/;

 // Explicit solemn/cold triggers for Qingxiang (strictly grim/guarded moments)
 const GIRL_COLD_RE = /听说已过午时，她便不再说话了|听到这里，她便没再往外头瞧|赦书去得迟了，人没能救下来|将她跟前那个空碗盛满了饭|两个人竟都没怎么说话|神色冷了下来|垂下眼去，不再说话/;
 const GIRL_NEUTRAL_RE = /她点了点头|敛衽行礼|神色平静|站在一旁候着/;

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

   // Smiles never carry over from a previous beat
   if (state.emperor === "smile") state.emperor = "neutral";
   if (state.girl === "smile") state.girl = "neutral";

   // K18 round 2 morning: Qingxiang returns from cold Round-1 resolve to calm neutral disguise
   if (key === "K18" && line.flashbackRound === 2) {
    state.girl = "neutral";
    state.emperor = "neutral";
   }

   // K11 identity reveal: solemn guarded tension from "我父亲" until she offers to ask him; never smile
   if (key === "K11") {
    if (text.includes("陛下若准许，我想去问问他") || text.includes("你点了点头")) {
     state.girl = "neutral";
    } else if (text.includes("我父亲") || text.includes("周怀仁")) {
     state.girl = "cold";
     state.emperor = "neutral";
    }
   }

   // Zhao Heng pain easing / waking reset (checked before onset so wake & easing always clear pain)
   if (line.cue === "wake" || PAIN_EASE_RE.test(text)) {
    if (state.emperor === "pain") state.emperor = "neutral";
   } else if ((line.cue === "fall" && text !== "终" && text !== "剧终") || PAIN_START_RE.test(text)) {
    state.emperor = "pain";
   }

   // Persistent cold/neutral transitions for Qingxiang (ignore roommate lines)
   if (!line.isRoommate) {
    if (GIRL_COLD_RE.test(text)) {
     state.girl = "cold";
    } else if (GIRL_NEUTRAL_RE.test(text)) {
     if (!(key === "K18" && line.flashbackRound === 1) && key !== "K11") {
      state.girl = "neutral";
     }
    }
   }

   // Current-beat-only expression checks (evaluated only on the final target beat i === end)
   if (i === end) {
    if (key !== "K11" && !(key === "K18" && line.flashbackRound === 1)) {
     if (key === "K17" && text.includes("八月初九")) {
      state.emperor = "smile";
      state.girl = "smile";
     } else {
      if (state.emperor !== "pain" && ZHAO_SMILE_BEAT_RE.test(text)) {
       state.emperor = "smile";
      }
      if (!line.isRoommate && state.emperor !== "pain" && state.girl !== "cold" && GIRL_SMILE_BEAT_RE.test(text)) {
       state.girl = "smile";
      }
     }
    }
    // Zhao Heng's non-sticky pensive / angry / shock expressions (never override pain or smile)
    if (state.emperor === "neutral") {
     if ((key === "K11" && (text.includes("我父亲") || text.includes("周怀仁"))) || ZHAO_SHOCK_BEAT_RE.test(text)) {
      state.emperor = "shock";
     } else if (ZHAO_ANGRY_BEAT_RE.test(text)) {
      state.emperor = "angry";
     } else if (ZHAO_PENSIVE_BEAT_RE.test(text)) {
      state.emperor = "pensive";
     }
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

 // Soft silk-chain accessory motion controller for Zhao Heng's 8 open-air crown pearls
 // and Qingxiang's 4 open-air hairpin tassels/earrings.
 const ACCESSORY_RIGS = {
  emperor: {
   width: 900, height: 1200,
   items: [
    { file: "assets/stage/live/rig/zhao_pearl_l_0.webp", x: 325, y: 110, w: 19, h: 137, pivotX: 334, pivotY: 115, length: 127 },
    { file: "assets/stage/live/rig/zhao_pearl_l_1.webp", x: 337, y: 107, w: 19, h: 138, pivotX: 346, pivotY: 112, length: 128 },
    { file: "assets/stage/live/rig/zhao_pearl_l_2.webp", x: 348, y: 103, w: 23, h: 144, pivotX: 359, pivotY: 108, length: 134 },
    { file: "assets/stage/live/rig/zhao_pearl_r_0.webp", x: 554, y: 162, w: 18, h: 126, pivotX: 563, pivotY: 167, length: 116 },
    { file: "assets/stage/live/rig/zhao_pearl_r_1.webp", x: 565, y: 160, w: 18, h: 126, pivotX: 574, pivotY: 164, length: 117 },
    { file: "assets/stage/live/rig/zhao_pearl_r_2.webp", x: 576, y: 158, w: 18, h: 126, pivotX: 585, pivotY: 162, length: 117 },
    { file: "assets/stage/live/rig/zhao_pearl_r_3.webp", x: 588, y: 155, w: 18, h: 127, pivotX: 597, pivotY: 160, length: 117 },
    { file: "assets/stage/live/rig/zhao_pearl_r_4.webp", x: 600, y: 153, w: 18, h: 125, pivotX: 609, pivotY: 157, length: 116 }
   ]
  },
  girl: {
   width: 648, height: 864,
   items: [
    { file: "assets/stage/live/rig/qing_tassel_l.webp", x: 214, y: 182, w: 22, h: 64, pivotX: 224, pivotY: 186, length: 56 },
    { file: "assets/stage/live/rig/qing_tassel_r.webp", x: 404, y: 182, w: 22, h: 62, pivotX: 413, pivotY: 186, length: 54 },
    { file: "assets/stage/live/rig/qing_earring_r.webp", x: 365, y: 262, w: 23, h: 54, pivotX: 375, pivotY: 266, length: 46 }
   ]
  }
 };

 function createAccessoryController(getCanvases) {
  let running = false;
  let rafId = null;
  let loaded = false;
  let lastNow = 0;
  let t0 = 0;

  const rigs = {};
  for (const role of ["emperor", "girl"]) {
   rigs[role] = ACCESSORY_RIGS[role].items.map((meta, i) => ({
    meta,
    img: null,
    ready: false,
    angle: 0,
    vel: 0,
    tipAngle: 0,
    tipVel: 0,
    phase: i * 0.68
   }));
  }

  function reducedMotion() {
   try {
    return !!(typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
   } catch (_) {
    return false;
   }
  }

  function ensureLoaded() {
   if (loaded || typeof Image !== "function") return;
   loaded = true;
   for (const role of ["emperor", "girl"]) {
    for (const item of rigs[role]) {
     const img = new Image();
     img.onload = () => {
      item.img = img;
      item.ready = true;
      if (!running || reducedMotion()) drawStatic();
     };
     img.src = item.meta.file;
    }
   }
  }

  function drawRole(role, canvas, staticOnly) {
   if (!canvas || typeof canvas.getContext !== "function") return;
   const ctx = canvas.getContext("2d");
   if (!ctx) return;
   const spec = ACCESSORY_RIGS[role];
   ctx.clearRect(0, 0, spec.width, spec.height);
   const SLICES = 10;
   for (const item of rigs[role]) {
    if (!item.ready || !item.img) continue;
    const m = item.meta;
    if (staticOnly) {
     ctx.drawImage(item.img, m.x, m.y, m.w, m.h);
     continue;
    }
    const baseA = item.angle;
    const lagA = item.tipAngle - baseA;
    const sliceH = m.h / SLICES;
    for (let s = 0; s < SLICES; s++) {
     const sy = s * sliceH;
     const u = Math.max(0, (m.y + sy + sliceH * 0.5 - m.pivotY) / Math.max(1, m.length));
     const dx = Math.sin(baseA) * m.length * u + Math.sin(lagA) * m.length * (u * u * 0.8);
     const dy = (Math.cos(baseA) - 1) * m.length * u * 0.35;
     ctx.drawImage(item.img, 0, sy, m.w, sliceH + 0.8, m.x + dx, m.y + sy + dy, m.w, sliceH + 0.8);
    }
   }
  }

  function drawStatic() {
   const canvases = getCanvases();
   drawRole("emperor", canvases.emperor, true);
   drawRole("girl", canvases.girl, true);
  }

  function frame(now) {
   if (!running) return;
   const dt = lastNow ? Math.min(0.033, Math.max(0.001, (now - lastNow) / 1000)) : 0.016;
   lastNow = now;
   const t = (now - t0) / 1000;
   const env = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 0.52 - 0.6));

   for (const role of ["emperor", "girl"]) {
    const maxA = role === "emperor" ? 0.13 : 0.11;
    for (const item of rigs[role]) {
     const wave = (Math.sin(t * 1.48 + item.phase) * 0.034 + Math.sin(t * 2.45 + item.phase * 1.5) * 0.011) * env;
     const acc = -15 * (item.angle - wave) - 2.8 * item.vel;
     item.vel += acc * dt;
     item.angle += item.vel * dt;
     if (item.angle > maxA) { item.angle = maxA; item.vel *= -0.25; }
     if (item.angle < -maxA) { item.angle = -maxA; item.vel *= -0.25; }

     const tipAcc = -18 * (item.tipAngle - item.angle) - 3.0 * item.tipVel;
     item.tipVel += tipAcc * dt;
     item.tipAngle += item.tipVel * dt;
    }
   }

   const canvases = getCanvases();
   drawRole("emperor", canvases.emperor, false);
   drawRole("girl", canvases.girl, false);
   if (typeof requestAnimationFrame === "function") {
    rafId = requestAnimationFrame(frame);
   }
  }

  return {
   start() {
    ensureLoaded();
    if (reducedMotion()) {
     drawStatic();
     return;
    }
    if (running) return;
    running = true;
    t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    lastNow = t0;
    if (typeof requestAnimationFrame === "function") {
     rafId = requestAnimationFrame(frame);
    }
   },
   stop() {
    running = false;
    if (rafId !== null && typeof cancelAnimationFrame === "function") {
     cancelAnimationFrame(rafId);
    }
    rafId = null;
    drawStatic();
   }
  };
 }

 return { CONFIG, resolveAt, createBlinkController, createAccessoryController };
})();
