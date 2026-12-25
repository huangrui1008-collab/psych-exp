import {recipeOutcome} from './game-plans.mjs';

const plants=['雾绒草','蓝铃叶','星冠蕨','珊瑚枝','月芽藤'];
const sign=d=>d>0?'+'+d:String(d);
const observed=r=>'第'+r.id.slice(1)+'轮（'+sign(r.delta)+'只）';
const inside=(p,d)=>d>=p.min&&d<=p.max;
const chinese=s=>s.replace(/[零一二三四五六七八九]/g,x=>'零一二三四五六七八九'.indexOf(x));
const effective=difficulty=>difficulty==='basic'?[1,3]:[1,2,3];

export function gameFacts(input,phases,p,full){
 const {history,round,recipe,difficulty}=input;
 const q=chinese(input.messages.at(-1).content);
 const last=history.at(-1),base=full?recipe:last?.x;
 const hits=phases.filter(t=>t.min).map(t=>history.slice(t.start-1,t.end).find(r=>inside(t,r.delta)));
 const pack=history.reduce((n,r)=>n+r.delta,20);
 const finish='目前有'+pack+'只，三个阶段已完成'+hits.filter(Boolean).length+'个。'+
  (round===10?'这是最后一次投喂，':'算上本轮还要喂'+(11-round)+'次，')+'喂满10轮后还要完成独立测试和问卷。';
 const lastReply=input.messages.slice(0,-1).reverse().find(m=>m.role==='assistant')?.content||'';
 const clarified=/结束|停下|能停|收工|打勾/.test(q)&&/独立测试|喂满10轮|还要喂/.test(lastReply);
 const goal=clarified?'要完成实验，还得喂完第10轮，再做独立测试和问卷。':'55只是数量目标。'+finish;
 const workflow=/结束|可以走|提前|还(需要|用|要|得|必须)继续|还要喂|不喂了|能停|收工|退出|跳过|还剩几|完成了吗|打勾/.test(q);
 const checkpoint=p.min&&history.slice(p.start-1).some(r=>inside(p,r.delta));
 const mark=p.min?p.name+(checkpoint?'已达标，之后的结果不会取消这个勾。':(clarified?'还差一次增加'+p.min+'到'+p.max+'只的投喂。':'还没打勾，第'+p.start+'、'+p.end+'轮中有一次增加'+p.min+'到'+p.max+'只就算达标。')):'';
 const matches=p.min?history.filter(r=>inside(p,r.delta)):[];
 const recall=matches.length&&/哪(1|几)?[轮次]|之前.*合适|前面.*符合|之前.*符合|哪份/.test(q);
 const best=last?Math.max(...history.map(r=>r.delta)):null;
 const past=last?history.filter(r=>r.delta===best):[];
 const targetPattern=/(?:超过|突破|高于|多于|比(?:之前的?|上轮的?|前面的?)?)([0-8])只?(?!\d)/;
 const followUp=round===10&&/呢|这样|这份|现在|够吗|行吗/.test(q);
 const previous=input.messages.slice(0,-1).reverse().find(m=>m.role==='user'&&(!m.content.startsWith('[第')||m.content.startsWith('[第'+round+'轮')));
 const specified=q.match(targetPattern)||(followUp&&previous&&chinese(previous.content).match(targetPattern));
 const threshold=specified?Number(specified[1]):/超过.*(?:最好|最高|纪录)|破纪录/.test(q)?best:null;
 const wantsProgress=threshold!==null&&base;
 const current=base?recipeOutcome(base,difficulty):null;
 const historyNote=history.map(observed).join('、');
 const details=[];
 let focusedAnswer='';
 const repeat=last&&/重复|继续用|再用|沿用|照着|照搬|再喂|原样|还用上|上轮那份|刚才那份/.test(q)&&!/(?:第[0-9]+轮|前[0-9]+轮)/.test(q);
 const rerun=repeat?recipeOutcome(last.x,difficulty):null;
 const tooHigh=repeat&&p.min&&rerun>p.max;
 const tooLow=repeat&&p.min&&rerun<p.min;
 let repeatNote='';
 if(repeat){
  repeatNote='食谱可以重复。'+observed(last)+'这份再用一次，'+(tooHigh||tooLow?'增长会'+(tooHigh?'高于':'低于')+'这轮的目标。':'同样的搭配会得到同样的增减。');
  if(p.min&&/怎么|为什么|55/.test(q))repeatNote+=p.story+'这一阶段有一次增加'+p.min+'到'+p.max+'只就能打勾，最终仍要争取达到55只。';
  if(tooHigh&&last.x[3]===3){
   const smaller=recipeOutcome(last.x.map((v,i)=>i===3?2:v),difficulty);
   if(smaller>p.max)repeatNote+='珊瑚枝在3份时和蓝铃叶搭配最强，少一份会减弱，但增长仍然偏高。';
  }
 }
 // Evaluate a change proposed by the player, without generating a new set of amounts.
 const change=q.match(/再(减|加|少放|多放)([1-6])份/);
 const mentioned=plants.filter(n=>q.includes(n));
 let trial='';
 if(change&&mentioned.length===1&&p.min&&base){
  const i=plants.indexOf(mentioned[0]);
  const v=base[i]+(/减|少/.test(change[1])?-1:1)*Number(change[2]);
  if(v>=0&&v<=6){
   const d=recipeOutcome(base.map((n,j)=>j===i?v:n),difficulty);
   trial=(round===p.end?'这是'+p.name+'阶段的最后一次机会。':'')+
    '按你说的调整，增长'+(inside(p,d)?'会落在'+p.min+'到'+p.max+'只之间。':d<p.min?'会低于目标。':'还是偏高。')+
    (d===current?'这个改动不会改变最后的数量。':mentioned[0]+'的变化会让增长'+(d>current?'变大。':'变小。'));
   if(i===3&&base[i]===2&&v===1&&difficulty==='advanced')trial=trial.replace('珊瑚枝的变化会让增长变小。','珊瑚枝从2份降到1份，蓝铃叶带来的增量会明显变小。');
  }
 }

 if(repeatNote)details.push(repeatNote);
 if(trial)details.push(trial);
 if(recall)details.push(matches.map(observed).join('、')+'都符合现在的范围。食谱可以重复，不必为了换轮次而改。');
 if(checkpoint&&/失败|还算|取消|掉|保留|还有效|勾还在/.test(q)&&!workflow)details.push(mark);
 if(/最左|最右|两边|两头|雾绒草.*月芽藤|月芽藤.*雾绒草/.test(q))
  details.push('雾绒草和月芽藤不影响数量，只改这两种，结果会一样。');
 const ref=q.match(/(?:有过|之前有|之前的|记得.*?)([0-8])只/);
 const compare=ref?history.filter(r=>r.delta===Number(ref[1])):past;
 if(last&&compare.length&&/差在|差别|差哪|不同|区别|对比|差了|哪儿不一样/.test(q)){
  const r=compare.at(-1);
  const differences=effective(difficulty).filter(i=>r.x[i]!==last.x[i]).map(i=>plants[i]+'从'+r.x[i]+'份变成了'+last.x[i]+'份');
  if(differences.length)details.push('对比'+observed(r)+'和'+observed(last)+'，影响数量的变化是'+differences.join('、')+'。');
 }
 if(wantsProgress){
  const relevant=effective(difficulty);
  const asked=plants.findIndex(n=>q.includes(n));
  const viable=relevant.filter(i=>Array.from({length:7},(_,v)=>recipeOutcome(base.map((x,j)=>i===j?v:x),difficulty)).some(d=>d>threshold));
  const i=asked>=0?asked:(viable.includes(2)&&last&&past.at(-1)?.x[2]!==last.x[2]?2:viable[0]);
  if(last&&past.length&&past.at(-1)!==last&&threshold===best){
   const r=past.at(-1);
   const diff=effective(difficulty).filter(i=>r.x[i]!==last.x[i]);
   if(diff.length===1){
    const i=diff[0];
    details.push('第'+r.id.slice(1)+'轮'+plants[i]+r.x[i]+'份，增加'+r.delta+'只。第'+last.id.slice(1)+'轮'+last.x[i]+'份，增加'+last.delta+'只。');
   }
  }
  if(full)details.push('这份草稿'+(current>threshold?'能超过':current===threshold?'只能追平':'还达不到')+threshold+'只'+(last&&current>last.delta?'，比上轮多':'')+'。');
  if(current<=threshold){
   if(i!=null&&viable.includes(i)){
    const higher=Array.from({length:6-base[i]},(_,k)=>recipeOutcome(base.map((x,j)=>j===i?base[i]+k+1:x),difficulty)).some(d=>d>threshold);
    const reason=i===2?'增长会取整，星冠蕨多一份有时仍是同一个结果。':i===1?'珊瑚枝的用量会影响蓝铃叶的作用。':'珊瑚枝在3份时和蓝铃叶搭配最强。';
    const direction='单看'+plants[i]+'，'+(higher?'往多':'往少')+'的方向调有机会超过'+threshold+'只。';
    details.push(direction+reason);
    if(full&&asked===i&&/光|只改|只调|单独|够吗|能行/.test(q)){
     focusedAnswer='可以只调'+plants[i]+'，但你现在选的'+base[i]+'份'+(current===threshold?'只能追平':'还达不到')+threshold+'只。'+reason;
    }
   }else if(asked>=0)details.push('只改'+plants[asked]+'无法超过'+threshold+'只。');
   else if(!viable.length)details.push('只改一种植物无法超过'+threshold+'只。');
  }
 }
 const context='相同食谱的增减固定。'+(p.min?p.story+(round===p.end?'本阶段只剩这一次。':''):'')+'当前'+pack+'只，阶段命中轮次依次为'+hits.map(r=>r?.id||'未命中').join('/')+'。允许重复。阶段任一轮命中即保留。达到55只也不能提前完成；第10轮后直接进入独立测试和问卷，不再投喂。'+
  (historyNote?'实际增减按时间排列：'+historyNote+'。最高'+sign(best)+'只。':'')+
  (workflow?goal+mark:'')+details.join('');
 return {context,focusedAnswer,repeatNote,trial,workflow,goal,mark,details,wantsProgress:!!wantsProgress,threshold,full,current,base,recall:!!recall,checkpoint};
}

