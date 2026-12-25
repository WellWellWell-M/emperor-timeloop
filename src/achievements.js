// Achievement Comics Manager (11 items, zero-intrusion Day-End Summary + Gallery).
// Tracks unlocks strictly on actual displayed story beats and actual day-end settlements.
// Never mutates gameplay state, schedule rules, or story prose.
globalThis.EmperorAchievements = (() => {
 const CATALOG = [
  { id: "A01", title: "鱼寿无疆", sub: "皇帝还没鱼长命。", img: "assets/stage/comics/A01.webp", hidden: false },
  { id: "A02", title: "朕今日亲政", sub: "如此勤政，亲自磨墨。", img: "assets/stage/comics/A02.webp", hidden: false },
  { id: "A03", title: "朕还没松手", sub: "棋子还没落定，不算数。", img: "assets/stage/comics/A03.webp", hidden: false },
  { id: "A04", title: "二十七岁高龄", sub: "才二十七岁，就过完了小半辈子。", img: "assets/stage/comics/A04.webp", hidden: false },
  { id: "A05", title: "从此君王不早朝", sub: "朝臣上班了，皇帝没有。", img: "assets/stage/comics/A05.webp", hidden: true },
  { id: "A06", title: "御前吃播", sub: "庆功宴办了，却只能看她吃。", img: "assets/stage/comics/A06.webp", hidden: false },
  { id: "A07", title: "无为而治", sub: "用最堂皇的治国理念形容什么都不干。", img: "assets/stage/comics/A07.webp", hidden: true },
  { id: "A08", title: "圣旨难违", sub: "这是他自己下的圣旨。", img: "assets/stage/comics/A08.webp", hidden: false },
  { id: "A09", title: "陛下请跟团", sub: "在自己家的御花园还得跟着别人走。", img: "assets/stage/comics/A09.webp", hidden: false },
  { id: "A10", title: "陛下，今日还是初八", sub: "历书翻了很多页，日期一点没变。", img: "assets/stage/comics/A10.webp", hidden: false },
  { id: "A11", title: "超nice的", sub: "都死成这样了，还能给自己点个赞。", img: "assets/stage/comics/A11.webp", hidden: true },
  { id: "A12", title: "终于初九了", sub: "终于不再是八月初八了。", img: "assets/stage/comics/A12.webp", hidden: true }
 ];

 const BY_ID = new Map(CATALOG.map(a => [a.id, a]));

 function createManager() {
  const unlocked = new Set();
  const pendingDay = [];
  const dayNew = [];
  let hasUnread = false;
  let noCourtStreak = 0;

  function unlock(id) {
   if (!BY_ID.has(id) || unlocked.has(id)) return false;
   unlocked.add(id);
   if (!dayNew.includes(id)) dayNew.push(id);
   hasUnread = true;
   return true;
  }

  function queueBeat(id) {
   if (!BY_ID.has(id) || unlocked.has(id) || pendingDay.includes(id)) return false;
   pendingDay.push(id);
   return true;
  }

  function flushPending() {
   const newly = [];
   while (pendingDay.length > 0) {
    const id = pendingDay.shift();
    if (unlock(id)) newly.push(id);
   }
   return newly;
  }

  function checkBeat(chapter, line) {
   if (!chapter || !line) return [];
   const key = chapter.key || "";
   const text = line.text || "";
   const queued = [];
   const tryQueue = id => { if (queueBeat(id)) queued.push(id); };

   if (text.includes("险些跳出水来")) tryQueue("A01");
   if (text.includes("替你磨墨")) tryQueue("A02");
   if (text.includes("朕还没松手")) tryQueue("A03");
   if (text.includes("陛下今年才二十七")) tryQueue("A04");
   if (key === "K08") tryQueue("A06");
   if (text.includes("扇朕一巴掌")) tryQueue("A08");
   if (text.includes("月洞门")) tryQueue("A09");

   return queued;
  }

  // Called once when a round's Day-End Summary (death or finale win) is actually reached.
  function checkDayEnd({ round, hadCourtOption, didCourt, courtDoneEver, emptySchedule, won }) {
   const newly = flushPending();
   const tryUnlock = id => { if (unlock(id)) newly.push(id); };

   if (won) {
    tryUnlock("A12");
    return newly;
   }

   if (round >= 2) {
    if (courtDoneEver || didCourt) {
     noCourtStreak = 0;
    } else if (hadCourtOption && !didCourt) {
     noCourtStreak += 1;
     if (noCourtStreak >= 3) tryUnlock("A05");
    }

    if (emptySchedule) tryUnlock("A07");
    if (round >= 2) tryUnlock("A10");
    if (round >= 8) tryUnlock("A11");
   }
   return newly;
  }

  function getDayNewItems() {
   return dayNew.map(id => BY_ID.get(id)).filter(Boolean);
  }

  function clearDayNew() {
   dayNew.length = 0;
   pendingDay.length = 0;
  }

  function resetRunCounters() {
   noCourtStreak = 0;
   dayNew.length = 0;
   pendingDay.length = 0;
  }

  function markAllRead() {
   hasUnread = false;
  }

  function exportIds() {
   return CATALOG.map(c => c.id).filter(id => unlocked.has(id));
  }

  function importIds(list) {
   if (!Array.isArray(list)) return;
   for (const id of list) {
    if (BY_ID.has(id)) unlocked.add(id);
   }
  }

  function getGalleryItems() {
   // All 12 slots (including hidden achievements) reserve a "未遇" placeholder so players can hunt them all.
   return CATALOG.map(item => ({
    ...item,
    unlocked: unlocked.has(item.id)
   }));
  }

  return {
   CATALOG,
   getById: id => BY_ID.get(id) || null,
   unlock,
   flushPending,
   checkBeat,
   checkDayEnd,
   getDayNewItems,
   clearDayNew,
   resetRunCounters,
   markAllRead,
   hasUnread: () => hasUnread,
   unlockedCount: () => unlocked.size,
   exportIds,
   importIds,
   getGalleryItems
  };
 }

 return { CATALOG, createManager };
})();
