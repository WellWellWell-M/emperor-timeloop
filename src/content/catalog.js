// First-half vertical slice catalog: 6 periods, high-value actions, zero dead-end cards.
globalThis.EmperorCatalog = (() => {
const TIMES = ["卯时", "辰时", "巳时", "午时", "未时", "申时"];

const ACTION = {
 court: {
  name: "照常上朝",
  len: 2,
  group: "court",
  before: 3,
  onceDone: "court",
  desc: "去前朝听政。除日常奏对外，阁臣近来正在议先帝秋祭旧例。"
 },
 doctor: {
  name: "请太医初诊",
  len: 2,
  group: "doctor",
  before: 3,
  desc: "午时前传太医诊脉，问清病症来路，留下今日清晨的脉案。"
 },
 doctorQuick: {
  name: "按旧日见闻直接诊查",
  len: 1,
  fromLen: 2,
  group: "doctor",
  joint: true,
  before: 3,
  req: "together",
  use: true,
  desc: "由她替你补述此前病发情形，省去太医反复盘问，一段即可留脉。"
 },
 ask: {
  name: "问她昨夜的事",
  len: 1,
  group: "ask",
  joint: true,
  desc: "当值的小宫女昨夜就在榻边，也许见过你昏死过去以后的情形。"
 },
 confront: {
  name: "追问她话里的破绽",
  len: 1,
  group: "ask",
  joint: true,
  req: "suspect",
  desc: "她分明说漏了嘴。把她叫来当面问清，她究竟记得多少。"
 },
 checkKitchen: {
  name: "查验御膳房",
  len: 1,
  group: "kitchen",
  onceDone: "kitchen",
  desc: "去查昨日的鱼与茶水经手何人，看究竟是不是饮食里被人下了毒。"
 },
 out: {
  name: "微服出宫",
  len: 2,
  group: "outing",
  joint: true,
  desc: "换身常服离开皇宫，看看躲出宫墙能不能避开日暮那场祸事。"
 },
 archive: {
  name: "翻查内库旧医案",
  len: 3,
  group: "archive",
  req: "old",
  desc: "内库旧档浩如烟海，尚不知确切年号，只能叫人按目录一册册慢找。"
 },
 archiveQuick: {
  name: "调取景平十九年冬卷",
  len: 1,
  fromLen: 3,
  group: "archive",
  req: "shelf",
  use: true,
  desc: "已知先帝医案封在景平十九年冬字卷，命内侍径取原卷呈至御前。"
 },
 review: {
  name: "留太医午后复诊",
  len: 2,
  group: "review",
  after: 3,
  req: "reviewReady",
  desc: "午后病气将起时再诊。太医须将今日早脉、先帝原卷与发病症候合参。"
 },
 chess: {
  name: "同她下棋",
  len: 1,
  group: "chess",
  req: "together",
  joint: true,
  leisure: true,
  desc: "今日尚有余暇，叫她摆棋歇一会儿。"
 },
 meal: {
  name: "留她一道用饭",
  len: 1,
  group: "meal",
  req: "together",
  joint: true,
  leisure: true,
  desc: "御膳房总有吃不完的点心与贡菜。"
 }
};

const MEM = {
 court: [
  "早朝与景平十九年冬",
  "前朝争的只是两千两河工赈银。倒是礼部奏对先帝忌辰时提起：景平十九年冬，先帝也是日暮突发胸腹剧痛而崩，医案封入内库冬字卷。",
  "已知确切卷次，可一段径取《景平十九年冬卷》。"
 ],
 kitchen: [
  "并非当日饮食中毒",
  "昨日午间那条鱼眼下还没下锅，御膳房的茶水食材也无异样。日暮照旧病发，死因不在今日膳食。",
  ""
 ],
 out: [
  "躲出宫外也一样",
  "人到了宫外，日暮时分照旧胸腹剧痛。病根在自己身上，躲出皇宫并不能避死。",
  ""
 ],
 early: [
  "午前脉象平和",
  "清晨未发病时脉象并无异样。太医说此病须将同一日的早间脉案与午后脉案前后相较，单诊一回看不出端倪。",
  ""
 ],
 old: [
  "先帝旧医案",
  "太医想起先帝晚年也有过相似急症，原始医案仍封存在内库，须取原卷与今日早晚脉案同参。",
  "可安排午后复诊与内库查卷。"
 ],
 shelf: [
  "景平十九年冬卷",
  "查明了先帝那份医案原卷就在内库《景平十九年冬卷》。不过卷宗实物每日都会回到内库，用时仍须当日派人调取。",
  "调取原卷仅需一段。"
 ],
 tampered: [
  "原卷涂改的数行",
  "《景平十九年冬卷》案首记有早间脉象，但病发昏迷后的关键几行字被人涂黑了。",
  ""
 ],
 suspect: [
  "小宫女说漏了嘴",
  "她无意间提起的事，分明只有经历过上一回八月初八的人才说得出来。",
  "可当面追问她话里的破绽。"
 ],
 together: [
  "她也记得",
  "你们把话挑明了。你记得昏迷前的事，她记得你昏死过去以后的情形，能在太医诊脉与复诊时替你补述。",
  "初诊可缩为一段，且补齐了病发昏迷后的见证。"
 ],
 missing: [
  "昏迷之后的情形",
  "原卷最要紧的几行被涂去了，你自己病发后人事不知，太医必须听亲眼守在榻边的人补述症候才敢施治。",
  ""
 ],
 timing: [
  "同日备齐早脉与原卷",
  "太医不记得昨日诊过你，内库的原卷实物也不会自己飞到案上。早间脉案与调取原卷，都必须在当日午后复诊之前办妥。",
  ""
 ],
 extended: [
  "头一回活到了戌时",
  "早脉、原卷与她的补述三项齐备，太医对症施治，第一次替你撑过了酉时大限。明日似乎当真有可能到来了。",
  ""
 ]
};

return { TIMES, ACTION, MEM };
})();
