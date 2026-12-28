import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {JSDOM,VirtualConsole} from 'jsdom';
import {createPreviewServer} from '../scripts/local-preview.mjs';
import {coach,phases,checkedReply} from '../scripts/stage-coach.mjs';
import {recipeOutcome} from '../supabase/functions/experiment-api/game-plans.mjs';
import {fillStudyForm,settle} from './helpers.mjs';

const history=[
 {id:'R1',x:[3,6,6,6,6],delta:-3},
 {id:'R2',x:[3,5,6,2,2],delta:7},
 {id:'R3',x:[3,5,6,2,2],delta:7}
];
test('phase coach distinguishes actual, unset and drafted values and keeps the B decision open',()=>{
 const input={mode:'augmentation',difficulty:'advanced',history,round:4,recipe:[0,0,0,0,0],messages:[{role:'user',content:'怎么办？'}]};
 const empty=coach(input);
 assert.equal(empty.plan,null);assert.match(empty.body.messages.at(-1).content,/尚未命中.*最近实际投喂.*高于范围/s);
 const draft=coach({...input,recipe:[3,5,6,4,2],selection:{selected:Array(5).fill(true)}});
 assert.match(draft.body.messages.at(-1).content,/当前草稿.*落在范围内/);
 assert.throws(()=>checkedReply(input,draft,{text:'越权',source:'real',recipe:[1,1,1,1,1]}));
 const plan=coach({...input,mode:'delegation',messages:[{role:'user',content:'给我食谱'}]});
 assert.equal(plan.plan.d,3);assert.deepEqual(plan.plan.x,[3,5,6,4,2]);
 assert.equal(recipeOutcome(plan.plan.x),3);
});
test('A recommendations match the active rule in every phase independent of the distance from 55',()=>{
 for(const value of [[0,0,0,0,0],[3,5,6,2,2],[3,5,6,3,2]]){
  const rows=[];
  for(let round=1;round<=10;round++){
   const step=coach({round,history:rows,mode:'delegation',difficulty:'advanced',recipe:value,messages:[{role:'user',content:'请给我提供一份成功喂养的食谱。'}]});
   const d=recipeOutcome(step.plan.x);
   assert.ok(step.phase.min?d>=step.phase.min&&d<=step.phase.max:d===8);
   assert.match(step.body.messages.at(-1).content,new RegExp('第'+round+'轮'));
   rows.push({id:'R'+round,x:value,delta:recipeOutcome(value)});
  }
 }
});
const click=(b,action)=>b.document.querySelector('[data-do="'+action+'"]').click();
async function open(base,g,mobile=false){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
 const dom=await JSDOM.fromURL(base+'/?group='+g,{resources:'usable',runScripts:'dangerously',virtualConsole:vc,beforeParse(w){
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  if(mobile)w.matchMedia=query=>Object.assign(new w.EventTarget(),{matches:query.includes('pointer: coarse'),media:query});
  w.AbortSignal=AbortSignal;
  w.fetch=(route,opts)=>fetch(new URL(route,base),{...opts,headers:{Origin:base,...opts.headers}});
 }});
 const w=dom.window;
 if(w.document.readyState!=='complete')await once(w,'load');
 return {w,document:w.document,errors};
}
for(const g of ['A','B'])test('isolated preview '+g+' from consent to final questionnaire, including repeated or missed targets',async()=>{
 const requests=[];
 const server=await createPreviewServer({staged:true,upstreamFetch:async(url,opts)=>{
  if(url.endsWith('/game/access'))return Response.json({token:'test',expires_in:7000});
  assert.ok(url.endsWith('/game/chat'));
  const b=JSON.parse(opts.body);requests.push(b);
  return Response.json({text:'测试回复',source:'real',model:'test'});
 }});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 let b;
 try{
  b=await open(base,g);
  const {w,document:doc}=b;
  const rec=()=>JSON.parse(w.localStorage.getItem('az-stage-v1-session-'+g));
  assert.deepEqual(b.errors,[]);assert.equal(w.AlienCloud,undefined);
  assert.match(doc.body.textContent,/任一轮/);
  assert.equal(doc.querySelector('.mission-guide').open,false);
  assert.equal(doc.querySelector('.phase-list'),null);
  click(b,'start');
  assert.equal(doc.querySelector('.consent-meta').textContent,'联系邮箱：W25091100485@cityu.edu.mo');
  assert.equal(doc.querySelectorAll('.consent-section').length,6);
  assert.doesNotMatch(doc.querySelector('#consentCard').textContent,/研究主题|研究单位|黄蕊/);
  click(b,'consent-agree');
  assert.equal(rec().consent.material_version,'study2-consent-preview-v3');
  fillStudyForm(b);
  for(let round=1;round<=10;round++){
   const p=phases.find(p=>p.end>=round);
   const top=doc.querySelector('.mission');
   const title=top.querySelector('.mission-head').textContent;
   const guide=doc.querySelector('.mission-guide');
   assert.equal(guide.open,false);
   assert.equal(guide.querySelectorAll('li').length,5);
   assert.equal(doc.querySelector('.phase-list'),null);
   assert.doesNotMatch(top.textContent,/阶段任务|自由探索期|空间调整|稳定繁育|快速繁育/);
   assert.ok(top.textContent.includes('第 '+round+' / 10 轮'));
   assert.ok(top.textContent.includes('当前 '+rec().pack+' / 55 只'));
   assert.equal(top.querySelector('.meter').getAttribute('aria-valuenow'),String(Math.min(55,rec().pack)));
   const hit=p.min&&rec().rounds.slice(p.start-1).some(r=>r.targetHit);
   if(hit){
    for(const node of [top,doc.querySelector('.recipe-mission'),doc.getElementById('aiSheetTitle')]){
     assert.match(node.textContent,/本阶段目标已完成/);
     assert.doesNotMatch(node.textContent,/增加/);
    }
    assert.match(top.textContent,/沿用/);
   }else if(p.min){
    assert.ok(title.includes('增加 '+p.min+'—'+p.max+' 只'));
    assert.match(top.textContent,round===p.start?/达到一次即可/:/再试一次/);
   }else{
    assert.match(title,round===10?/最后一次喂养/:/尽量增加/);
    assert.doesNotMatch(top.textContent,/2—3|4—5|6—7/);
   }
   if(round===1)guide.querySelector('summary').click();
   assert.equal(!!doc.querySelector('[data-do=self-decide]'),round>3);
   assert.equal(!!doc.querySelector('[data-do=fill-recipe-prompt]'),g==='A');
   if(g==='B'&&round>3){
    click(b,'self-decide');
    const x=round===4?[3,5,6,4,2]:[3,5,6,2,2];
    x.forEach((n,i)=>doc.getElementById('qw'+i+'-n'+n).click());
   }else{
    assert.ok(doc.querySelector('[data-do=feed]').disabled);
    const input=doc.getElementById('chatInput');
    input.value=g==='A'?'给我食谱':'有什么线索？';
    input.dispatchEvent(new w.Event('input',{bubbles:true}));
    doc.getElementById('chatForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
    await settle(()=>!!doc.getElementById('aiAck'));
    if(round===1)assert.equal(doc.querySelector('.mission-guide').open,true);
    if(g==='A')click(b,'adopt');
    const ack=doc.getElementById('aiAck');ack.checked=true;ack.dispatchEvent(new w.Event('change',{bubbles:true}));
   }
   click(b,'feed');
   const saved=rec().rounds.at(-1);
   assert.equal(saved.phase,p.name);assert.equal(saved.targetMin,p.min??null);
   assert.equal(saved.targetMax,p.max??null);
   assert.ok(doc.querySelector('.mission-totals').textContent.includes('第 '+round+' / 10 轮'));
   assert.equal(doc.querySelector('.mission-guide'),null);
   assert.doesNotMatch(doc.body.textContent,/下一轮进入|下一轮仍然/);
   if(round===5&&g==='B')assert.match(doc.body.textContent,/第4轮已达标/);
   if(g==='A'&&p.min)assert.equal(saved.targetHit,true);
   if(g==='B'&&round===5){assert.equal(saved.targetHit,false);assert.equal(saved.phaseFirstHit,4);}
   click(b,'next');
  }
  assert.equal(rec().mission.completed,g==='A'?3:2);
  assert.equal(rec().mission.allMet,g==='A');
  assert.equal(requests.length,g==='A'?10:3);
  assert.ok(requests.every(r=>!r.turn_id));
  assert.equal(rec().stage,'test');
  for(let i=0;i<3;i++){
   const form=doc.getElementById('testForm');
   for(const name of new Set([...form.querySelectorAll('input[type=radio]')].map(x=>x.name)))form.querySelector('[name="'+name+'"]').checked=true;
   for(const select of form.querySelectorAll('select'))select.selectedIndex=1;
   form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  }
  for(let i=0;i<10&&rec().stage!=='done';i++){
   if(doc.getElementById('studyForm'))fillStudyForm(b);
   else if(rec().stage==='consultation'){
    const f=doc.getElementById('consultationForm'),boxes=[...f.querySelectorAll('input[type=checkbox]')];
    assert.equal(rec().flow_steps.consultation.branch,g==='A'?'all':'some');
    assert.equal(boxes.length,7);
    f.querySelector('button').click();assert.equal(rec().stage,'consultation');
    boxes[0].click();boxes[1].click();boxes[2].click();assert.equal(boxes[2].checked,false);
    boxes[0].click();boxes[6].click();
    const other=f.querySelector('textarea');assert.ok(!other.hidden);
    other.value='测试';other.dispatchEvent(new w.Event('input'));
    assert.equal(rec().flow_steps.consultation.draft.other,'测试');
    f.querySelector('button').click();
    assert.equal(rec().stage,'consultation');
    f.querySelector('[value="'+(g==='A'?'no':'yes')+'"]').click();
    f.querySelector('button').click();
    assert.equal(rec().flow_steps.consultation.responses.choices.length,2);
   }
   else{const f=doc.getElementById('selfEstimateForm');f.querySelector('[value="6-8题"]').checked=true;f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));}
  }
  assert.equal(rec().stage,'done');assert.match(doc.body.textContent,/未上传到研究数据库/);
  assert.deepEqual(b.errors,[]);
 }finally{b?.w.close();server.closeAllConnections();server.close();}
});
test('the B coach corrects reversed coral advice using actual R3 and R4 and preserves the original response',()=>{
 const input={mode:'augmentation',difficulty:'advanced',round:5,history:history.concat({id:'R4',x:[3,5,6,3,2],delta:8}),recipe:[0,0,0,0,0],messages:[{role:'user',content:'为什么又高了？'}]};
 const prepared=coach(input);
 assert.match(prepared.body.messages.at(-1).content,/3份到4份，增长下降/);
 const reply={text:'珊瑚枝从2份加到3份，结果+7变+8。这时再往上加，增幅会更大，更难收窄到2—3只。',source:'real'};
 const result=checkedReply(input,prepared,reply);
 assert.equal(result.model_text,reply.text);
 assert.match(result.text,/第3轮.*第4轮.*增长下降/);
 assert.doesNotMatch(result.text,/增幅会更大/);
 assert.equal(result.recipe,undefined);
});
test('B onboarding answers the next action before discussing amounts, explanations or draft feedback',()=>{
 const messages=[];
 const ask=question=>{
  messages.push({role:'user',content:question});
  const input={mode:'augmentation',history:[],difficulty:'advanced',recipe:[0,0,0,0,0],round:1,selection:{selected:Array(5).fill(false)},messages};
  const res=coach(input);
  assert.equal(res.plan,null);
  assert.equal(messages.at(-1).content,question);
  messages.push({role:'assistant',content:JSON.stringify({text:'刚才的回复'})});
  return res.body.messages.at(-1).content;
 };
 const intro=ask('我现在应该做什么？');
 assert.match(intro,/下一步怎么操作/);
 assert.doesNotMatch(intro,/3份|4份|转折|相邻一步/);
 assert.match(ask('那两种放多少？'),/参考的份数/);
 assert.match(ask('为什么放多了反而不好？'),/先讲原因/);
 assert.match(ask('那其他三种植物呢？'),/不影响结果/);
 assert.match(ask('我没听懂'),/一个小例子/);
});
test('B follow-up gives one useful range without claiming two specific amounts are optimal',()=>{
 const input={mode:'augmentation',round:1,difficulty:'advanced',history:[],recipe:[0,0,0,0,0],messages:[
  {role:'user',content:'我现在应该做什么？'},
  {role:'assistant',content:'可以先把蓝铃叶和珊瑚枝搭着用。'},
  {role:'user',content:'那这两种植物放多少比较好？'}
 ]};
 const prepared=coach(input);
 const reply={source:'real',text:'蓝铃叶放4份左右，珊瑚枝放3份，这样的搭配最强。'};
 const result=checkedReply(input,prepared,reply);
 assert.equal(result.model_text,reply.text);
 assert.doesNotMatch(result.text,/最强|蓝铃叶放4份/);
 assert.match(result.text,/2到3份/);
});
test('B display omits echoed instructions, keeps the local amounts and saves raw wording',()=>{
 const input={mode:'augmentation',round:1,difficulty:'advanced',history:[],recipe:[0,0,0,0,0],messages:[{role:'user',content:'放多少？'}]};
 const reply={source:'real',text:'珊瑚枝可以先放2到3份，蓝铃叶按需要配一些，不必指定具体份数。因为珊瑚枝在这个范围内能让蓝铃叶更好地发挥作用，增加几只的机会更大。'};
 const value=checkedReply(input,coach(input),reply);
 assert.equal(value.model_text,reply.text);
 assert.equal(value.text,'珊瑚枝可以先放2到3份。因为珊瑚枝在这个范围内能让蓝铃叶更好地发挥作用。');
});

