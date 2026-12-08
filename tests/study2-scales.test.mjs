import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {browser,fillStudyForm,acceptedConsent} from './helpers.mjs';
const cfg=JSON.parse(vm.runInNewContext(fs.readFileSync(new URL('../study2-scales.js',import.meta.url),'utf8')+';JSON.stringify(STUDY2_SCALES);'));
const source=fs.readFileSync(new URL('./fixtures/study2-formal-20261208.txt',import.meta.url),'utf8');
const stages=['consent','ai_literacy','feeding_game','independent_test','self_assessment','manipulation_check','agency','visual_difference','psychological_ownership','learning_gain'];
const key=g=>'az-flow-v1-session-'+g;const read=(b,g='A')=>JSON.parse(b.w.localStorage.getItem(key(g)));
function record(stage,group='A'){return {version:'0.6.0',kind:'alien-zoo',is_test:true,id:'scales-'+group,mode:group==='A'?'delegation':'augmentation',flow_version:'alien-zoo-flow-v1',consent:acceptedConsent(),flow_status:'in_progress',flow_current:stage,stage,draft:[0,0,0,0,0],pack:20,difficulty:'advanced',chatDraft:'',chatError:'',events:[],chatHistory:[],rounds:Array.from({length:10},(_,i)=>({id:'R'+(i+1),x:[i%7,(i+1)%7,2,3,group==='A'?1:5],aiRecipe:[6,6,6,6,6],delta:2})),tests:{phase:'complete',answers:{rule:'three'},score:{prediction:2,relevance:3,rule:1}},flow_steps:Object.fromEntries(stages.map(id=>[id,{label:id,placeholder:['consent','self_assessment'].includes(id),status:id===stage?'in_progress':'completed',responses:null,score:null}]))};}
const open=(r,g='A',extra={})=>browser('index',async()=>{throw Error('Questionnaires must not invoke a service')},{url:'https://huangrui1008-collab.github.io/psych-exp/?group='+g,local:{[key(g)]:JSON.stringify(r)},...extra});
function select(b,id,value){const input=b.document.querySelector(`#studyForm input[name="${id}"][value="${value}"]`);input.checked=true;input.dispatchEvent(new b.w.Event('change',{bubbles:true}));}
const submit=b=>b.document.getElementById('studyForm').dispatchEvent(new b.w.Event('submit',{bubbles:true,cancelable:true}));

test('all 40 statements match the finalized DOCX transcription exactly, with source scales and no textual attention item',()=>{
 const titles=['1. AI素养实际应用能力（7题）','2. 生成式AI使用行为（12题）','3. 代理感（13题）','4. 心理所有权（3题）','5. 认知性主观学习获得感（5题）'];
 const ids=['ai_literacy','manipulation_check','agency','psychological_ownership','learning_gain'];
 const counts=[7,12,13,3,5],maxima=[7,5,7,7,6];
 ids.forEach((id,i)=>{const start=source.indexOf(titles[i])+titles[i].length,end=i<4?source.indexOf(titles[i+1]):source.length;const block=source.slice(start,end).split('注意力检测（1题）')[0];const items=[...block.matchAll(/^\d+\. (.+)$/gm)].map(m=>m[1]);assert.equal(items.length,counts[i]);assert.deepEqual(cfg.scales[id].questions.map(q=>q.text),items);assert.equal(cfg.scales[id].max,maxima[i]);assert.deepEqual(cfg.scales[id].options.map(o=>o.value),Array.from({length:maxima[i]},(_,n)=>n+1));if(id!=='psychological_ownership')assert.ok(block.includes(cfg.scales[id].intro));});
 assert.match(cfg.scales.psychological_ownership.intro,/全部食谱组成的整体/);assert.doesNotMatch(JSON.stringify(cfg.scales),/为了确认您认真阅读|请选择.*有时|最终选择并提交/);
 assert.deepEqual(cfg.scales.manipulation_check.options.map(o=>o.label),['几乎从不','','','','几乎总是']);assert.deepEqual(cfg.scales.learning_gain.options.map(o=>o.label),['完全不同意','','','','','完全同意']);
});

test('both groups require all answers, retain partial answers on refresh, save raw ranges without reversing/scoring and continue in source order',()=>{
 for(const group of ['A','B'])for(const [stage,scale]of Object.entries(cfg.scales)){
  const original=record(stage,group);const b=open(original,group);try{
   assert.equal(b.document.querySelectorAll('#studyForm fieldset').length,scale.questions.length);assert.deepEqual([...b.document.querySelectorAll('#studyForm .study-question-text')].map(n=>n.textContent),scale.questions.map(q=>q.text));for(const field of b.document.querySelectorAll('#studyForm fieldset')){const text=b.document.getElementById(field.getAttribute('aria-labelledby'));assert.ok(text);assert.equal(text.closest('[aria-hidden="true"],.sr-only,[hidden]'),null);assert.equal(text.className,'study-question-text');}assert.equal(b.document.querySelector('#studyForm .sr-only'),null);assert.equal(b.document.querySelector('.study-scale-guide'),null);assert.equal(b.document.querySelector('.study-scale-head fieldset'),null);assert.equal(b.document.querySelector('#studyForm .buttons').parentElement.id,'studyForm');assert.equal(b.document.querySelectorAll('.study-scale-head-options>div').length,scale.max);assert.equal(b.document.querySelectorAll('#studyForm input:checked').length,0);submit(b);assert.equal(read(b,group).stage,stage);assert.match(b.document.getElementById('studyFormError').textContent,/完成本页所有题目/);assert.equal(read(b,group).flow_steps[stage].responses,null);
   select(b,'q1',scale.max);const draft=read(b,group);assert.equal(draft.flow_steps[stage].draft.q1,scale.max);const restored=open(draft,group);try{assert.equal(restored.document.querySelector('#studyForm input:checked').value,String(scale.max));assert.equal(restored.document.querySelectorAll('#studyForm input:checked').length,1);}finally{restored.close();}
   const expected={};scale.questions.forEach((q,i)=>{const value=i%scale.max+1;select(b,q.id,value);expected[q.id]=value;});submit(b);const saved=read(b,group);assert.deepEqual(saved.flow_steps[stage].responses,expected);assert.equal(saved.flow_steps[stage].score,null);assert.equal(saved.flow_steps[stage].source_version,cfg.version);assert.equal(saved.flow_steps[stage].placeholder,false);assert.equal(saved.flow_steps[stage].status,'completed');assert.equal(saved.flow_steps[stage].response_format.max,scale.max);assert.equal(saved.questionnaire_version,cfg.version);assert.deepEqual(saved.tests,original.tests);assert.deepEqual(saved.rounds,original.rounds);assert.notEqual(saved.stage,stage);assert.deepEqual(b.errors,[]);
  }finally{b.close();}
 }
});

