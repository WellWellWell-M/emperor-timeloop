// 37-04 Stage Motion & Atmosphere Engine (dual-depth cover-mapped Canvas 2D + restrained camera/actor choreography).
// Strictly respects K18 flashback silence/neutrality, anti-spoiler anchors, and prefers-reduced-motion.
globalThis.EmperorStageMotion = (() => {
 const IMG_RATIO = 16 / 9;

 const PRESETS = {
  window: {
   glows: [{ x: .875, y: .37, rx: .20, ry: .26, color: "255,240,196", baseA: .18, speed: .45 }],
   motes: {
    count: 18, frontRatio: .28,
    corridor: { x0: .91, y0: .24, x1: .62, y1: .78, halfW: .11 },
    vx: [-.012, -.004], vy: [.0025, .0085],
    r: [1.3, 2.3], color: "255,244,204", alpha: [.46, .76], life: [5.5, 10.0]
   }
  },
  dusk: {
   glows: [{ x: .875, y: .38, rx: .22, ry: .26, color: "255,192,124", baseA: .16, speed: .40 }],
   lamps: [
    { x: .498, y: .145, rCore: 0, rHalo: .26, color: "255,192,108", baseA: .12 },
    { x: .315, y: .495, rCore: 0, rHalo: .22, color: "255,184,96",  baseA: .11 }
   ],
   motes: {
    count: 14, frontRatio: .25,
    corridor: { x0: .91, y0: .26, x1: .58, y1: .80, halfW: .11 },
    vx: [-.010, -.003], vy: [.002, .007],
    r: [1.2, 2.1], color: "255,212,150", alpha: [.40, .68], life: [5.5, 10.0]
   }
  },
  lantern: {
   lamps: [
    { x: .498, y: .145, rCore: 0, rHalo: .34, color: "255,198,108", baseA: .17 },
    { x: .315, y: .495, rCore: 0, rHalo: .28, color: "255,188,96",  baseA: .15 }
   ],
   motes: {
    count: 14, frontRatio: .30,
    anchors: [
     { x: .498, y: .19, rx: .14, ry: .13 },
     { x: .315, y: .49, rx: .11, ry: .13 }
    ],
    vx: [-.005, .005], vy: [-.009, -.0025],
    r: [1.2, 2.1], color: "255,216,138", alpha: [.40, .68], life: [5.0, 9.0]
   }
  },
  garden: {
   glows: [{ x: .76, y: .16, rx: .28, ry: .24, color: "255,246,212", baseA: .15, speed: .38 }],
   water: { xMin: .720, xMax: .968, yMin: .648, yMax: .734, count: 14 },
   motes: {
    count: 12, frontRatio: .25,
    box: { xMin: .36, xMax: .94, yMin: .12, yMax: .68 },
    vx: [-.008, .006], vy: [.002, .007],
    r: [1.2, 2.0], color: "255,246,214", alpha: [.38, .64], life: [5.5, 9.5]
   },
   petals: { count: 8, frontRatio: .38, vx: [-.032, -.014], vy: [.012, .026], leafRatio: .38 }
  },
  chess: {
   lamps: [{ x: .565, y: .155, rCore: 0, rHalo: .22, color: "255,204,122", baseA: .14 }],
   water: { xMin: .230, xMax: .870, yMin: .528, yMax: .624, count: 16 },
   motes: {
    count: 16, frontRatio: .28,
    corridor: { x0: .16, y0: .18, x1: .52, y1: .76, halfW: .13 },
    vx: [.004, .011], vy: [.002, .0075],
    r: [1.25, 2.15], color: "255,242,196", alpha: [.42, .72], life: [5.5, 9.5]
   }
  },
  morrow: {
   glows: [{ x: .875, y: .35, rx: .28, ry: .34, color: "255,246,204", baseA: .24, speed: .42 }],
   motes: {
    count: 22, frontRatio: .32,
    corridor: { x0: .91, y0: .20, x1: .58, y1: .80, halfW: .13 },
    vx: [-.013, -.004], vy: [.002, .0075],
    r: [1.35, 2.45], color: "255,248,218", alpha: [.50, .82], life: [5.0, 9.0]
   }
  },
  gate: {
   glows: [{ x: .44, y: .14, rx: .34, ry: .26, color: "255,244,200", baseA: .17, speed: .36 }],
   motes: {
    count: 14, frontRatio: .30,
    box: { xMin: .12, xMax: .88, yMin: .08, yMax: .68 },
    vx: [.005, .013], vy: [-.0015, .0055],
    r: [1.25, 2.2], color: "255,245,212", alpha: [.40, .70], life: [5.5, 9.5]
   },
   petals: { count: 7, frontRatio: .42, vx: [.016, .032], vy: [.008, .020], willow: true }
  }
 };

 function resolveMotion(ctx) {
  const { chapter, line, prevLine, beat, expr, isFlashback, isDailyCard } = ctx || {};
  const empty = { preset: "none", nightBreak: false, morrowOpen: false, cam: "", posFx: "", empFx: "", girlFx: "" };
  if (!chapter || !line || isFlashback || isDailyCard) return empty;
  if (line.cue === "fall" || line.cue === "round" || line.shade === "blackout" || line.shade === "dawn-card") return empty;

  const key = chapter.key || "";
  const place = line.place || "chamber";
  const shade = line.shade || "";
  const text = line.text || "";
  const snap = line.snap || {};
  const won = !!(snap.f && snap.f.won);

  // 1) Environment preset
  let preset = "none";
  let nightBreak = false;
  let morrowOpen = false;
  if (place === "chamber") {
   if (shade === "lamplight" || shade === "night" || shade === "dark") {
    preset = "lantern";
    if (key === "K07" && line.audioMood === "ease-night") nightBreak = true;
   } else if (shade === "dusk") {
    preset = "dusk";
   } else if (key === "K17" && won) {
    preset = "morrow";
    morrowOpen = true;
   } else {
    preset = "window";
   }
  } else if (place === "garden") {
   if (shade !== "night" && shade !== "dark") preset = "garden";
  } else if (place === "chess") {
   if (shade !== "night" && shade !== "dark") preset = "chess";
  } else if (place === "street") {
   if (key === "K17" && won) preset = "gate";
  }

  // 2) Restrained camera choreography (strictly by walk route / spatial movement, NEVER by foreshadowing nouns like 夹竹桃/木槿)
  let cam = "cam-wide";
  if (expr && expr.emperor === "pain" && key !== "K11") {
   cam = "cam-intimate";
  } else if (place === "garden" && key.startsWith("walk_")) {
   const allLines = Array.isArray(chapter.lines) ? chapter.lines : null;
   const upto = allLines && typeof beat === "number" ? Math.min(beat, allLines.length - 1) : -1;
   let routeStage = 0; // 0:入园, 1:过月洞门/假山/亭子, 2:继续领路/沿池游园
   if (upto >= 0) {
    for (let i = 0; i <= upto; i++) {
     const ln = allLines[i];
     if (!ln || (ln.place || "chamber") !== "garden") continue;
     const t = ln.text || "";
     if (/穿过月洞门|绕过一座假山|到了凉亭|从这里走近/.test(t)) routeStage = Math.max(routeStage, 1);
     if (/叫她领路|沿着池边|往园子深处|顺着回廊|又往前走/.test(t)) routeStage = Math.max(routeStage, 2);
     if (/往回走|回殿|回到寝殿/.test(t)) routeStage = 0;
    }
   } else {
    if (/穿过月洞门|绕过一座假山|到了凉亭|从这里走近/.test(text)) routeStage = 1;
    else if (/叫她领路|沿着池边|往园子深处|顺着回廊|又往前走/.test(text)) routeStage = 2;
   }
   if (routeStage === 1) cam = "cam-stroll-a";
   else if (routeStage === 2) cam = "cam-stroll-b";
  } else if (place === "street" && key === "K17" && (text.includes("车帘落下") || text.includes("回宫吧") || text.includes("站在宫门") || text.includes("宫门下站了一会儿"))) {
   cam = "cam-gate-quiet";
  }

  // 3) Actor positioning & spatial distance (close / apart / scene-specific) + natural enter/exit
  let posFx = "";
  let empFx = "";
  let girlFx = "";
  const APART_RE = /退了一步|退开|往后退|垂下眼去|不再说话|别过脸|站在门边|立在远处|站得远|没再往外头瞧|竟都没怎么说话/;
  const CLOSE_RE = /凑近|压低声音|低声|俯身|擦汗|帕子|递过来|递给|接过|抓着|拉住|握住|扶着|靠过来|走近|站在榻边|凑到跟前|凑到近前|并肩|耳边|轻声/;
  const isHeavyApartKey = key === "walk_C_pardon_fail" || key === "walk_D_missed" || key === "chess_C_pardon_fail" || key === "chess_D_missed" || key === "E16-01F";

  if (key === "K17" && place === "street" && !line.duet) {
   posFx = "pos-solo-center";
  } else if (line.duet) {
   if (isHeavyApartKey || (key === "K11" && (line.audioMood === "hush" || line.audioMood === "truth") && expr && expr.girl === "cold") || APART_RE.test(text)) {
    posFx = "pos-apart";
   } else if (CLOSE_RE.test(text) || (key === "K07" && line.audioMood === "ease-night") || key === "K16" || (key === "K17" && won && place === "chamber")) {
    posFx = "pos-close";
   } else if (place === "chess") {
    posFx = "pos-chess";
   } else if (place === "garden" && key.startsWith("walk_") && (cam === "cam-stroll-a" || cam === "cam-stroll-b")) {
    posFx = "pos-stroll-lead";
   }
  }

  if (expr && expr.emperor === "pain") {
   empFx = "pain-settle";
  }

  // Natural girl entrance when transitioning into duet within the same chapter
  if (line.duet && prevLine && !prevLine.duet && prevLine.place === place) {
   girlFx = "enter-left";
  }
  // Natural girl exit at K17 carriage departure
  if (key === "K17" && place === "street" && text.includes("车帘落下")) {
   girlFx = "exit-left";
  }

  return { preset, nightBreak, morrowOpen, cam, posFx, empFx, girlFx };
 }

 function createController(getEls) {
  const rand = (a, b) => a + Math.random() * (b - a);
  const moteSprites = new Map();
  let preset = "none";
  let nightBreak = false;
  let list = [];
  let glints = [];
  let raf = 0;
  let lastTs = 0;

  function reducedMotion() {
   try {
    return !!(typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
   } catch (_) {
    return false;
   }
  }

  function getMoteSprite(color, front) {
   const key = color + (front ? ":f" : ":b");
   let c = moteSprites.get(key);
   if (c) return c;
   if (typeof document === "undefined" || !document.createElement) return null;
   c = document.createElement("canvas");
   if (!c || !c.getContext) return null;
   c.width = c.height = 64;
   const g = c.getContext("2d");
   if (!g) return null;
   const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
   if (front) {
    grad.addColorStop(0, "rgba(" + color + ",.55)");
    grad.addColorStop(.62, "rgba(" + color + ",.42)");
    grad.addColorStop(.82, "rgba(" + color + ",.16)");
    grad.addColorStop(1, "rgba(" + color + ",0)");
   } else {
    grad.addColorStop(0, "rgba(255,253,244,1)");
    grad.addColorStop(.16, "rgba(255,248,228,.92)");
    grad.addColorStop(.34, "rgba(" + color + ",.38)");
    grad.addColorStop(.62, "rgba(" + color + ",.10)");
    grad.addColorStop(1, "rgba(" + color + ",0)");
   }
   g.fillStyle = grad;
   g.fillRect(0, 0, 64, 64);
   moteSprites.set(key, c);
   return c;
  }

  function getCoverBox(w, h) {
   let drawW, drawH, offX, offY;
   if (w / h > IMG_RATIO) {
    drawW = w;
    drawH = w / IMG_RATIO;
    offX = 0;
    offY = (h - drawH) * .5;
   } else {
    drawH = h;
    drawW = h * IMG_RATIO;
    offX = (w - drawW) * .5;
    offY = 0;
   }
   return { drawW, drawH, offX, offY, scale: drawH / 1080 };
  }

  function resizeOne(cv, ctx, w, h, dpr) {
   const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
   if (cv.width !== pw || cv.height !== ph) {
    cv.width = pw;
    cv.height = ph;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
   }
  }

  function spawnMote(m, preAge) {
   const front = Math.random() < (m.frontRatio || 0);
   let ix, iy;
   if (front) {
    ix = Math.random() < .5 ? rand(.02, .22) : rand(.78, .98);
    iy = rand(.08, .62);
   } else if (m.corridor) {
    const c = m.corridor;
    const u = rand(0, 1);
    const bx = c.x0 + (c.x1 - c.x0) * u;
    const by = c.y0 + (c.y1 - c.y0) * u;
    const spread = (Math.random() + Math.random() - 1) * c.halfW;
    ix = bx + spread;
    iy = by + (Math.random() - .5) * c.halfW * .85;
   } else if (m.anchors) {
    const an = m.anchors[Math.floor(Math.random() * m.anchors.length)];
    const ang = rand(0, Math.PI * 2);
    const dist = Math.sqrt(Math.random());
    ix = an.x + Math.cos(ang) * an.rx * dist;
    iy = an.y + Math.sin(ang) * an.ry * dist;
   } else {
    ix = rand(m.box.xMin, m.box.xMax);
    iy = rand(m.box.yMin, m.box.yMax);
   }
   const life = rand(m.life[0], m.life[1]);
   const depth = front ? rand(2.2, 3.4) : rand(.72, 1.08);
   return {
    kind: "mote", front, ix, iy,
    vx: rand(m.vx[0], m.vx[1]) * Math.min(depth, 1.7),
    vy: rand(m.vy[0], m.vy[1]) * Math.min(depth, 1.7),
    r: rand(m.r[0], m.r[1]) * depth,
    a: rand(m.alpha[0], m.alpha[1]) * (front ? .34 : 1),
    color: m.color,
    age: preAge ? rand(0, life) : 0,
    life,
    phase: rand(0, Math.PI * 2),
    sway: rand(.45, 1.0),
    twinkle: rand(.7, 1.45)
   };
  }

  function spawnPetal(pt, preAge) {
   const front = Math.random() < (pt.frontRatio || .35);
   const fromRight = pt.vx[0] < 0;
   const isLeaf = pt.willow || Math.random() < (pt.leafRatio ?? .38);
   const depth = front ? rand(1.12, 1.45) : rand(.68, .96);
   const life = rand(8.5, 13.5);
   let ix, iy;
   if (preAge) {
    ix = rand(.10, .92);
    iy = rand(.06, .74);
   } else if (fromRight) {
    ix = Math.random() < .62 ? rand(.40, .98) : rand(.96, 1.03);
    iy = ix > .96 ? rand(.04, .52) : rand(-.04, .06);
   } else {
    ix = Math.random() < .62 ? rand(.02, .60) : rand(-.03, .04);
    iy = ix < .04 ? rand(.04, .50) : rand(-.04, .06);
   }
   return {
    kind: "petal", front, isLeaf, depth, ix, iy,
    vx: rand(pt.vx[0], pt.vx[1]) * depth,
    vy: rand(pt.vy[0], pt.vy[1]) * depth,
    r: (isLeaf ? rand(5.2, 7.6) : rand(4.2, 6.2)) * depth,
    a: (isLeaf ? rand(.52, .78) : rand(.58, .86)) * (front ? .88 : 1),
    color: isLeaf ? (Math.random() < .5 ? "166,196,138" : "190,208,150") : "255,248,236",
    shade: isLeaf ? "108,138,88" : "226,204,178",
    age: preAge ? rand(0, life * .85) : 0,
    life,
    phase: rand(0, Math.PI * 2),
    rot: rand(0, Math.PI * 2),
    spin: rand(-.85, .85),
    flutter: rand(1.2, 2.3)
   };
  }

  function drawSoftGlow(pCtx, g, box, w, h, t, idx) {
   const cx = box.offX + g.x * box.drawW;
   const cy = box.offY + g.y * box.drawH;
   const rx = g.rx * box.drawW;
   const ry = g.ry * box.drawH;
   if (cx + rx < 0 || cx - rx > w || cy + ry < 0 || cy - ry > h) return;
   const breathe = .84 + .16 * Math.sin(t * (g.speed || .45) + idx * 1.7);
   const a = g.baseA * breathe;
   pCtx.save();
   pCtx.globalCompositeOperation = "screen";
   pCtx.translate(cx, cy);
   pCtx.scale(rx, ry);
   const grad = pCtx.createRadialGradient(0, 0, 0, 0, 0, 1);
   grad.addColorStop(0, "rgba(" + g.color + "," + a.toFixed(3) + ")");
   grad.addColorStop(.5, "rgba(" + g.color + "," + (a * .38).toFixed(3) + ")");
   grad.addColorStop(1, "rgba(" + g.color + ",0)");
   pCtx.fillStyle = grad;
   pCtx.beginPath();
   pCtx.arc(0, 0, 1, 0, Math.PI * 2);
   pCtx.fill();
   pCtx.restore();
  }

  function drawLamp(pCtx, lamp, box, w, h, t, idx) {
   const cx = box.offX + lamp.x * box.drawW;
   const cy = box.offY + lamp.y * box.drawH;
   const r2 = lamp.rHalo * box.drawH;
   if (cx + r2 < 0 || cx - r2 > w || cy + r2 < 0 || cy - r2 > h) return;
   const flicker = .88 + .065 * Math.sin(t * 1.65 + idx * 2.1) + .035 * Math.sin(t * 3.8 + idx * .9) + .020 * Math.sin(t * 6.8 + idx);
   const rOuter = r2 * (.97 + .04 * flicker);
   const a = lamp.baseA * flicker;
   pCtx.save();
   pCtx.globalCompositeOperation = "screen";
   const g2 = pCtx.createRadialGradient(cx, cy, 0, cx, cy, rOuter);
   g2.addColorStop(0, "rgba(" + lamp.color + "," + (a * .82).toFixed(3) + ")");
   g2.addColorStop(.40, "rgba(" + lamp.color + "," + (a * .28).toFixed(3) + ")");
   g2.addColorStop(1, "rgba(" + lamp.color + ",0)");
   pCtx.fillStyle = g2;
   pCtx.beginPath();
   pCtx.arc(cx, cy, rOuter, 0, Math.PI * 2);
   pCtx.fill();
   pCtx.restore();
  }

  function tick(ts) {
   raf = 0;
   const cfg = PRESETS[preset];
   if (!cfg || reducedMotion()) return;
   const { stage, back, front } = getEls();
   if (!stage || !back || !front || !back.getContext || !front.getContext) return;
   const pCtx = back.getContext("2d");
   const fCtx = front.getContext("2d");
   if (!pCtx || !fCtx) return;

   const dt = lastTs ? Math.min(.05, Math.max(.001, (ts - lastTs) * .001)) : (1 / 60);
   lastTs = ts;
   const rect = stage.getBoundingClientRect ? stage.getBoundingClientRect() : { width: 1280, height: 720 };
   const dpr = Math.min((typeof window !== "undefined" && window.devicePixelRatio) || 1, 2);
   const w = Math.max(1, Math.round(rect.width || 1280));
   const h = Math.max(1, Math.round(rect.height || 720));
   resizeOne(back, pCtx, w, h, dpr);
   resizeOne(front, fCtx, w, h, dpr);

   const box = getCoverBox(w, h);
   pCtx.clearRect(0, 0, w, h);
   fCtx.clearRect(0, 0, w, h);
   const t = ts * .001;

   if (cfg.glows) {
    for (let i = 0; i < cfg.glows.length; i++) drawSoftGlow(pCtx, cfg.glows[i], box, w, h, t, i);
   }
   if (cfg.lamps) {
    for (let i = 0; i < cfg.lamps.length; i++) drawLamp(pCtx, cfg.lamps[i], box, w, h, t, i);
   }
   if (preset === "lantern" && nightBreak) {
    drawSoftGlow(pCtx, { x: .875, y: .37, rx: .14, ry: .21, color: "152,198,248", baseA: .18, speed: .34 }, box, w, h, t, 7);
   }
   if (glints.length) {
    pCtx.save();
    pCtx.globalCompositeOperation = "screen";
    for (let i = 0; i < glints.length; i++) {
     const g = glints[i];
     const gx = box.offX + g.ix * box.drawW;
     const gy = box.offY + g.iy * box.drawH;
     if (gx < -28 || gx > w + 28 || gy < -10 || gy > h + 10) continue;
     const s = Math.max(0, Math.sin(t * g.speed + g.phase));
     if (s < .18) continue;
     const half = g.len * box.scale * (.45 + .55 * s);
     const grad = pCtx.createLinearGradient(gx - half, gy, gx + half, gy);
     grad.addColorStop(0, "rgba(255,248,224,0)");
     grad.addColorStop(.5, "rgba(255,250,228," + (s * s * .54).toFixed(3) + ")");
     grad.addColorStop(1, "rgba(255,248,224,0)");
     pCtx.strokeStyle = grad;
     pCtx.lineWidth = Math.max(1.2, 1.55 * box.scale);
     pCtx.beginPath();
     pCtx.moveTo(gx - half, gy);
     pCtx.lineTo(gx + half, gy);
     pCtx.stroke();
    }
    pCtx.restore();
   }

   for (let i = 0; i < list.length; i++) {
    const p = list[i];
    p.age += dt;
    if (p.age >= p.life) {
     list[i] = p.kind === "petal" ? spawnPetal(cfg.petals, false) : spawnMote(cfg.motes, false);
     continue;
    }
    const env = Math.min(1, Math.sin((p.age / p.life) * Math.PI) * 1.45);
    const ctx = p.front ? fCtx : pCtx;

    if (p.kind === "petal") {
     p.ix += (p.vx + Math.sin(t * .8 + p.phase) * .0055) * dt;
     p.iy += (p.vy + Math.cos(t * .65 + p.phase) * .0026) * dt;
     p.rot += p.spin * dt;
     const px = box.offX + p.ix * box.drawW;
     const py = box.offY + p.iy * box.drawH;
     if (px < -36 || px > w + 36 || py > h + 36) {
      list[i] = spawnPetal(cfg.petals, false);
      continue;
     }
     const rr = p.r * Math.max(.82, box.scale);
     const alpha = p.a * env;
     const scaleY = .32 + .68 * Math.abs(Math.sin(t * p.flutter + p.phase));
     ctx.save();
     ctx.translate(px, py);
     ctx.rotate(p.rot);
     ctx.scale(1, scaleY);
     const g = ctx.createLinearGradient(-rr, -rr * .4, rr, rr * .4);
     g.addColorStop(0, "rgba(" + p.color + "," + alpha.toFixed(3) + ")");
     g.addColorStop(1, "rgba(" + p.shade + "," + (alpha * .85).toFixed(3) + ")");
     ctx.fillStyle = g;
     ctx.beginPath();
     if (p.isLeaf) {
      ctx.moveTo(-rr * 1.2, 0);
      ctx.quadraticCurveTo(0, -rr * .42, rr * 1.2, 0);
      ctx.quadraticCurveTo(0, rr * .42, -rr * 1.2, 0);
     } else {
      ctx.moveTo(-rr * .9, 0);
      ctx.bezierCurveTo(-rr * .5, -rr * .74, rr * .66, -rr * .66, rr * .92, -rr * .12);
      ctx.quadraticCurveTo(rr * .58, 0, rr * .92, rr * .16);
      ctx.bezierCurveTo(rr * .62, rr * .68, -rr * .5, rr * .70, -rr * .9, 0);
     }
     ctx.fill();
     if (p.isLeaf) {
      ctx.strokeStyle = "rgba(" + p.shade + "," + (alpha * .45).toFixed(3) + ")";
      ctx.lineWidth = .7;
      ctx.beginPath();
      ctx.moveTo(-rr * .85, 0);
      ctx.lineTo(rr * .85, 0);
      ctx.stroke();
     }
     ctx.restore();
    } else {
     p.ix += (p.vx + Math.sin(t * p.sway + p.phase) * .0022) * dt;
     p.iy += (p.vy + Math.cos(t * p.sway * .8 + p.phase) * .0016) * dt;
     const px = box.offX + p.ix * box.drawW;
     const py = box.offY + p.iy * box.drawH;
     if (px < -16 || px > w + 16 || py < -16 || py > h + 16) continue;
     const pulse = .86 + .14 * Math.sin(t * p.twinkle + p.phase);
     const alpha = p.a * env * pulse;
     if (alpha < .02) continue;
     const rr = p.r * Math.max(.9, box.scale);
     const spr = getMoteSprite(p.color, p.front);
     if (!spr) continue;
     const size = rr * (p.front ? 2.4 : 3.2);
     ctx.save();
     ctx.globalCompositeOperation = "screen";
     ctx.globalAlpha = Math.min(.95, alpha);
     ctx.drawImage(spr, px - size, py - size, size * 2, size * 2);
     ctx.restore();
    }
   }

   if (typeof requestAnimationFrame === "function") {
    raf = requestAnimationFrame(tick);
   }
  }

  function stop() {
   preset = "none";
   nightBreak = false;
   lastTs = 0;
   if (raf && typeof cancelAnimationFrame === "function") {
    cancelAnimationFrame(raf);
   }
   raf = 0;
   const { back, front } = getEls();
   if (back) {
    if (back.classList && back.classList.toggle) back.classList.toggle("on", false);
    const c = back.getContext && back.getContext("2d");
    if (c) c.clearRect(0, 0, back.width || 0, back.height || 0);
   }
   if (front) {
    if (front.classList && front.classList.toggle) front.classList.toggle("on", false);
    const c = front.getContext && front.getContext("2d");
    if (c) c.clearRect(0, 0, front.width || 0, front.height || 0);
   }
  }

  function sync(nextPreset, nextNightBreak) {
   nightBreak = !!nextNightBreak;
   if (!nextPreset || !PRESETS[nextPreset] || reducedMotion() || typeof requestAnimationFrame !== "function") {
    stop();
    return;
   }
   const { back, front } = getEls();
   if (!back || !front || !back.getContext || !front.getContext) return;
   if (preset !== nextPreset) {
    preset = nextPreset;
    lastTs = 0;
    const cfg = PRESETS[nextPreset];
    list = [];
    if (cfg.motes) {
     for (let i = 0; i < cfg.motes.count; i++) list.push(spawnMote(cfg.motes, true));
    }
    if (cfg.petals) {
     for (let i = 0; i < cfg.petals.count; i++) list.push(spawnPetal(cfg.petals, true));
    }
    glints = cfg.water ? Array.from({ length: cfg.water.count }, () => ({
     ix: rand(cfg.water.xMin, cfg.water.xMax),
     iy: rand(cfg.water.yMin, cfg.water.yMax),
     len: rand(10, 24),
     phase: rand(0, Math.PI * 2),
     speed: rand(.9, 1.85)
    })) : [];
   }
   if (back.classList && back.classList.toggle) back.classList.toggle("on", true);
   if (front.classList && front.classList.toggle) front.classList.toggle("on", true);
   if (!raf) raf = requestAnimationFrame(tick);
  }

  return { sync, stop };
 }

 return { PRESETS, resolveMotion, createController };
})();
