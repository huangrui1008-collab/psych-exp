import test from 'node:test';import assert from 'node:assert/strict';
import {browser,settle,fillStudyForm} from './helpers.mjs';import {cloudFixture} from './cloud-helpers.mjs';
const response=(data,status=200)=>new Response(JSON.stringify(data),{status});
function network(f,{offline=()=>false,deny=()=>false}={}){return async(url,init={})=>{
 const u=String(url);
 if(u.includes('/alien-data/')){if(offline())throw Error('offline');if(deny()&&u.includes('/research/'))return response({error:'access revoked'},403);return f.handler(new Request(u,{...init,headers:{Origin:'https://huangrui1008-collab.github.io',...init.headers}}));}
 if(u.includes('/token?grant_type=password'))return response({access_token:'owner'});
 if(u.endsWith('/game/access'))return response({token:'game-only',expires_in:7200});
 if(u.endsWith('/game/chat')){const body=JSON.parse(init.body);return response({source:'real',text:'用于接口测试的AI回复',...(body.mode==='delegation'?{recipe:[0,3,3,3,0]}:{})});}
 return response({ready:true});
};}
const rec=b=>JSON.parse(b.w.localStorage.getItem('az-flow-v1-session-'+(new URL(b.w.location).searchParams.get('group')||'random')));
const click=(b,action)=>b.document.querySelector('[data-do="'+action+'"]').click();
async function begin(b){click(b,'start');await settle(()=>!!b.document.querySelector('[data-do=flow-next]'));}
async function send(b,text){const input=b.document.getElementById('chatInput');input.value=text;input.dispatchEvent(new b.w.Event('input',{bubbles:true}));b.document.getElementById('chatForm').dispatchEvent(new b.w.Event('submit',{bubbles:true,cancelable:true}));await settle(()=>!!b.document.getElementById('aiAck'));}
async function playComplete(b){await begin(b);click(b,'flow-next');fillStudyForm(b);
 for(let round=1;round<=10;round++){
  await send(b,'本轮应该如何分析？');if(rec(b).mode==='delegation')click(b,'adopt');else for(let i=0;i<5;i++){const x=b.document.getElementById('p'+i);x.value=String([0,round%5,3,2,0][i]);x.dispatchEvent(new b.w.Event('input',{bubbles:true}));}
  const ack=b.document.getElementById('aiAck');ack.checked=true;ack.dispatchEvent(new b.w.Event('change',{bubbles:true}));click(b,'feed');click(b,'next');
 }
 for(let i=0;i<3;i++){const form=b.document.getElementById('testForm');for(const name of new Set([...form.querySelectorAll('input[type=radio]')].map(x=>x.name)))form.querySelector('[name="'+name+'"]').checked=true;for(const select of form.querySelectorAll('select'))select.selectedIndex=1;form.dispatchEvent(new b.w.Event('submit',{bubbles:true,cancelable:true}));}
 for(let i=0;i<10&&rec(b).stage!=='done';i++){if(b.document.getElementById('studyForm'))fillStudyForm(b);else click(b,'flow-next');}
 assert.equal(rec(b).stage,'done');b.w.AlienCloud.retry();
}

