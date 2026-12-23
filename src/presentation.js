// Screen direction for the playable slice. Keys are engine log ids. Each number
// denotes a whole original paragraph, not a screen-size-dependent text offset.
globalThis.EmperorPresentation = (() => {
 const speakers = {
  courtSlip:{2:"maid"}, kitchenSlip:{0:"maid",1:"赵衡"},
  doctor:{3:"太医"},doctorQuick:{1:"maid",3:"太医",4:"maid",6:"maid"},
  doctorSlip:{0:"maid",1:"maid"},askFirst:{1:"maid",2:"赵衡"},
  together:{1:"maid",5:"maid",8:"maid",12:"maid"},
  noEarly:{2:"太医",4:"maid"},unreadFile:{1:"赵衡",2:"太医",4:"maid"},
  noFile:{4:"maid"},laterFile:{2:"maid"},noWitness:{2:"太医"},
  reviewGood:{2:"太医",3:"赵衡",5:"太医"},
  outMorning:{2:"maid"},outAfternoon:{1:"maid"},outSlip:{1:"maid"},
  chess:{1:"maid",3:"maid"},meal:{1:"maid",5:"maid"},mealAgain:{2:"maid"},
  longer:{3:"赵衡",4:"maid"},
  afterLonger:{1:"赵衡",3:"maid",4:"赵衡",5:"maid",7:"maid",8:"赵衡",10:"maid"},
  death_known:{2:"maid"}
 };
 // Indices that read as one continuous action with the preceding paragraph.
 const joinToPrevious = {
  doctor:[1], kitchen:[2], together:[10], archive:[3], noFile:[1],
  reviewGood:[1], out:[3], chessAgain:[1], longer:[1,6]
 };
 const scene = {
  court:"study",archive:"study",archiveQuick:"study",archiveLate:"study",
  out:"street",outMorning:"street",outAfternoon:"street",chess:"chess",chessAgain:"chess",ending:"garden"
 };
 const pair = new Set(["ask","firstCall","together","afterLonger","chess","chessAgain","meal","mealAgain","out","outMorning","outAfternoon","askFirst","kitchenSlip","courtSlip","doctorSlip","outSlip","death_known"]);
 const soloMaid = new Set(["courtSlip","doctorSlip","kitchenSlip","askFirst","outSlip","together","meal","mealAgain","afterLonger"]);
 function direction(k,paragraph,speaker) {
  if(k==="close"||k==="ending"||speaker==="太医")return "none";
  if(speaker==="赵衡")return "emperor";
  if(speaker==="maid")return "girl";
  if(k==="longer")return ["emperor","girl","none","emperor","girl","emperor","girl","none"][paragraph];
  if(k==="afterLonger")return paragraph===0||paragraph===11?"none":"girl";
  if(k==="reviewGood"||k==="doctorQuick")return paragraph===1||paragraph===0&&k==="doctorQuick"?"girl":"none";
  if(k==="doctor"||k==="noEarly"||k==="noFile"||k==="unreadFile"||k==="noWitness"||k==="laterFile")return "none";
  if(k==="court"||k==="kitchen"||scene[k])return "none";
  if(k==="death_known")return "girl";
  return soloMaid.has(k)?"girl":"emperor";
 }
 // Deliberate dramatic pauses within long passages. A page break inherits
 // speaker, staging and focal character. No heuristic based on quotation marks.
 const breaks = {
  doctor:{3:"况且此症"},
  archive:{1:"可偏偏写到"},archiveQuick:{0:"只是病发昏迷后"},archiveLate:{0:"只是病发昏迷后"},
  together:{7:"两人有几处"},longer:{7:"《景平十九年冬卷》"}
 };
 function script(c,who,adapt) {
  if(c.lines)return c.lines;
  const k=c.key;
  const roleKey=k==="meal"&&c.txt===EmperorStory.meal.body2?"mealAgain":k;
  const rows=adapt(c.txt).split(/\n+/).filter(Boolean);
  const pages=[];
  for(const [i,row] of rows.entries()){
   const role=speakers[roleKey]?.[i]||"旁白";
   const mark=breaks[k]?.[i];
   const at=mark?row.indexOf(mark):-1;
   const parts=at>0?[row.slice(0,at),row.slice(at)]:[row];
   for(const text of parts){
    const focus=direction(k,i,role);
    const page={text,speaker:role==="maid"?who:role,focus,paragraph:i};
    if(k==="longer"&&i===2)page.cue="turn";
    if(k==="together"&&i===1)page.cue="shared";
    if(joinToPrevious[k]?.includes(i)&&role==="旁白"&&pages.at(-1)?.speaker==="旁白"){
     pages.at(-1).text+=text;
     pages.at(-1).focus=focus;
    }else pages.push(page);
   }
  }
  if(c.notices?.length)pages.at(-1).notices=c.notices;
  return pages;
 }
 function composition(c,line,who){
  let place=line.place||scene[c.key]||"chamber";
  if(c.key==="outSlip"&&c.title===EmperorStory.outSlip.title1)place="street";
  const focus=line.focus||(line.speaker==="赵衡"?"emperor":line.speaker===who||line.speaker===EmperorDawns.name||line.speaker==="小宫女"?"girl":"none");
  const duet=line.duet??pair.has(c.key);
  const portrait=focus==="none"?"":(duet?"duet ":"")+"focus-"+focus;
  return {place,portrait};
 }
 return {script,composition};
})();
