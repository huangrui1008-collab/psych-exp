import test from 'node:test';import assert from 'node:assert/strict';
import {browser,settle,enterGame} from './helpers.mjs';import {cloudFixture,cloudRecord} from './cloud-helpers.mjs';
const origin='https://huangrui1008-collab.github.io';
function review(group='A',options={}){const messages=[],calls=[];const parent={postMessage:data=>messages.push(data)};let allowed=true;
 const b=browser('index',async(url,init)=>{calls.push({url:String(url),init});if(String(url).endsWith('/research/schema'))return new Response(JSON.stringify(allowed?[]:{error:'unauthorized'}),{status:allowed?200:403});if(String(url).endsWith('/game/access'))return new Response(JSON.stringify({token:'game-test',expires_in:7200}));if(String(url).endsWith('/game/chat'))return new Response(JSON.stringify({text:'模型测试回答',source:'real',...(group==='A'?{recipe:[0,3,2,3,0]}:{})}));throw Error('Unexpected call');},{url:origin+'/psych-exp/?group='+group+'&review=1',parentWindow:parent,cloud:true,...options});
 const post=(data,source=parent,eventOrigin=origin)=>b.w.dispatchEvent(new b.w.MessageEvent('message',{data,source,origin:eventOrigin}));
 const auth=async()=>{post({type:'alien-review-token',nonce:messages.find(x=>x.type==='alien-review-ready').nonce,token:'test-owner'});await settle(()=>!!b.document.querySelector('[data-do=start]'));};
 const jump=async stage=>{const count=messages.length;post({type:'alien-review-jump',stage});await settle(()=>messages.slice(count).some(x=>x.type==='alien-review-state'));};
 return {b,parent,messages,calls,post,auth,jump,revoke:()=>{allowed=false;}};
}
test('unauthenticated/top-level review URLs cannot skip, read participant storage or register/upload anything',async()=>{
 const raw='{"version":"0.6.0","id":"protected"}',local={'az-flow-v1-session-A':raw,'az-v06-assigned-mode':'augmentation'};
 const f=review('A',{local});try{assert.match(f.b.document.body.textContent,/工作台/);assert.equal(f.calls.length,0);f.post({type:'alien-review-jump',stage:'agency'});f.post({type:'alien-review-token',nonce:'wrong',token:'test-owner'});assert.equal(f.b.document.getElementById('studyForm'),null);assert.equal(f.calls.length,0);assert.deepEqual(Object.fromEntries(Object.entries(f.b.w.localStorage)),local);}finally{f.b.close();}
 const b=browser('index',async()=>{throw Error('No request')},{url:origin+'/psych-exp/?review=1&group=A',local,cloud:true});try{assert.equal(b.w.AlienCloud,undefined);assert.match(b.document.body.textContent,/工作台/);assert.deepEqual(Object.fromEntries(Object.entries(b.w.localStorage)),local);}finally{b.close();}
});
test('authorized A/B can inspect all real renderers without completing tasks; answers/AI remain isolated and sample recipes never enter actual feeding',async()=>{
 for(const group of ['A','B']){const local={['az-flow-v1-session-'+group]:'legacy-protected'},f=review(group,{local}),{b}=f;try{
  await f.auth();assert.equal(b.w.AlienCloud,undefined);
  await f.jump('ai_literacy');assert.equal(b.document.querySelectorAll('#studyForm fieldset').length,7);assert.equal(b.document.querySelector('#studyForm input:checked'),null);
  for(const [stage,count]of [['manipulation_check',12],['agency',13],['visual_difference',5],['psychological_ownership',3],['learning_gain',5]]){await f.jump(stage);assert.equal(b.document.querySelectorAll('#studyForm fieldset').length,count);}
  await f.jump('psychological_ownership');assert.equal(b.document.querySelectorAll('.ownership-recipe-card').length,10);assert.equal(f.messages.at(-1).examples,true);
  for(const phase of ['prediction','relevance','rule']){await f.jump('test_'+phase);assert.ok(b.document.getElementById('testForm'));assert.equal(b.document.getElementById('chatInput'),null);}
  await f.jump('self_assessment');assert.ok(b.document.getElementById('selfEstimateForm'));
  await f.jump('feeding_game');assert.match(b.document.querySelector('.round-heading').textContent,/1 \/ 10/);assert.equal(b.document.querySelectorAll('.history-card tbody tr').length,0);assert.equal(b.document.querySelector('[data-do=feed]').disabled,true);assert.equal(!!b.document.querySelector('[data-do=fill-recipe-prompt]'),group==='A');
  const input=b.document.getElementById('chatInput');input.value='请帮我分析';input.dispatchEvent(new b.w.Event('input',{bubbles:true}));b.document.getElementById('chatForm').dispatchEvent(new b.w.Event('submit',{cancelable:true,bubbles:true}));await settle(()=>!!b.document.getElementById('aiAck'));assert.equal(!!b.document.querySelector('[data-do=adopt]'),group==='A');
  await f.jump('feedback');await f.jump('done');assert.match(b.document.body.textContent,/本次任务已完成/);await f.jump('consent');assert.ok(b.document.getElementById('consentCard'));
  assert.deepEqual(Object.fromEntries(Object.entries(b.w.localStorage)),local);assert.equal(b.w.sessionStorage.length,0);assert.ok(f.calls.every(x=>!x.url.endsWith('/start')&&!x.url.endsWith('/save')));assert.deepEqual(b.errors,[]);
 }finally{b.close();}}
});
test('revoked owner and foreign-window messages cannot unlock or keep reviewing',async()=>{
 const f=review();try{const nonce=f.messages[0].nonce;f.post({type:'alien-review-token',nonce,token:'test-owner'},{});assert.equal(f.calls.length,0);await f.auth();f.revoke();f.post({type:'alien-review-jump',stage:'agency'});await settle(()=>!!f.b.document.querySelector('[role=alert]'));assert.equal(f.b.document.getElementById('studyForm'),null);assert.ok(f.messages.some(x=>x.type==='alien-review-denied'));}finally{f.b.close();}
});
test('ordinary participant pages ignore review messages and still require consent, questionnaires and original AI conditions',()=>{
 const b=browser('index',async()=>{throw Error('No calls')},{url:origin+'/psych-exp/?group=B'});try{b.w.dispatchEvent(new b.w.MessageEvent('message',{origin,source:b.w,data:{type:'alien-review-jump',stage:'agency'}}));assert.equal(b.document.getElementById('studyForm'),null);b.document.querySelector('[data-do=start]').click();assert.ok(b.document.getElementById('consentCard'));assert.equal(b.document.getElementById('chatInput'),null);assert.equal(b.document.querySelector('[data-do=flow-next]'),null);}finally{b.close();}
});
test('server rejects accidentally submitted review records even with a valid participant token',async()=>{const f=cloudFixture(),pid=crypto.randomUUID(),token='e'.repeat(64);await f.req('/start',{pid,entry_mode:'fixed',group:'A'},token);const r={...cloudRecord(pid,'A'),review_only:true};assert.equal((await f.req('/save',{pid,seq:1,record:r},token)).status,400);assert.deepEqual(f.rows.get(pid).record,{});});
test('workbench review controls require real login and close on logout, using only the actual index page',async()=>{
 const b=browser('researcher',async(url)=>new Response(JSON.stringify(String(url).includes('/token?')?{access_token:'owner'}:String(url).includes('/research/records')?{rows:[],has_more:false}:[])),{cloud:true});try{assert.equal(b.document.getElementById('reviewA').disabled,true);b.document.getElementById('password').value='test';b.document.getElementById('loginForm').dispatchEvent(new b.w.Event('submit',{cancelable:true}));await settle(()=>!b.document.getElementById('reviewA').disabled);b.document.getElementById('reviewB').click();await settle(()=>!b.document.getElementById('reviewFrame').hidden);assert.match(b.document.getElementById('reviewFrame').getAttribute('src'),/^\.\/\?group=B&review=1$/);b.document.getElementById('logout').click();assert.equal(b.document.getElementById('reviewFrame').hidden,true);assert.equal(b.document.getElementById('reviewFrame').getAttribute('src'),null);assert.equal(b.document.getElementById('reviewA').disabled,true);assert.equal(b.w.localStorage.length,0);assert.equal(b.w.sessionStorage.length,0);}finally{b.close();}
});