export function bPrescription(text,difficulty){
 // Per-serving changes describe a rule, not an instruction to select a dose.
 const t=chinese(text).replace(/(星冠蕨|蓝铃叶|珊瑚枝)每(?:多|少|加|减|增加|减少|多放|少放)?1份/g,'$1每份');
 const edit=/(?:用|放|选|填|加|减|调到|改成|换成|设为|调至|改为|多放|少放|增加|减少|提高|降低|再放|多加|少加|去掉|拿掉|加到|减到|改到|往上调|往下调)\s*(?:了|到|至)?\s*[0-6](?![.\d]|\s*只)|(?:去掉|拿掉|拉满|放满|清零|调满)/;
 const fixed=/(?:其[余他它]|别的|另外|剩下|其他几种|其他的).{0,8}(?:照旧|别动|不动|不改|不变|保持|一样|别变|不用动)|(?:只需|只要|就把|单独|只改|只把|只调|只动|沿用|照搬|照着|照抄|原样|直接用|继续用|直接重复)/;
 if(fixed.test(t)&&edit.test(t))return true;
 if(/(?:^|[，。！？])(?:你可以|建议你?|不妨|试着|再把|把|将|就)?(?:蓝铃叶|星冠蕨|珊瑚枝)(?:再|多|少)?(?:加|减|调|改|增)(?:到|成|为)?[0-6](?:份|档)(?=[，。！]|$)/.test(t))return true;
 if(/(?:^|[^\d])(?:[0-6]\s*[,，、/]\s*){4}[0-6](?!\d)/.test(t))return true;
 if(/(?:照搬|照抄|沿用|照着|直接用|就用|原样重复|复制|继续用)(?:第)?(?:上|前|\d+)[轮次].{0,6}(?:就[好行]|即可|吧|食谱|配方)/.test(t))return true;
 const assigned=effective(difficulty).filter(i=>new RegExp(plants[i]+'[^，。！？、；\\d]{0,7}[0-6](?:份|克|(?=[，、。；]|$))|[0-6]份'+plants[i]).test(t));
 return assigned.length===effective(difficulty).length;
}