test('existing five figure pairs and same/different options replace the DOCX attention item',()=>{
 const legacy=JSON.parse(fs.readFileSync(new URL('../supabase/functions/_shared/materials.json',import.meta.url)));assert.deepEqual(cfg.graphics.questions,legacy.FILLER_QUESTIONS);
 for(const group of ['A','B']){const b=open(record('visual_difference',group),group);try{const pairs=[...b.document.querySelectorAll('.study-symbol-pair')];assert.equal(pairs.length,5);pairs.forEach((pair,i)=>assert.deepEqual([...pair.children].map(n=>n.textContent),[cfg.graphics.questions[i].left,cfg.graphics.questions[i].right]));assert.doesNotMatch(b.document.body.textContent,/为了确认您认真阅读|请选择.*有时/);fillStudyForm(b);assert.equal(read(b,group).stage,'psychological_ownership');assert.deepEqual(read(b,group).flow_steps.visual_difference.responses,Object.fromEntries(cfg.graphics.questions.map(q=>[q.id,'相同'])));assert.deepEqual(b.errors,[]);}finally{b.close();}}
});

test('PO uses all ten executed recipes with an unchanged three-item form; mobile review keeps real selected responses and reading positions',()=>{
 for(const group of ['A','B']){const r=record('psychological_ownership',group);r.rounds[3].x=[...r.rounds[0].x];const b=open(r,group,{mediaMatch:{width:390,hover:'none',pointer:'coarse'}});try{
  const cards=[...b.document.querySelectorAll('.ownership-recipe-card')];assert.equal(cards.length,10);cards.forEach((card,i)=>assert.deepEqual([...card.querySelectorAll('.food b')].map(n=>Number(n.textContent.slice(1))),r.rounds[i].x));select(b,'q1',6);const before=read(b,group);const answer=b.document.querySelector('[name=q1][value="6"]'),panel=b.document.getElementById('ownershipRecipePanel'),list=panel.querySelector('.ownership-recipe-list');
  b.document.querySelector('[data-ownership=open]').click();list.scrollTop=350;b.document.querySelector('[data-ownership=close]').click();b.document.querySelector('[data-ownership=open]').click();assert.equal(list.scrollTop,350);assert.equal(answer.checked,true);b.document.querySelector('[data-ownership=close]').click();assert.equal(b.document.querySelector('[name=q1][value="6"]'),answer);assert.deepEqual(read(b,group),before);assert.deepEqual(before.ownership_target.round_ids,r.rounds.map(row=>row.id));assert.equal(before.ownership_target.participant_id,r.id);assert.equal(before.ownership_target.kind,'all_executed_recipes');assert.equal(b.document.querySelector('[name=final_recipe_round]'),null);assert.deepEqual(b.errors,[]);
 }finally{b.close();}}
});

test('version mismatch and incomplete recipes never overwrite answers or invent data; completed records stay untouched',()=>{
 for(const kind of ['version','recipes','completed']){const r=record('psychological_ownership');if(kind==='version'){r.flow_steps.psychological_ownership.source_version='different';r.flow_steps.psychological_ownership.responses={q1:3};}if(kind==='recipes')r.rounds.pop();if(kind==='completed'){r.stage='done';r.flow_current='learning_gain';r.flow_status='walkthrough_complete_with_placeholders';}const b=open(r);try{if(kind==='version')assert.match(b.document.body.textContent,/作答版本需要核对/);if(kind==='recipes')assert.match(b.document.body.textContent,/食谱记录暂时无法核对/);assert.equal(b.w.localStorage.getItem(key('A')),JSON.stringify(r));assert.deepEqual(b.errors,[]);}finally{b.close();}}
});


test('out-of-range values cannot submit and exit/resume preserves a partial finalized questionnaire',()=>{
 for(const group of ['A','B']){const b=open(record('manipulation_check',group),group);try{
  const invalid=b.document.querySelector('#studyForm input[name=q1]');invalid.value='7';invalid.checked=true;submit(b);assert.equal(read(b,group).flow_steps.manipulation_check.responses,null);assert.equal(read(b,group).stage,'manipulation_check');
  select(b,'q1',5);select(b,'q3',2);const original=read(b,group);b.document.querySelector('[data-do=exit]').click();assert.equal(read(b,group).stage,'exited');b.document.querySelector('[data-do=recover-exit]').click();const resumed=read(b,group);assert.deepEqual(resumed.flow_steps.manipulation_check.draft,{q1:5,q3:2});assert.equal(resumed.flow_steps.manipulation_check.responses,null);assert.equal(resumed.id,original.id);assert.deepEqual(resumed.tests,original.tests);assert.deepEqual(b.errors,[]);
 }finally{b.close();}}
});