test('review and participant use identical questionnaire/game markup for both groups',async()=>{
 for(const group of ['A','B']){const f=review(group),p=browser('index',async()=>{throw Error('No AI expected')},{url:origin+'/psych-exp/?group='+group});try{await f.auth();await f.jump('ai_literacy');p.document.querySelector('[data-do=start]').click();p.document.querySelector('[data-do=consent-agree]').click();assert.equal(f.b.document.getElementById('app').innerHTML,p.document.getElementById('app').innerHTML);
  const form=p.document.getElementById('studyForm');for(const input of form.querySelectorAll('[value="1"]')){input.checked=true;input.dispatchEvent(new p.w.Event('change',{bubbles:true}));}form.dispatchEvent(new p.w.Event('submit',{cancelable:true,bubbles:true}));await f.jump('feeding_game');assert.equal(f.b.document.getElementById('app').innerHTML,p.document.getElementById('app').innerHTML);
 }finally{f.b.close();p.close();}}
});

test('researcher can jump to either consultation question in both groups without saving',async()=>{
 for(const g of ['A','B']){
  const f=review(g,{newRelease:true});
  try{
   await f.auth();
   for(const stage of ['feedback','consultation_some','consultation_all','done']){
    await f.jump(stage);
    assert.equal(f.messages.at(-1).stage,stage);
    if(stage.startsWith('consultation_')){
     assert.equal(f.b.document.querySelectorAll('#consultationForm input[type=checkbox]').length,7);
     assert.equal(f.b.document.querySelectorAll('input[name=student_status]').length,2);
     assert.match(f.b.document.querySelector('legend').textContent,stage.endsWith('all')?/每轮喂养/:/部分轮次/);
    }
   }
   assert.ok(f.calls.every(c=>c.url.endsWith('/research/schema')));
   assert.deepEqual(f.b.errors,[]);
  }finally{f.b.close();}
 }
});