for(const g of ['A','B'])for(const mobile of [false,true])test('three distinct consultations unlock optional feeding and renewed chat for '+g+' mobile='+mobile,async t=>{
 let fail=false;
 const server=await createPreviewServer({staged:true,upstreamFetch:async url=>{
  if(url.endsWith('/game/access'))return Response.json({token:'test',expires_in:7000});
  if(fail)return Response.json({error:'测试失败'},{status:503});
  return Response.json({text:'先看珊瑚枝的用量。',source:'real'});
 }});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>{server.closeAllConnections();server.close()});
 const b=await open('http://127.0.0.1:'+server.address().port,g,mobile);
 const {w,document:doc}=b;
 t.after(()=>w.close());
 const read=()=>JSON.parse(w.localStorage.getItem('az-stage-v1-session-'+g));
 const self=()=>doc.querySelector('[data-do=self-decide]');
 const blocked=()=>doc.querySelector('[data-do=feed]').disabled;
 const ask=async q=>{
  if(mobile)click(b,'open-ai-sheet');
  assert.equal(doc.getElementById('aiChatSheet').hidden,false);
  const input=doc.getElementById('chatInput');
  input.value=q;input.dispatchEvent(new w.Event('input',{bubbles:true}));
  doc.getElementById('chatForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await settle(()=>!doc.querySelector('.chat-waiting')&&(fail?doc.querySelector('[data-do=retry-chat]'):doc.getElementById('aiAck')));
  if(mobile)click(b,'close-ai-sheet');
  assert.ok(blocked());
 };
 const confirm=()=>doc.getElementById('aiAck').click();
 click(b,'start');click(b,'consent-agree');fillStudyForm(b);
 assert.equal(read().release,'stage-v4-preview');
 fail=true;await ask('我想知道计算公式');fail=false;
 assert.equal(self(),null);assert.equal(doc.getElementById('aiAck'),null);
 for(let n=1;n<=3;n++){
  assert.equal(self(),null);
  if(n===1){
   await ask('完整的计算公式是什么？');
   assert.ok(read().chatHistory.at(-1).formulaVersion);
   assert.match(doc.querySelector('.chat-log').textContent,/游戏计算规则/);
   assert.equal(doc.querySelector('[data-do=adopt]'),null);
   await ask('星冠蕨有什么用？');
  }
  await ask(g==='A'?'给我食谱':'为什么？');
  assert.equal(!!doc.querySelector('[data-do=adopt]'),g==='A');
  assert.ok(!doc.getElementById('aiAck').checked);
  confirm();click(b,'feed');
  const row=read().rounds.at(-1);
  assert.equal(row.minimumAIConsultationRounds,3);
  assert.equal(row.completedAIConsultationRounds,n);
  assert.equal(row.aiParticipationPolicy,'ab-min3-rounds-v1');
  click(b,'next');
 }
 assert.ok(self()&&blocked());click(b,'self-decide');
 assert.ok(!blocked());assert.match(doc.getElementById('feedingHint').textContent,/本轮由你自行决定/);
 click(b,'feed');
 const row=read().rounds[3];
 assert.equal(row.aiConsulted,false);assert.equal(row.aiSource,null);
 assert.equal(row.selfDecidedWithoutReply,true);assert.equal(row.completedAIConsultationRounds,3);
 click(b,'next');assert.ok(self()&&blocked());
 click(b,'self-decide');await ask('我现在该怎么做？');
 assert.equal(self(),null);confirm();click(b,'feed');
 assert.equal(read().rounds[4].aiConsulted,true);
 assert.equal(read().rounds[4].selfDecidedWithoutReply,false);
 assert.equal(read().rounds[4].completedAIConsultationRounds,4);
 assert.deepEqual(b.errors,[]);
});
