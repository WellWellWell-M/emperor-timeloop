// 37-01: In-run read-only Dialogue Backlog (局内对话记录).
// Records strictly what the player has actually seen on screen; never pre-fills future lines.
(function (root) {
 function cloneRounds(list) {
  return (list || []).map(r => ({
   key: String(r.key || ""),
   label: String(r.label || ""),
   isFlashback: !!r.isFlashback,
   entries: (r.entries || []).map(e => ({
    speaker: String(e.speaker || ""),
    text: String(e.text || ""),
    isNarration: !!e.isNarration,
    title: String(e.title || ""),
    moment: String(e.moment || "")
   }))
  }));
 }

 function createBacklog() {
  let rounds = [];
  let committedRounds = [];
  let batchSeq = 0;
  let seenOcc = new Set();
  let currentRoundKey = "";

  function findOrCreateRound(key, label, isFlashback) {
   let bucket = rounds.find(r => r.key === key);
   if (!bucket) {
    bucket = { key, label, isFlashback: !!isFlashback, entries: [] };
    rounds.push(bucket);
   }
   return bucket;
  }

  function beginBatch() {
   batchSeq += 1;
   return batchSeq;
  }

  function record(item) {
   if (!item) return false;
   const text = String(item.text || "").trim();
   if (!text) return false;
   const occKey = `${item.batchId}:${item.chapterIdx}:${item.lineIdx}`;
   if (seenOcc.has(occKey)) return false;
   seenOcc.add(occKey);
   const roundKey = String(item.roundKey || "R1");
   const roundLabel = String(item.roundLabel || roundKey);
   const bucket = findOrCreateRound(roundKey, roundLabel, !!item.isFlashback);
   bucket.entries.push({
    speaker: String(item.speaker || ""),
    text,
    isNarration: !!item.isNarration,
    title: String(item.title || ""),
    moment: String(item.moment || "")
   });
   currentRoundKey = roundKey;
   return true;
  }

  function commitCheckpoint() {
   committedRounds = cloneRounds(rounds);
  }

  function exportCommitted() {
   return {
    v: 1,
    rounds: cloneRounds(committedRounds)
   };
  }

  function importCommitted(payload) {
   if (!payload || payload.v !== 1 || !Array.isArray(payload.rounds)) return false;
   const sanitized = [];
   for (const r of payload.rounds) {
    if (!r || typeof r.key !== "string" || !Array.isArray(r.entries)) continue;
    const entries = [];
    for (const e of r.entries) {
     if (!e || typeof e.text !== "string" || !e.text.trim()) continue;
     entries.push({
      speaker: typeof e.speaker === "string" ? e.speaker : "",
      text: e.text.trim(),
      isNarration: !!e.isNarration,
      title: typeof e.title === "string" ? e.title : "",
      moment: typeof e.moment === "string" ? e.moment : ""
     });
    }
    if (entries.length) {
     sanitized.push({
      key: r.key,
      label: typeof r.label === "string" && r.label ? r.label : r.key,
      isFlashback: !!r.isFlashback,
      entries
     });
    }
   }
   rounds = sanitized;
   committedRounds = cloneRounds(sanitized);
   seenOcc = new Set();
   batchSeq = 0;
   currentRoundKey = rounds.length ? rounds[rounds.length - 1].key : "";
   return true;
  }

  function clear() {
   rounds = [];
   committedRounds = [];
   seenOcc = new Set();
   batchSeq = 0;
   currentRoundKey = "";
  }

  function getRounds() {
   return rounds.map(r => ({
    key: r.key,
    label: r.label,
    isFlashback: r.isFlashback,
    count: r.entries.length
   }));
  }

  function getEntries(roundKey) {
   const bucket = rounds.find(r => r.key === roundKey);
   return bucket ? bucket.entries.slice() : [];
  }

  function getDefaultRoundKey() {
   if (currentRoundKey && rounds.some(r => r.key === currentRoundKey)) return currentRoundKey;
   return rounds.length ? rounds[rounds.length - 1].key : "";
  }

  function totalCount() {
   return rounds.reduce((acc, r) => acc + r.entries.length, 0);
  }

  return {
   beginBatch,
   record,
   commitCheckpoint,
   exportCommitted,
   importCommitted,
   clear,
   getRounds,
   getEntries,
   getDefaultRoundKey,
   totalCount
  };
 }

 const api = { createBacklog };
 if (typeof module !== "undefined" && module.exports) module.exports = api;
 root.EmperorBacklog = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