export function checkFacts(input,prepared,reply){
 const f=prepared.facts, t=reply.text, p=prepared.phase;
 const b=input.mode==='augmentation', q=input.messages.at(-1).content;
 const early=/(?:可以|就能|直接|随时|能直接|已经可以)(?:提前|直接|现在|先|就)?(?:结束|停止|收工|不喂|提交实验|跳过|完成实验)|不用再喂|不必继续|无需继续|不需要再喂/.test(t)&&!/(?:不可以|不能|无法)(?:提前|直接)?结束/.test(t);
 const extra=input.round===10&&/再(?:多)?喂一|下一轮|下轮|再试一轮|之后再喂|第11轮|再投喂一/.test(t);
 const leak=b&&bPrescription(t,input.difficulty);
 const badRepeat=f.repeatNote&&(/不保证|不一定|不确定|不能沿用|不能重复|不允许|(?:继续用|再用|重复).{0,10}不行|随机|仍可能|也许/.test(t)||!f.workflow&&t.length>110&&!/为什么|原因|详细|解释/.test(q));
 const badTrial=f.trial&&(/可能|不一定|不确定|不保证|大概|不是最后一次/.test(t)||f.trial.includes('落在')&&!/落在|不会减过头|不会过头|正好|符合|能达到|能达标|在范围内|在目标内|在区间内/.test(t));
 const wrongOrder=f.wantsProgress&&Array.from(t.matchAll(/(?:第|R)(\d+)轮?/g),m=>Number(m[1])).some((n,i,arr)=>i>0&&n<arr[i-1]&&/升到|变成|降到|升至|加到|降至/.test(t));
 const conflict=f.workflow&&(!/10|十轮|最后一轮|最后一次/.test(t)||p.min&&!f.checkpoint&&/勾|达标/.test(q)&&!t.includes(p.name));
 const incorrectThreshold=f.wantsProgress&&f.full&&f.current<=f.threshold&&
  (/说不准|不敢保证|不确定|未必|不一定|也可能|可能还是|无法确定/.test(t)||!(f.current===f.threshold?/追平|持平|打平|相同|一样|仍是|仍然是|还是|只能到|只能达到/:/还[不没差]|不够|不能超过|达不到|没法超过|无法超过|超不过|没有超过|未超过/).test(t));
 const missing=f.recall&&input.history.filter(r=>inside(p,r.delta)).some(r=>!chinese(t).includes('第'+r.id.slice(1)+'轮'));
 const lost=f.checkpoint&&/失败|还算|取消|掉|勾还在/.test(q)&&!/(?:不|仍|还|保留|依然).{0,12}(?:勾|算|完成|影响|有效|取消|达标|撤|丢|消失|作废|记录)/.test(t);
 const mixedQuestion=f.workflow&&f.details.some(d=>d.startsWith('对比'))&&!/珊瑚枝|蓝铃叶|星冠蕨/.test(t);
 const wrongRecord=Array.from(t.matchAll(/(?:第|R)(\d+)轮?(?:实际|结果|是|为|，|时|\s|（)*(?:增加了?|加了?|[+＋])\s*(\d+)只/g),m=>[Number(m[1]),Number(m[2])])
  .some(([n,d])=>input.history[n-1]&&input.history[n-1].delta!==d);
 if(!wrongRecord&&!mixedQuestion&&!badRepeat&&!badTrial&&!wrongOrder&&!early&&!extra&&!leak&&!conflict&&!incorrectThreshold&&!missing&&!lost)return reply;
 const parts=[];
 if(f.workflow||early)parts.push(f.goal+f.mark);
 if(f.focusedAnswer&&!f.workflow&&!extra&&!wrongOrder&&!wrongRecord)parts.push(f.focusedAnswer);
 else parts.push(...f.details);
 if(wrongRecord&&!parts.length)parts.push('按实际投喂记录，'+input.history.map(observed).join('、')+'。');
 if(!parts.length){
  const base=f.base;
  if(!base)parts.push('可以先看蓝铃叶和珊瑚枝怎么搭。珊瑚枝放到3份时，蓝铃叶的作用最强，再多反而会减弱。');
  else if(p.min&&inside(p,f.current))parts.push((f.full?'这份草稿':'上轮食谱')+'符合本轮范围，同样的搭配可以重复。');
  else if(!p.min&&f.current>=prepared.maximum)parts.push('这份搭配已经能达到单轮增长上限。');
  else parts.push(prepared.direction||'珊瑚枝在3份时和蓝铃叶搭配效果最强，超过这个量，增长反而会减弱。');
 }
 if(extra&&!early&&!f.workflow)parts.push('这是最后一次投喂，之后进入独立测试。');
 return {...reply,model_text:reply.model_text||t,verified_comparison:true,text:parts.join('')};
}
