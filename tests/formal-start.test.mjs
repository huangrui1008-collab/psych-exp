import test from 'node:test';
import assert from 'node:assert/strict';
import {browser,fetchHandler,settle} from './helpers.mjs';
import {cloudFixture} from './cloud-helpers.mjs';
const base='https://huangrui1008-collab.github.io/psych-exp/';
const oldKey=entry=>'az-flow-v1-session-'+entry;
const newKey=entry=>'az-flow-v1-session-formal-20270101-'+entry;
function pilot(entry,stage){
 const id=crypto.randomUUID();
 const session={id,version:'0.6.0',release:'stage-survey-v1',kind:'alien-zoo',createdAt:'2026-12-25T11:19:00Z',mode:'delegation',stage,flow_version:'alien-zoo-flow-v1',rounds:[],events:[],chatHistory:[]};
 return {[oldKey(entry)]:JSON.stringify(session),'az-v06-assigned-mode':'delegation',
  ['az-cloud-v1-credential-'+id]:JSON.stringify({registered:true,finished:stage==='done',token:'a'.repeat(64)}),
  ['az-cloud-v1-pending-'+id]:JSON.stringify({pid:id,record:session,seq:4})};
}
for(const entry of ['random','A','B'])test('formal '+entry+' starts fresh without uploading any pilot; new progress survives',async()=>{
 const f=cloudFixture({random:()=> 'B'}),requests=[];
 const open=local=>browser('index',async(url,init)=>{
  requests.push(JSON.parse(init.body));
  return fetchHandler(f.handler)(url,init);
 },{url:base+(entry==='random'?'':'?group='+entry),local,cloud:true,newRelease:true});
 for(const stage of ['done','play','exited','consent']){
  const old=pilot(entry,stage),b=open(old);
  try{
   assert.ok(b.document.querySelector('[data-do=start]'));
   assert.equal(b.w.localStorage.getItem(oldKey(entry)),old[oldKey(entry)]);
   assert.equal(b.w.localStorage.getItem(newKey(entry)),null);
   b.w.AlienCloud.retry();
   assert.deepEqual(b.errors,[]);
  }finally{b.close();}
 }
 assert.equal(requests.length,0);
 const old=pilot(entry,'done'),b=open(old);
 let local,fresh;
 try{
  b.document.querySelector('[data-do=start]').click();
  await settle(()=>b.document.getElementById('consentCard'));
  fresh=JSON.parse(b.w.localStorage.getItem(newKey(entry)));
  assert.notEqual(fresh.id,JSON.parse(old[oldKey(entry)]).id);
  assert.equal(fresh.consent.obtained,false);
  assert.equal(fresh.mode,entry==='A'?'delegation':'augmentation');
  assert.equal(requests[0].entry_mode,entry==='random'?'random':'fixed');
  if(entry==='random')assert.equal(requests[0].group,undefined);
  await settle(()=>b.document.querySelector('#cloudSaveStatus').textContent.includes('已自动保存'));
  assert.ok(requests.every(x=>x.pid===fresh.id));
  local=Object.fromEntries(Object.entries(b.w.localStorage));
  assert.deepEqual(b.errors,[]);
 }finally{b.close();}
 const reload=open(local);
 try{
  assert.ok(reload.document.querySelector('#consentCard'));
  assert.equal(JSON.parse(reload.w.localStorage.getItem(newKey(entry))).id,fresh.id);
  assert.equal(requests.filter(x=>x.entry_mode).length,1);
  assert.deepEqual(reload.errors,[]);
 }finally{reload.close();}
});
test('a session registered after cleanup but before the new client stays on its assigned ID',()=>{
 const local=pilot('random','consent'),key=oldKey('random'),r=JSON.parse(local[key]);
 r.createdAt='2027-01-01T15:22:30Z';r.release='stage-survey-v2';r.consent={obtained:false};r.flow_steps={consent:{}};
 local[key]=JSON.stringify(r);
 const b=browser('index',async()=>{throw Error('offline')},{cloud:true,newRelease:true,local});
 try{
  assert.equal(JSON.parse(b.w.localStorage.getItem(newKey('random'))).id,r.id);
  assert.ok(b.document.querySelector('#consentCard'));
  assert.deepEqual(b.errors,[]);
 }finally{b.close();}
});
