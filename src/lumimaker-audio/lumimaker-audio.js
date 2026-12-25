// 由音频技能 install 生成。中间 TUNING 块里的音量、淡入淡出、留白、单个音频音量（cueVolume）可以改，重跑 install 会保留；
// 曲目和场景由 LumiMaker_Workspace/音频/配乐设计.json 决定，不要在这里手改。
(function () {
var TUNING = /*TUNING*/{
  "volumes": {
    "bgm": 0.45,
    "bgs": 0.7,
    "me": 0.6,
    "se": 0.55
  },
  "fade": {
    "bgmOut": 1.2,
    "bgmIn": 1.6,
    "bgs": 2.5
  },
  "duck": {
    "to": 0.3,
    "attack": 0.15,
    "release": 0.8
  },
  "bgsGap": {
    "on": [
      40,
      90
    ],
    "off": [
      15,
      40
    ]
  },
  "seThrottleMs": 70,
  "seMaxVoices": 6,
  "cueVolume": {}
}/*END*/;
/* lumimaker-audio 播放核心：BGM / BGS / ME / SE 四条声道互不影响。
 * 由 install 拼成 index.js（模块）或 lumimaker-audio.js（普通脚本），不要手改这一份；数值改 audio.config.js。
 * 兼容下限 Chrome 66 / iOS 12：不用 ?. ?? 和 class 字段。 */
function createLumimakerAudio(CONFIG) {
  var W = typeof window !== 'undefined' ? window : null;
  var AC = W && (W.AudioContext || W.webkitAudioContext);
  var ctx = null;
  var buses = {};
  var duck = null;
  var duckLevel = 1;
  var enabled = CONFIG.enabled !== false;
  var unlocked = false;
  var hidden = false;
  var want = { bgm: null, bgs: null };
  var playing = { bgm: { slot: null, cue: null }, bgs: { slot: null, cue: null } };
  var curScene = null;
  var slots = { bgm: [], bgs: [] };
  var bufs = {};
  var lastSe = {};
  var voices = 0;
  var meSrc = null;
  var activeSe = [];
  var activeAudio = [];
  var stopSeq = 0;
  var warned = {};
  var SILENT = silentWav();

  function warn(msg) {
    if (warned[msg]) return;
    warned[msg] = 1;
    if (W && W.console) W.console.warn('[lumimaker-audio] ' + msg);
  }
  function rand(r) {
    return r[0] + Math.random() * (r[1] - r[0]);
  }
  function vol(ch) {
    var v = CONFIG.volumes && CONFIG.volumes[ch];
    return typeof v === 'number' ? v : 1;
  }

  function silentWav() {
    var n = 400;
    var buf = new Uint8Array(44 + n);
    var dv = new DataView(buf.buffer);
    function str(o, s) { for (var i = 0; i < s.length; i++) buf[o + i] = s.charCodeAt(i); }
    str(0, 'RIFF'); dv.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true);
    str(36, 'data'); dv.setUint32(40, n, true);
    for (var i = 0; i < n; i++) buf[44 + i] = 128;
    var s = '';
    for (var j = 0; j < buf.length; j++) s += String.fromCharCode(buf[j]);
    return 'data:audio/wav;base64,' + (W && W.btoa ? W.btoa(s) : '');
  }

  // ---------- 声道总线 ----------
  function setupCtx() {
    if (ctx || !AC) return;
    try {
      ctx = new AC();
    } catch (e) {
      ctx = null;
      return;
    }
    duck = ctx.createGain();
    duck.connect(ctx.destination);
    ['bgm', 'bgs', 'me', 'se'].forEach(function (ch) {
      var g = ctx.createGain();
      g.gain.value = vol(ch);
      g.connect(ch === 'bgm' || ch === 'bgs' ? duck : ctx.destination);
      buses[ch] = g;
    });
  }

  // ---------- 长音（BGM / BGS）：每条声道两个可复用的播放器，交叉淡入淡出 ----------
  function makeSlot(ch) {
    var el = W ? new W.Audio() : null;
    if (el) {
      el.preload = 'auto';
      try { el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', ''); } catch (e) { /* 忽略 */ }
    }
    return { ch: ch, el: el, node: null, gain: null, level: 0, cueVol: 1, cue: null, list: [], idx: 0, fadeT: null, gapT: null, gapOff: false, busy: false };
  }
  function ensureSlots() {
    if (slots.bgm.length || !W) return;
    slots.bgm = [makeSlot('bgm'), makeSlot('bgm')];
    slots.bgs = [makeSlot('bgs'), makeSlot('bgs')];
  }
  function connect(s) {
    if (!ctx || s.node || !s.el) return;
    try {
      s.node = ctx.createMediaElementSource(s.el);
      s.gain = ctx.createGain();
      s.gain.gain.value = 0;
      s.node.connect(s.gain);
      s.gain.connect(buses[s.ch]);
    } catch (e) {
      s.node = null;
      s.gain = null;
    }
  }
  function elVolume(s) {
    if (!s.el) return;
    var v = s.gain ? 1 : Math.max(0, Math.min(1, s.level * s.cueVol * vol(s.ch) * duckLevel));
    try { s.el.volume = v; } catch (e) { /* iOS 上只读 */ }
  }
  function fadeTo(s, to, sec, done) {
    clearTimeout(s.fadeT);
    s.level = to;
    if (s.gain && ctx) {
      var t = ctx.currentTime;
      var g = s.gain.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(to * s.cueVol, t + Math.max(0.02, sec));
    } else elVolume(s);
    if (done) s.fadeT = setTimeout(done, Math.max(0.02, sec) * 1000 + 40);
  }
  function play(s) {
    if (!s.el) return;
    var p = s.el.play();
    if (p && p.catch) p.catch(function () { s.blocked = true; });
  }
  function stopSlot(s) {
    clearTimeout(s.fadeT);
    clearTimeout(s.gapT);
    s.cue = null;
    s.busy = false;
    s.gapOff = false;
    if (s.el) {
      s.el.onended = null;
      try { s.el.pause(); } catch (e) { /* 忽略 */ }
    }
    if (s.gain && ctx) {
      s.gain.gain.cancelScheduledValues(ctx.currentTime);
      s.gain.gain.value = 0;
    }
    s.level = 0;
  }
  function startSlot(s, q, cueId) {
    connect(s);
    s.cue = cueId;
    s.busy = true;
    s.list = q.files || [];
    s.idx = 0;
    s.cueVol = typeof q.volume === 'number' ? q.volume : 1;
    s.level = 0;
    if (s.gain && ctx) s.gain.gain.value = 0;
    elVolume(s);
    s.el.loop = s.list.length === 1;
    s.el.onended = function () {
      if (s.cue !== cueId || s.list.length < 2) return;
      s.idx = (s.idx + 1) % s.list.length;
      s.el.src = s.list[s.idx];
      play(s);
    };
    s.el.src = s.list[0];
    play(s);
  }
  function freeSlot(kind) {
    var cur = playing[kind].slot;
    var pool = slots[kind];
    var s = pool[0] === cur ? pool[1] : pool[0];
    if (s.busy) stopSlot(s);
    return s;
  }
  function switchLoop(kind, cueId) {
    var f = CONFIG.fade || {};
    var p = playing[kind];
    if (p.slot) {
      var old = p.slot;
      old.cue = null;
      fadeTo(old, 0, kind === 'bgm' ? (f.bgmOut || 1.2) : (f.bgs || 2.5), function () { stopSlot(old); });
    }
    playing[kind] = { slot: null, cue: cueId };
    if (!cueId) return;
    var q = CONFIG.cues[cueId];
    if (!q || !q.files || !q.files.length) {
      warn('没有这个音频：' + cueId);
      return;
    }
    var s = freeSlot(kind);
    startSlot(s, q, cueId);
    fadeTo(s, 1, kind === 'bgm' ? (f.bgmIn || 1.6) : (f.bgs || 2.5));
    playing[kind].slot = s;
    if (kind === 'bgs') scheduleGap(s, q, cueId);
  }
  // 环境音有起伏、有留白：放一阵，淡出歇一阵，再换个音量淡入
  function scheduleGap(s, q, cueId) {
    clearTimeout(s.gapT);
    var g = CONFIG.bgsGap;
    if (!g || q.gap === false) return;
    var fade = (CONFIG.fade && CONFIG.fade.bgs) || 2.5;
    s.gapT = setTimeout(function () {
      if (playing.bgs.slot !== s || s.cue !== cueId) return;
      fadeTo(s, 0, fade * 1.5, function () {
        if (playing.bgs.slot !== s || s.cue !== cueId) return;
        s.gapOff = true;
        try { s.el.pause(); } catch (e) { /* 忽略 */ }
        s.gapT = setTimeout(function () {
          if (playing.bgs.slot !== s || s.cue !== cueId) return;
          s.gapOff = false;
          if (!enabled || hidden) return;
          play(s);
          fadeTo(s, 0.65 + Math.random() * 0.35, fade * 1.5);
          scheduleGap(s, q, cueId);
        }, rand(g.off || [15, 40]) * 1000);
      });
    }, rand(g.on || [40, 90]) * 1000);
  }

  function apply() {
    if (!unlocked || !enabled || hidden) return;
    ensureSlots();
    ['bgm', 'bgs'].forEach(function (kind) {
      if (want[kind] !== playing[kind].cue) switchLoop(kind, want[kind]);
      else {
        var s = playing[kind].slot;
        if (s && s.el && s.el.paused && !s.gapOff) play(s);
      }
    });
  }
  function stopLoops() {
    ['bgm', 'bgs'].forEach(function (kind) {
      var s = playing[kind].slot;
      if (s) fadeTo(s, 0, 0.4, (function (x) { return function () { stopSlot(x); }; })(s));
      playing[kind] = { slot: null, cue: null };
    });
  }

  // ---------- 短音（ME / SE）：解码成缓冲再播 ----------
  function loadBuf(url, cb) {
    var rec = bufs[url];
    if (rec) {
      if (rec.buf) cb(rec.buf);
      else if (!rec.failed) rec.cbs.push(cb);
      return;
    }
    rec = bufs[url] = { buf: null, cbs: [cb], failed: false };
    function fail() {
      rec.failed = true;
      rec.cbs = [];
      warn('音频加载失败：' + url);
    }
    try {
      var x = new XMLHttpRequest();
      x.open('GET', url, true);
      x.responseType = 'arraybuffer';
      x.onload = function () {
        if (x.status >= 400) return fail();
        try {
          ctx.decodeAudioData(x.response, function (b) {
            rec.buf = b;
            var list = rec.cbs;
            rec.cbs = [];
            list.forEach(function (f) { f(b); });
          }, fail);
        } catch (e) { fail(); }
      };
      x.onerror = fail;
      x.send();
    } catch (e) { fail(); }
  }
  function preload() {
    if (!ctx) return;
    Object.keys(CONFIG.cues).forEach(function (id) {
      var q = CONFIG.cues[id];
      if (q.ch === 'me' || q.ch === 'se') (q.files || []).forEach(function (u) { loadBuf(u, function () {}); });
    });
  }
  function duckTo(level, sec) {
    duckLevel = level;
    if (duck && ctx) {
      var t = ctx.currentTime;
      duck.gain.cancelScheduledValues(t);
      duck.gain.setValueAtTime(duck.gain.value, t);
      duck.gain.linearRampToValueAtTime(level, t + Math.max(0.02, sec));
    } else ['bgm', 'bgs'].forEach(function (k) { slots[k].forEach(elVolume); });
  }
  function stopShorts() {
    stopSeq++;
    if (meSrc) {
      try { meSrc.onended = null; meSrc.stop(0); } catch (e) { /* 已停 */ }
      meSrc = null;
      duckTo(1, 0.05);
    }
    var seList = activeSe;
    activeSe = [];
    for (var i = 0; i < seList.length; i++) {
      try { seList[i].onended = null; seList[i].stop(0); } catch (e) { /* 已停 */ }
    }
    var audList = activeAudio;
    activeAudio = [];
    for (var j = 0; j < audList.length; j++) {
      try { audList[j].onended = null; audList[j].pause(); audList[j].currentTime = 0; } catch (e) { /* 已停 */ }
    }
    voices = 0;
  }
  function playShort(ch, id) {
    var q = CONFIG.cues[id];
    if (!q || q.ch !== ch) {
      warn('没有这个' + (ch === 'me' ? '效果音乐' : '音效') + '：' + id);
      return;
    }
    if (!enabled || !unlocked || hidden || !q.files || !q.files.length) return;
    var now = Date.now();
    var seq = stopSeq;
    if (ch === 'se') {
      if (now - (lastSe[id] || 0) < (CONFIG.seThrottleMs || 70)) return;
      if (voices >= (CONFIG.seMaxVoices || 6)) return;
      lastSe[id] = now;
    }
    var url = q.files.length > 1 ? q.files[Math.floor(Math.random() * q.files.length)] : q.files[0];
    var qv = typeof q.volume === 'number' ? q.volume : 1;
    if (!ctx) {
      // 没有 WebAudio：退回普通播放器
      var a = new W.Audio(url);
      a.volume = Math.max(0, Math.min(1, qv * vol(ch)));
      activeAudio.push(a);
      a.onended = function () {
        var idx = activeAudio.indexOf(a);
        if (idx >= 0) activeAudio.splice(idx, 1);
      };
      var p = a.play();
      if (p && p.catch) p.catch(function () {});
      return;
    }
    var late = ch === 'se' ? 400 : 1500;
    loadBuf(url, function (buf) {
      if (!enabled || hidden || seq !== stopSeq || Date.now() - now > late) return;
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var g = ctx.createGain();
      g.gain.value = qv;
      src.connect(g);
      g.connect(buses[ch]);
      if (ch === 'me') {
        if (meSrc) {
          try { meSrc.onended = null; meSrc.stop(0); } catch (e) { /* 已停 */ }
        }
        meSrc = src;
        var d = CONFIG.duck || {};
        duckTo(typeof d.to === 'number' ? d.to : 0.3, d.attack || 0.15);
        src.onended = function () {
          if (meSrc !== src) return;
          meSrc = null;
          duckTo(1, (CONFIG.duck && CONFIG.duck.release) || 0.8);
        };
      } else {
        voices++;
        activeSe.push(src);
        src.onended = function () {
          voices = Math.max(0, voices - 1);
          var idx = activeSe.indexOf(src);
          if (idx >= 0) activeSe.splice(idx, 1);
        };
      }
      src.start(0);
    });
  }

  // ---------- 解锁、切后台 ----------
  function onGesture() {
    setupCtx();
    if (ctx && ctx.state !== 'running' && ctx.resume) {
      try { ctx.resume(); } catch (e) { /* 忽略 */ }
    }
    ensureSlots();
    if (!unlocked) {
      unlocked = true;
      apply();
      // 其余播放器在这次点击里先「放」一下静音，iOS 之后才允许不经点击直接播放
      ['bgm', 'bgs'].forEach(function (k) {
        slots[k].forEach(function (s) {
          connect(s);
          if (s.busy || !s.el) return;
          s.el.src = SILENT;
          var p = s.el.play();
          if (p && p.catch) p.catch(function () {});
        });
      });
      if (ctx) {
        try {
          var b = ctx.createBuffer(1, 1, 22050);
          var src = ctx.createBufferSource();
          src.buffer = b;
          src.connect(ctx.destination);
          src.start(0);
        } catch (e) { /* 忽略 */ }
      }
      setTimeout(preload, 300);
    } else apply();
  }
  if (W && W.document) {
    ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'keydown', 'click'].forEach(function (ev) {
      W.document.addEventListener(ev, onGesture, true);
    });
    W.document.addEventListener('visibilitychange', function () {
      var h = W.document.visibilityState === 'hidden';
      if (h === hidden) return;
      hidden = h;
      ['bgm', 'bgs'].forEach(function (k) {
        var s = playing[k].slot;
        if (!s || !s.el) return;
        if (h) { try { s.el.pause(); } catch (e) { /* 忽略 */ } } else if (enabled && !s.gapOff) play(s);
      });
      if (ctx) {
        try { if (h) ctx.suspend(); else ctx.resume(); } catch (e) { /* 忽略 */ }
      }
    });
  }

  // ---------- 对外 ----------
  function scene(id) {
    var s = CONFIG.scenes[id];
    if (!s) {
      warn('没有这个场景：' + id);
      return;
    }
    curScene = id;
    if (s.bgm !== 'keep' && s.bgm !== undefined) want.bgm = s.bgm;
    if (s.bgs !== 'keep' && s.bgs !== undefined) want.bgs = s.bgs;
    apply();
  }
  function setEnabled(on) {
    on = !!on;
    if (on === enabled) return;
    enabled = on;
    if (!on) {
      stopLoops();
      stopShorts();
    } else apply();
  }
  function setVolume(ch, v) {
    if (!CONFIG.volumes) CONFIG.volumes = {};
    CONFIG.volumes[ch] = v;
    if (buses[ch]) buses[ch].gain.value = v;
    if (slots[ch]) slots[ch].forEach(elVolume);
  }
  function stopAll() {
    want = { bgm: null, bgs: null };
    ['bgm', 'bgs'].forEach(function (kind) {
      slots[kind].forEach(stopSlot);
      playing[kind] = { slot: null, cue: null };
    });
    stopShorts();
  }
  function state() {
    function info(kind) {
      var s = playing[kind].slot;
      return s && s.el ? { paused: s.el.paused, time: Math.round(s.el.currentTime * 10) / 10, level: s.level, track: s.idx } : null;
    }
    return {
      scene: curScene, bgm: playing.bgm.cue, bgs: playing.bgs.cue, wantBgm: want.bgm, wantBgs: want.bgs, enabled: enabled, unlocked: unlocked,
      bgmPlayer: info('bgm'), bgsPlayer: info('bgs'), duck: duckLevel, me: !!meSrc, seVoices: voices, ctx: ctx ? ctx.state : 'none',
    };
  }
  return {
    scene: scene,
    me: function (id) { playShort('me', id); },
    se: function (id) { playShort('se', id); },
    setEnabled: setEnabled,
    isEnabled: function () { return enabled; },
    setVolume: setVolume,
    stopAll: stopAll,
    state: state,
  };
}

var CONFIG = { enabled: true, volumes: TUNING.volumes, fade: TUNING.fade, duck: TUNING.duck, bgsGap: TUNING.bgsGap, seThrottleMs: TUNING.seThrottleMs, seMaxVoices: TUNING.seMaxVoices,
  cues: {
    "bgm-dawn": {
      ch: "bgm",
      files: ["assets/bgm/com-249_playful_a.mp3"],
      volume: 0.65
    },
    "bgm-ink": {
      ch: "bgm",
      files: ["assets/bgm/rep-221_suspense_a.mp3"],
      volume: 0.65
    },
    "bgm-morrow": {
      ch: "bgm",
      files: ["assets/bgm/com-264_relief_b.mp3"],
      volume: 0.65
    },
    "bgs-light": {
      ch: "bgs",
      files: ["assets/bgs/clear-day-1.mp3"],
      volume: 0.65
    },
    "me-turn": {
      ch: "me",
      files: ["assets/me/me-039.mp3"],
      volume: 0.7
    },
    "me-final": {
      ch: "me",
      files: ["assets/me/me-040.mp3"],
      volume: 0.7
    },
    "se-pick": {
      ch: "se",
      files: ["assets/se/se-027.mp3"],
      volume: 0.65
    },
    "se-place": {
      ch: "se",
      files: ["assets/se/se-029.mp3"],
      volume: 0.65
    },
    "se-clear": {
      ch: "se",
      files: ["assets/se/se-024.mp3"],
      volume: 0.65
    },
    "se-page": {
      ch: "se",
      files: ["assets/se/se-040.mp3"],
      volume: 0.65
    },
    "se-run": {
      ch: "se",
      files: ["assets/se/se-025.mp3"],
      volume: 0.65
    },
    "se-dawn": {
      ch: "se",
      files: ["assets/se/large-bell-2.mp3"],
      volume: 0.35
    },
    "se-error": {
      ch: "se",
      files: ["assets/se/se-028.mp3"],
      volume: 0.65
    },
    "bgm-ease": {
      ch: "bgm",
      files: ["assets/bgm/pal-106_leisurely_b.mp3"],
      volume: 0.62
    },
    "bgm-crisis": {
      ch: "bgm",
      files: ["assets/bgm/pal-002_tense_a.mp3"],
      volume: 0.62
    },
    "bgm-truth": {
      ch: "bgm",
      files: ["assets/bgm/pal-219_grievance_b.mp3"],
      volume: 0.62
    },
    "bgs-garden": {
      ch: "bgs",
      files: ["assets/bgs/forest-wind-sound-bird-call.mp3"],
      volume: 0.45
    },
    "bgs-night": {
      ch: "bgs",
      files: ["assets/bgs/night-breeze.mp3"],
      volume: 0.42
    },
    "se-watch-zi": {
      ch: "se",
      files: ["assets/se/like-drum-or-bell.mp3"],
      volume: 0.48
    },
    "se-carriage": {
      ch: "se",
      files: ["assets/se/carriage-like-travel-1.mp3"],
      volume: 0.55
    }
  },
  scenes: {
    intro: {
      bgm: "bgm-dawn",
      bgs: null
    },
    plan: {
      bgm: "bgm-ink",
      bgs: null
    },
    read: {
      bgm: "keep",
      bgs: null
    },
    end: {
      bgm: "bgm-morrow",
      bgs: "bgs-light"
    },
    ease: {
      bgm: "bgm-ease",
      bgs: null
    },
    garden: {
      bgm: "bgm-ease",
      bgs: "bgs-garden"
    },
    crisis: {
      bgm: "bgm-crisis",
      bgs: null
    },
    truth: {
      bgm: "bgm-truth",
      bgs: null
    },
    "ease-night": {
      bgm: "bgm-ease",
      bgs: "bgs-night"
    },
    "ink-night": {
      bgm: "bgm-ink",
      bgs: "bgs-night"
    },
    "night-only": {
      bgm: null,
      bgs: "bgs-night"
    },
    "garden-only": {
      bgm: null,
      bgs: "bgs-garden"
    },
    hush: {
      bgm: null,
      bgs: null
    }
  } };
var A = createLumimakerAudio(CONFIG);
window.__lma = A;
window.lmaScene = A.scene; window.lmaMe = A.me; window.lmaSe = A.se; window.lmaSetEnabled = A.setEnabled; window.lmaIsEnabled = A.isEnabled; window.lmaSetVolume = A.setVolume; window.lmaStopAll = A.stopAll; window.lmaState = A.state;
})();
