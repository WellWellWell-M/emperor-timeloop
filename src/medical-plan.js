// Isolated from the older trial engine. This controller has only the schedule
// described by 08 and the third morning's preview; no later branch simulation.
globalThis.MedicalPlan=(()=>{
 const actions={
  consult:{name:"召太医问诊",len:2,desc:"卯、辰时 · 寝殿问诊"},
  diet:{name:"更换今日膳食",len:1,desc:"巳时 · 午膳前更换食单"},
  kitchen:{name:"查问御膳房",len:2,desc:"午、未时 · 查问当日膳食"},
  ask:{name:"询问宫女",len:1,desc:"一段"},
  archive:{name:"寻找先帝旧卷",len:3,desc:"连续三段"},
  court:{name:"照常上朝",len:2,desc:"午时前办完"},
  out:{name:"出宫暂避",len:3,desc:"午时起，连续三段"}
 };
 const sample=[["consult",0],["diet",2],["kitchen",3]];
 function create(round){
  const s={round,slots:Array(6).fill(null),pick:null,err:"",phase:"plan"};
  const choices=round===2?sample.map(x=>x[0]):["ask","archive","court","out"];
  const ids=()=>s.slots.flatMap((x,i)=>x?.root===i?[x.id]:[]);
  function valid(id,t){
   if(!choices.includes(id)||!Number.isInteger(t)||t<0)return "请先选择本回的事项。";
   const n=actions[id].len;
   if(t+n>6)return "剩余时辰不足。";
   if(id==="diet"&&t>2||id==="court"&&t+n>3)return "须在午时前办完。";
   if(id==="out"&&t!==3)return "请从午时开始安排出宫。";
   if(ids().includes(id))return "今日已经安排过了。";
   if(s.slots.slice(t,t+n).some(Boolean))return "连续时段不足。请先撤回重叠的安排。";
   return "";
  }
  function place(t,id=s.pick){
   s.err=valid(id,t);
   if(s.err)return false;
   for(let i=t;i<t+actions[id].len;i++)s.slots[i]={id,root:t,t:i};
   s.pick=null;return true;
  }
  function remove(t){
   const root=s.slots[t]?.root;
   if(root!==undefined)s.slots=s.slots.map(x=>x?.root===root?null:x);
   s.err="";
  }
  function act(k,id){
   if(k==="clear") {s.slots.fill(null);s.pick=null}
   if(k==="choose")s.pick=id===s.pick?null:id;
   s.err="";
  }
  function restore(){act("clear");if(round===2)for(const [id,t] of sample)place(t,id)}
  restore();
  return {state:s,valid,place,remove,ids,restore,act,has:()=>false,
   sortedAvail:()=>choices,avail:id=>choices.includes(id),
   cardMeta:id=>({quick:actions[id].len+"段",isNew:round===3&&["ask","archive"].includes(id)}),
   ready:()=>round===2&&sample.every(([id,t])=>s.slots[t]?.id===id&&s.slots[t].root===t)&&!s.slots[5]};
 }
 return {actions,create};
})();