test('independent A/B devices complete original game and finalized questionnaires; cloud dashboard shows both groups/progress/answers and exports all raw fields',async()=>{
 const f=cloudFixture(),ids=[];
 for(const group of ['A','B']){const b=browser('index',network(f),{url:'https://huangrui1008-collab.github.io/psych-exp/?group='+group,cloud:true});try{await playComplete(b);const r=rec(b);ids.push(r.id);await settle(()=>f.rows.get(r.id)?.status==='finished_with_placeholders');assert.deepEqual(f.rows.get(r.id).record.rounds,r.rounds);assert.deepEqual(f.rows.get(r.id).record.chatHistory,r.chatHistory);assert.deepEqual(f.rows.get(r.id).record.flow_steps.learning_gain.responses,r.flow_steps.learning_gain.responses);assert.match(b.document.getElementById('cloudSaveStatus').textContent,/已保存到云端/);assert.equal(JSON.stringify(r).includes('credential'),false);assert.deepEqual(b.errors,[]);}finally{b.close();}}
 assert.notEqual(ids[0],ids[1]);assert.equal(f.rows.size,2);
 const d=browser('researcher',network(f),{cloud:true});try{assert.equal(d.document.getElementById('exportJson').disabled,true);d.document.getElementById('password').value='test-password';d.document.getElementById('loginForm').dispatchEvent(new d.w.Event('submit',{cancelable:true}));await settle(()=>!d.document.getElementById('exportJson').disabled);assert.equal(d.document.querySelectorAll('#rows tr').length,2);assert.match(d.document.getElementById('rows').textContent,/A · 依赖型/);assert.match(d.document.getElementById('rows').textContent,/B · 增强型/);d.document.querySelector('#rows button').click();assert.match(d.document.getElementById('detail').textContent,/learning_gain/);d.document.getElementById('exportJson').click();d.document.getElementById('exportCsv').click();await settle(()=>d.captures.length===2);const read=blob=>new Promise(resolve=>{const reader=new d.w.FileReader();reader.onload=()=>resolve(reader.result);reader.readAsText(blob);});const data=JSON.parse(await read(d.captures[0]));assert.equal(data.records.length,2);assert.equal(JSON.stringify(data).includes('token_hash'),false);assert.match(await read(d.captures[1]),/data.flow_steps.learning_gain.responses.q1/);d.document.getElementById('logout').click();assert.equal(d.document.getElementById('detail').textContent,'');assert.equal(d.document.getElementById('exportJson').disabled,true);assert.deepEqual(d.errors,[]);}finally{d.close();}
});
test('root assignment uses server random, existing fixed group survives refresh, offline drafts/credential survive and retry without leaking other participants',async()=>{
 const f=cloudFixture({random:()=> 'B'});let offline=false;let saved;const b=browser('index',network(f,{offline:()=>offline}),{cloud:true});try{await begin(b);assert.equal(rec(b).mode,'augmentation');click(b,'flow-next');const radio=b.document.querySelector('#studyForm [name=q1][value="7"]');radio.checked=true;radio.dispatchEvent(new b.w.Event('change',{bubbles:true}));offline=true;b.w.AlienCloud.retry();await settle(()=>b.document.getElementById('cloudSaveStatus').dataset.error==='true');assert.equal(f.rows.get(rec(b).id).record.flow_steps,undefined);saved=Object.fromEntries(Object.entries(b.w.localStorage));assert.ok(Object.keys(saved).some(k=>k.startsWith('az-cloud-v1-pending-')));}finally{b.close();}
 offline=false;const r=browser('index',network(f),{cloud:true,local:saved});try{r.w.AlienCloud.retry();await settle(()=>!!f.rows.get(rec(r).id)?.record.flow_steps?.ai_literacy?.draft?.q1);assert.equal(r.document.querySelector('#studyForm [name=q1][value="7"]').checked,true);assert.equal(f.rows.size,1);assert.deepEqual(r.errors,[]);}finally{r.close();}
});
test('revoked owner authorization clears the view and blocks download even after a previous successful login',async()=>{
 const f=cloudFixture();await f.req('/start',{pid:crypto.randomUUID(),entry_mode:'fixed',group:'A'},'f'.repeat(64));let deny=false;const d=browser('researcher',network(f,{deny:()=>deny}),{cloud:true});try{d.document.getElementById('password').value='test';d.document.getElementById('loginForm').dispatchEvent(new d.w.Event('submit',{cancelable:true}));await settle(()=>!d.document.getElementById('metrics').hidden);deny=true;d.document.getElementById('exportJson').click();await settle(()=>d.document.getElementById('authMessage').textContent.includes('导出授权未通过'));assert.equal(d.captures.length,0);assert.equal(d.document.getElementById('metrics').hidden,true);assert.equal(d.w.localStorage.length,0);assert.equal(d.w.sessionStorage.length,0);assert.deepEqual(d.errors,[]);}finally{d.close();}
});
